import { TerrainMap } from './board-geometry';
import { isBotId } from './bot-player';
import type { GameEngine } from './game-engine';
import { CardInstance, DeclaredAttack, DiceRoll, GameState, LogEntry, ManaPool, Phase, RESPONSE_MS, Square, TURN_MS } from './game-state';
import { LiveStats } from './unit-stats';

/** A card on the table; units also carry their current stats and denials (spec 010). */
export type TableCard = CardInstance & { live?: LiveStats; rooted?: boolean; disarmed?: boolean };

export interface PublicPlayerView {
  id: string;
  username: string;
  deckName: string;
  life: number;
  nexus: Square;
  homeRow: number;
  libraryCount: number;
  handCount: number;
  battlefield: TableCard[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export interface GameView {
  id: string;
  turn: number;
  /** Squares per side */
  size: number;
  phase: Phase;
  /** Declared attacks that have not resolved yet, in order */
  attacks: DeclaredAttack[];
  /** Attacks are being resolved: nobody can act */
  resolving: boolean;
  /** Clock of the player the game waits on; null when nobody has to act or it is the bot's move */
  timer: { kind: 'turn' | 'response'; deadline: number; limitMs: number } | null;
  status: GameState['status'];
  winnerId: string | null;
  endReason: string | null;
  activePlayerId: string;
  awaitingPlayerId: string | null;
  version: number;
  you: PublicPlayerView & { hand: CardInstance[] };
  opponent: PublicPlayerView;
  log: LogEntry[];
  lastRoll: DiceRoll | null;
  terrain: TerrainMap | null;
  /** Match clock (epoch ms): start, current turn start, end (null while playing) and the server's clock now */
  clock: { startedAt: number; turnStartedAt: number; finishedAt: number | null; serverNow: number };
}

/** Projects the full game state into what one player is allowed to see (hides opponent hand & libraries). */
export function toPlayerView(engine: GameEngine, viewerId: string): GameView {
  const { state, awaitingPlayerId } = engine;
  const me = state.players.find((p) => p.id === viewerId)!;
  const opponent = state.players.find((p) => p.id !== viewerId)!;
  const pub = (p: typeof me): PublicPlayerView => ({
    id: p.id,
    username: p.username,
    deckName: p.deckName,
    life: p.life,
    nexus: p.nexus,
    homeRow: p.homeRow,
    libraryCount: p.library.length,
    handCount: p.hand.length,
    battlefield: p.battlefield.map((c) => (c.pos ? { ...c, live: engine.live(c), rooted: engine.isRooted(c), disarmed: engine.isDisarmed(c) } : c)),
    graveyard: p.graveyard,
    manaPool: p.manaPool,
    landPlayed: p.landPlayed,
  });
  return {
    id: state.id,
    turn: state.turn,
    size: state.size,
    phase: state.phase,
    attacks: state.attacks,
    resolving: state.resolving,
    timer:
      awaitingPlayerId && state.deadline && !isBotId(awaitingPlayerId)
        ? { kind: state.phase === 'combat' ? 'response' : 'turn', deadline: state.deadline, limitMs: state.phase === 'combat' ? RESPONSE_MS : TURN_MS }
        : null,
    status: state.status,
    winnerId: state.winnerId,
    endReason: state.endReason,
    activePlayerId: state.players[state.activeIndex].id,
    awaitingPlayerId,
    version: state.version,
    you: { ...pub(me), hand: me.hand },
    opponent: pub(opponent),
    log: state.log.slice(-60),
    lastRoll: state.lastRoll,
    terrain: state.terrain ?? null,
    clock: {
      startedAt: state.startedAt,
      turnStartedAt: state.turnStartedAt ?? state.startedAt,
      finishedAt: state.finishedAt ?? null,
      serverNow: Date.now(),
    },
  };
}
