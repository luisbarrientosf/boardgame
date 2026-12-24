import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomInt, randomUUID } from 'crypto';
import { AuthUser } from '../../../shared/auth/auth-user';
import { ConflictError, NotFoundError, RuleViolationError } from '../../../shared/domain/domain-error';
import { CatalogService } from '../../catalog/application/catalog.service';
import { CollectionService } from '../../collection/application/collection.service';
import { GIFT_DECKS } from '../../catalog/domain/gift-decks';
import { STARTER_DECKS } from '../../catalog/domain/starter-decks';
import { COINS_PER_BOT_LOSS, COINS_PER_BOT_WIN, COINS_PER_LOSS, COINS_PER_WIN } from '../../collection/domain/ports';
import { DeckService } from '../../decks/application/deck.service';
import { ProfileService } from '../../profile/application/profile.service';
import { CARD_BACKS, DICE_SKINS } from '../../profile/domain/cosmetics';
import { BOT_ID_PREFIX, decideBotAction, isBotId } from '../domain/bot-player';
import { GameEngine, upgradeState } from '../domain/game-engine';
import { DEFAULT_BOARD_SIZE, GameAction, STRIKE_MS } from '../domain/game-state';
import { GameView, toPlayerView } from '../domain/player-view';
import { LOBBY_UPDATED, MatchStore, Room, ROOM_UPDATED, RoomUpdatedEvent } from '../domain/room';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/**
 * Bot pacing (ms before its next action), by the action that was just played, so a human can follow:
 * dice rolls need time for the 3D dice (~1.25 s) and the damage animation; moves need time to slide.
 */
const BOT_DELAY_MS: Record<GameAction['type'] | 'start', number> = {
  start: 1400,
  attack: 900,
  cancel_attack: 700,
  combat: 1800,
  pass: 1200,
  ability: 2600,
  move: 1500,
  cast: 1600,
  play_land: 1100,
  tap_land: 700,
  end_turn: 1400,
  concede: 0,
};
const BOT_MAX_FAILURES = 3;
/** Extra time over the clock the players see, for the network and the animations still playing */
const CLOCK_GRACE_MS = 1_500;
/** Decks the bot may bring: every ready-made one */
const BOT_DECKS = [...STARTER_DECKS, ...GIFT_DECKS];

const pick = <T>(list: readonly T[]): T => list[randomInt(list.length)];

interface ActiveRoom {
  room: Room;
  engine: GameEngine | null;
  /** Card codes per player, kept until the game starts */
  decks: Map<string, string[]>;
}

export interface RoomSummary extends Room {
  gameId: string | null;
}

/**
 * Application service orchestrating rooms and matches.
 * Live state is kept in memory for real-time speed; every accepted action is
 * appended to MongoDB and a snapshot is upserted so games survive restarts.
 */
@Injectable()
export class RoomService implements OnModuleInit {
  private readonly logger = new Logger(RoomService.name);
  private readonly rooms = new Map<string, ActiveRoom>();
  private readonly botTimers = new Map<string, NodeJS.Timeout>();
  private readonly botFailures = new Map<string, number>();
  private readonly clocks = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly decks: DeckService,
    private readonly catalog: CatalogService,
    private readonly collection: CollectionService,
    private readonly profiles: ProfileService,
    private readonly store: MatchStore,
    private readonly events: EventEmitter2,
  ) {}

  async onModuleInit() {
    // Games saved before the tactics board (spec 007) have no Nexus and cannot be resumed.
    const unfinished = (await this.store.loadUnfinished()).filter(({ state }) => state.players?.every((p) => p.nexus));
    for (const { room, state } of unfinished) {
      const engine = new GameEngine(upgradeState(state), (c) => this.catalog.get(c));
      engine.restartClock();
      this.rooms.set(room.code, { room, engine, decks: new Map() });
    }
    if (unfinished.length) this.logger.log(`Resumed ${unfinished.length} unfinished game(s)`);
    for (const { room } of unfinished) {
      this.settle(this.rooms.get(room.code)!); // it may have stopped between two attacks
      this.startClock(room.code);
      this.scheduleBot(room.code);
    }
  }

  openRooms(): RoomSummary[] {
    return [...this.rooms.values()].filter((r) => r.room.status === 'waiting').map((r) => this.summary(r));
  }

  myRooms(userId: string): RoomSummary[] {
    return [...this.rooms.values()]
      .filter((r) => r.room.status !== 'finished' && r.room.players.some((p) => p.userId === userId))
      .map((r) => this.summary(r));
  }

  async create(user: AuthUser, deckId: string, boardSize: number = DEFAULT_BOARD_SIZE): Promise<RoomSummary> {
    const [deck, cosmetics] = await Promise.all([this.decks.cardsForPlay(user.id, deckId), this.profiles.cosmetics(user.id)]);
    if (this.myRooms(user.id).some((r) => r.status === 'playing')) throw new ConflictError('You already have a game in progress');
    for (const r of this.myRooms(user.id)) this.rooms.delete(r.code); // replace stale waiting rooms
    const room: Room = {
      code: this.newCode(),
      hostId: user.id,
      status: 'waiting',
      players: [{ userId: user.id, username: user.username, deckId, deckName: deck.name, cosmetics }],
      createdAt: Date.now(),
      boardSize,
    };
    const active: ActiveRoom = { room, engine: null, decks: new Map([[user.id, deck.codes]]) };
    this.rooms.set(room.code, active);
    this.events.emit(LOBBY_UPDATED);
    return this.summary(active);
  }

  async join(user: AuthUser, code: string, deckId: string): Promise<RoomSummary> {
    const active = this.find(code);
    const { room } = active;
    if (room.players.some((p) => p.userId === user.id)) return this.summary(active); // re-join
    if (room.status !== 'waiting') throw new ConflictError('Room is full');
    if (this.myRooms(user.id).some((r) => r.status === 'playing')) throw new ConflictError('You already have a game in progress');
    const [deck, cosmetics] = await Promise.all([this.decks.cardsForPlay(user.id, deckId), this.profiles.cosmetics(user.id)]);
    for (const r of this.myRooms(user.id)) this.rooms.delete(r.code);

    room.players.push({ userId: user.id, username: user.username, deckId, deckName: deck.name, cosmetics });
    active.decks.set(user.id, deck.codes);
    const [host, guest] = room.players;
    active.engine = GameEngine.create(
      [
        { id: host.userId, username: host.username, deckName: host.deckName, cardCodes: active.decks.get(host.userId)! },
        { id: guest.userId, username: guest.username, deckName: guest.deckName, cardCodes: active.decks.get(guest.userId)! },
      ],
      (c) => this.catalog.get(c),
      room.boardSize,
    );
    active.decks.clear();
    room.status = 'playing';
    await this.store.saveSnapshot(room, active.engine.state);
    this.emitUpdate(room.code);
    this.startClock(room.code);
    this.events.emit(LOBBY_UPDATED);
    return this.summary(active);
  }

  /** Starts a match against the built-in bot right away (spec 006). */
  async createVsBot(user: AuthUser, deckId: string, boardSize: number = DEFAULT_BOARD_SIZE): Promise<RoomSummary> {
    if (this.myRooms(user.id).some((r) => r.status === 'playing')) throw new ConflictError('You already have a game in progress');
    const [deck, cosmetics] = await Promise.all([this.decks.cardsForPlay(user.id, deckId), this.profiles.cosmetics(user.id)]);
    for (const r of this.myRooms(user.id)) this.rooms.delete(r.code);

    const botDeck = BOT_DECKS[randomInt(BOT_DECKS.length)];
    const bot = { userId: `${BOT_ID_PREFIX}${randomUUID()}`, username: 'Arcane Bot', deckId: 'starter', deckName: botDeck.name, cosmetics: { diceSkin: pick(DICE_SKINS), cardBack: pick(CARD_BACKS) } };
    const room: Room = {
      code: this.newCode(),
      hostId: user.id,
      status: 'playing',
      vsBot: true,
      players: [{ userId: user.id, username: user.username, deckId, deckName: deck.name, cosmetics }, bot],
      createdAt: Date.now(),
      boardSize,
    };
    const engine = GameEngine.create(
      [
        { id: user.id, username: user.username, deckName: deck.name, cardCodes: deck.codes },
        { id: bot.userId, username: bot.username, deckName: bot.deckName, cardCodes: botDeck.cards.flatMap((c) => Array<string>(c.quantity).fill(c.cardCode)) },
      ],
      (c) => this.catalog.get(c),
      boardSize,
    );
    const active: ActiveRoom = { room, engine, decks: new Map() };
    this.rooms.set(room.code, active);
    await this.store.saveSnapshot(room, engine.state);
    this.startClock(room.code);
    this.scheduleBot(room.code);
    return this.summary(active);
  }

  leave(user: AuthUser, code: string): void {
    const active = this.find(code);
    if (active.room.status !== 'waiting' || active.room.hostId !== user.id) throw new RuleViolationError('Only the host can close a waiting room');
    this.rooms.delete(code);
    this.events.emit(LOBBY_UPDATED);
  }

  async act(userId: string, code: string, action: GameAction): Promise<void> {
    const active = this.find(code);
    if (!active.engine) throw new RuleViolationError('Game has not started yet');
    const engine = active.engine;
    engine.apply(userId, action);
    await this.afterChange(active, userId, action);
  }

  /** Broadcast, resolve pending attacks, persist, pay, and get the clock and the bot going. */
  private async afterChange(active: ActiveRoom, userId: string, action: GameAction | { type: 'timeout' }) {
    const { code } = active.room;
    const state = active.engine!.state;
    this.emitUpdate(code); // push first: real-time feel; persistence below never blocks the broadcast
    const strikes = this.settle(active);
    if (state.status === 'finished') active.room.status = 'finished';
    void this.persist(active, userId, action);
    this.startClock(code);
    if (state.status === 'finished') await this.reward(active);
    else this.scheduleBot(code, action.type === 'timeout' ? 'start' : action.type, strikes * STRIKE_MS);
  }

  /** Resolves the declared attacks after the responses, one broadcast each so clients can play them in order (spec 010). */
  private settle(active: ActiveRoom): number {
    const engine = active.engine!;
    let strikes = 0;
    while (engine.state.resolving) {
      strikes += engine.state.attacks.length ? 1 : 0;
      engine.resolveNext();
      this.emitUpdate(active.room.code);
    }
    return strikes;
  }

  /** (Re)starts the clock of whoever the game waits on. */
  private startClock(code: string) {
    clearTimeout(this.clocks.get(code));
    this.clocks.delete(code);
    const active = this.rooms.get(code);
    const engine = active?.engine;
    if (!active || !engine?.awaitingPlayerId || !engine.state.deadline || isBotId(engine.awaitingPlayerId)) return; // the bot never stalls
    const playerId = engine.awaitingPlayerId;
    const timer = setTimeout(() => {
      this.clocks.delete(code);
      engine.expire();
      void this.afterChange(active, playerId, { type: 'timeout' }).catch((error: Error) => this.logger.error(`Clock of ${code}: ${error.message}`));
    }, Math.max(0, engine.state.deadline - Date.now()) + CLOCK_GRACE_MS);
    timer.unref();
    this.clocks.set(code, timer);
  }

  view(userId: string, code: string): { room: RoomSummary; game: GameView | null } {
    const active = this.find(code);
    if (!active.room.players.some((p) => p.userId === userId)) throw new NotFoundError('Room not found');
    const game = active.engine ? toPlayerView(active.engine, userId) : null;
    return { room: this.summary(active), game };
  }

  /**
   * Validates a "grab" hint (a player is holding one of their units) and returns the opponent to notify.
   * Hints are not game actions: they are never persisted and only reach the other human player.
   * Only the player whose turn it is may send them, and only about their own units on the board.
   */
  grabRecipient(userId: string, code: string, iid: string | null): string | null {
    const active = this.rooms.get(code);
    const engine = active?.engine;
    if (!active || !engine || engine.state.status !== 'playing' || engine.awaitingPlayerId !== userId || engine.state.phase === 'combat') return null;
    const player = engine.state.players.find((p) => p.id === userId);
    if (!player) return null;
    if (iid !== null && !player.battlefield.some((c) => c.iid === iid && c.pos)) return null;
    const opponent = engine.opponentOf(player);
    return isBotId(opponent.id) ? null : opponent.id;
  }

  playerIds(code: string): string[] {
    return this.rooms.get(code)?.room.players.map((p) => p.userId) ?? [];
  }

  async history(userId: string) {
    return this.store.history(userId, 20);
  }

  // ------------------------------------------------------------------ internals

  private async persist(active: ActiveRoom, userId: string, action: GameAction | { type: 'timeout' }) {
    const state = active.engine!.state;
    try {
      await this.store.appendEvent(state.id, state.version, userId, action);
      await this.store.saveSnapshot(active.room, state);
    } catch (error) {
      this.logger.error(`Could not persist game ${state.id}: ${(error as Error).message}`);
    }
    if (state.status === 'finished') setTimeout(() => this.rooms.delete(active.room.code), 10 * 60_000).unref();
  }

  private async reward(active: ActiveRoom) {
    const winnerId = active.engine!.state.winnerId;
    const [win, loss] = active.room.vsBot ? [COINS_PER_BOT_WIN, COINS_PER_BOT_LOSS] : [COINS_PER_WIN, COINS_PER_LOSS];
    for (const p of active.room.players) {
      if (isBotId(p.userId)) continue;
      await this.collection.credit(p.userId, p.userId === winnerId ? win : loss);
    }
  }

  /** If the game waits on a bot, let it act after a short "thinking" delay so humans can follow. */
  private scheduleBot(code: string, after: GameAction['type'] | 'start' = 'start', extraMs = 0) {
    const active = this.rooms.get(code);
    const botId = active?.engine?.awaitingPlayerId;
    if (!active?.engine || !botId || !isBotId(botId) || this.botTimers.has(code)) return;
    const timer = setTimeout(() => {
      this.botTimers.delete(code);
      void this.runBot(code, botId);
    }, BOT_DELAY_MS[after] + extraMs);
    timer.unref();
    this.botTimers.set(code, timer);
  }

  private async runBot(code: string, botId: string) {
    const engine = this.rooms.get(code)?.engine;
    if (!engine) return;
    const action = decideBotAction(engine, botId, (c) => this.catalog.get(c));
    if (!action) return;
    try {
      await this.act(botId, code, action);
      this.botFailures.delete(code);
    } catch (error) {
      const failures = (this.botFailures.get(code) ?? 0) + 1;
      this.botFailures.set(code, failures);
      this.logger.warn(`Bot action ${action.type} rejected in ${code}: ${(error as Error).message}`);
      const giveUp = { type: engine.state.phase === 'combat' ? ('pass' as const) : engine.state.attacks.length ? ('combat' as const) : ('end_turn' as const) };
      const fallback = failures >= BOT_MAX_FAILURES ? { type: 'concede' as const } : giveUp;
      await this.act(botId, code, fallback).catch(() => undefined);
    }
  }

  private emitUpdate(code: string) {
    this.events.emit(ROOM_UPDATED, { code } satisfies RoomUpdatedEvent);
  }

  private find(code: string): ActiveRoom {
    const active = this.rooms.get(code.toUpperCase());
    if (!active) throw new NotFoundError('Room not found');
    return active;
  }

  private summary({ room, engine }: ActiveRoom): RoomSummary {
    return { ...room, players: room.players.map((p) => ({ ...p })), gameId: engine?.state.id ?? null };
  }

  private newCode(): string {
    let code: string;
    do code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    while (this.rooms.has(code));
    return code;
  }
}
