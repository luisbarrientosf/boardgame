import { randomUUID } from 'crypto';
import { RuleViolationError } from '../../../shared/domain/domain-error';
import { shuffle } from '../../../shared/domain/random';
import { CardDefinition, parseManaCost } from '../../catalog/domain/card';
import {
  CardInstance,
  emptyPool,
  GameAction,
  GameState,
  LogType,
  Phase,
  PlayerState,
  STARTING_HAND,
  STARTING_LIFE,
} from './game-state';
import { formatCost, planPayment } from './mana';

export type CardLookup = (code: string) => CardDefinition;

export interface PlayerSetup {
  id: string;
  username: string;
  deckName: string;
  cardCodes: string[];
}

const MAX_LOG = 200;

/**
 * Aggregate root of a match. All rule enforcement lives here; it is pure (no I/O)
 * apart from randomness at game creation, so it can be persisted as JSON and rehydrated.
 */
export class GameEngine {
  constructor(
    public readonly state: GameState,
    private readonly card: CardLookup,
  ) {}

  static create(setups: [PlayerSetup, PlayerSetup], card: CardLookup): GameEngine {
    const order = shuffle(setups) as [PlayerSetup, PlayerSetup];
    const players = order.map((setup) => createPlayer(setup)) as [PlayerState, PlayerState];
    const engine = new GameEngine(
      {
        id: randomUUID(),
        players,
        activeIndex: 0,
        turn: 1,
        phase: 'main1',
        status: 'playing',
        winnerId: null,
        endReason: null,
        log: [],
        version: 0,
        startedAt: Date.now(),
      },
      card,
    );
    for (const player of players) for (let i = 0; i < STARTING_HAND; i++) engine.draw(player, false);
    engine.log(null, 'turn', `${players[0].username} goes first (no draw on the first turn).`);
    engine.log(players[0].id, 'turn', `Turn 1 — ${players[0].username}`);
    return engine;
  }

  get active(): PlayerState {
    return this.state.players[this.state.activeIndex];
  }

  get defending(): PlayerState {
    return this.state.players[1 - this.state.activeIndex];
  }

  /** The player the game is waiting on. */
  get awaitingPlayerId(): string | null {
    if (this.state.status !== 'playing') return null;
    return this.state.phase === 'block' ? this.defending.id : this.active.id;
  }

  player(id: string): PlayerState {
    const player = this.state.players.find((p) => p.id === id);
    if (!player) throw new RuleViolationError('You are not part of this game');
    return player;
  }

  apply(playerId: string, action: GameAction): void {
    if (this.state.status !== 'playing') throw new RuleViolationError('The game is over');
    const player = this.player(playerId);
    if (action.type === 'concede') return this.finish(this.opponentOf(player).id, `${player.username} conceded`);
    if (this.awaitingPlayerId !== playerId) throw new RuleViolationError('It is not your turn to act');

    switch (action.type) {
      case 'play_land':
        this.playLand(player, action.iid);
        break;
      case 'tap_land':
        this.tapLand(player, action.iid);
        break;
      case 'cast':
        this.cast(player, action.iid);
        break;
      case 'declare_attackers':
        this.declareAttackers(player, action.attackers);
        break;
      case 'declare_blockers':
        this.declareBlockers(player, action.blocks);
        break;
      case 'next_phase':
        this.nextPhase();
        break;
      default:
        throw new RuleViolationError('Unknown action');
    }
    this.state.version++;
  }

  // ---------------------------------------------------------------- actions

  private playLand(player: PlayerState, iid: string) {
    this.requireMainPhase();
    if (player.landPlayed) throw new RuleViolationError('You already played a land this turn');
    const card = this.takeFromHand(player, iid, 'land');
    player.battlefield.push(card);
    player.landPlayed = true;
    this.log(player.id, 'land', `${player.username} plays ${this.card(card.code).name}`);
  }

  private tapLand(player: PlayerState, iid: string) {
    this.requireMainPhase();
    const land = player.battlefield.find((c) => c.iid === iid);
    const def = land && this.card(land.code);
    if (!land || !def || def.type !== 'land' || !def.produces) throw new RuleViolationError('That is not your land');
    if (land.tapped) throw new RuleViolationError('Land is already tapped');
    land.tapped = true;
    player.manaPool[def.produces]++;
    this.log(player.id, 'mana', `${player.username} taps ${def.name} for {${def.produces}}`);
  }

  private cast(player: PlayerState, iid: string) {
    this.requireMainPhase();
    const inHand = player.hand.find((c) => c.iid === iid);
    if (!inHand) throw new RuleViolationError('Card is not in your hand');
    const def = this.card(inHand.code);
    if (def.type !== 'creature') throw new RuleViolationError('Only creatures can be cast');
    const cost = parseManaCost(def.manaCost);
    const lands = player.battlefield
      .filter((c) => !c.tapped && this.card(c.code).type === 'land')
      .map((c) => ({ iid: c.iid, color: this.card(c.code).produces! }));
    const plan = planPayment(cost, player.manaPool, lands);
    if (!plan) throw new RuleViolationError(`Not enough mana to cast ${def.name} (${formatCost(cost)})`);
    for (const landId of plan.tap) player.battlefield.find((c) => c.iid === landId)!.tapped = true;
    player.manaPool = plan.pool;
    const card = this.takeFromHand(player, iid, 'creature');
    card.summoningSick = true;
    player.battlefield.push(card);
    this.log(player.id, 'cast', `${player.username} casts ${def.name} (${formatCost(cost)}) — ${def.power}/${def.toughness}`);
  }

  private declareAttackers(player: PlayerState, attackerIds: string[]) {
    if (this.state.phase !== 'attack') throw new RuleViolationError('You can only attack during the combat phase');
    const unique = [...new Set(attackerIds)];
    const attackers = unique.map((id) => {
      const creature = player.battlefield.find((c) => c.iid === id);
      if (!creature || this.card(creature.code).type !== 'creature') throw new RuleViolationError('Invalid attacker');
      if (creature.tapped) throw new RuleViolationError(`${this.card(creature.code).name} is tapped`);
      if (creature.summoningSick) throw new RuleViolationError(`${this.card(creature.code).name} has summoning sickness`);
      return creature;
    });
    if (!attackers.length) {
      this.log(player.id, 'attack', `${player.username} does not attack`);
      return this.setPhase('main2');
    }
    for (const a of attackers) {
      a.attacking = true;
      a.tapped = true;
    }
    this.log(player.id, 'attack', `${player.username} attacks with ${attackers.map((a) => this.card(a.code).name).join(', ')}`);
    this.setPhase('block');
    if (!this.defending.battlefield.some((c) => this.canBlock(c))) this.resolveCombat([]);
  }

  private declareBlockers(player: PlayerState, blocks: { blocker: string; attacker: string }[]) {
    if (this.state.phase !== 'block') throw new RuleViolationError('No attack to block');
    const used = new Set<string>();
    const attackers = this.active.battlefield.filter((c) => c.attacking);
    for (const { blocker, attacker } of blocks) {
      const creature = player.battlefield.find((c) => c.iid === blocker);
      if (!creature || !this.canBlock(creature)) throw new RuleViolationError('Invalid blocker');
      if (used.has(blocker)) throw new RuleViolationError('A creature can block only one attacker');
      if (!attackers.some((a) => a.iid === attacker)) throw new RuleViolationError('Invalid attacker to block');
      used.add(blocker);
    }
    this.resolveCombat(blocks);
  }

  private nextPhase() {
    const next: Record<Phase, () => void> = {
      main1: () => {
        const canAttack = this.active.battlefield.some(
          (c) => this.card(c.code).type === 'creature' && !c.tapped && !c.summoningSick,
        );
        if (canAttack) return this.setPhase('attack');
        this.log(this.active.id, 'phase', 'No creatures can attack — skipping combat');
        this.setPhase('main2');
      },
      attack: () => this.declareAttackers(this.active, []),
      block: () => this.declareBlockers(this.defending, []),
      main2: () => this.endTurn(),
    };
    next[this.state.phase]();
  }

  // ---------------------------------------------------------------- combat

  private resolveCombat(blocks: { blocker: string; attacker: string }[]) {
    const attacker = this.active;
    const defender = this.defending;
    const attackers = attacker.battlefield.filter((c) => c.attacking);

    for (const { blocker, attacker: target } of blocks) defender.battlefield.find((c) => c.iid === blocker)!.blocking = target;
    for (const b of blocks) {
      const blockerDef = this.card(defender.battlefield.find((c) => c.iid === b.blocker)!.code);
      const attackerDef = this.card(attackers.find((a) => a.iid === b.attacker)!.code);
      this.log(defender.id, 'block', `${blockerDef.name} blocks ${attackerDef.name}`);
    }

    for (const a of attackers) {
      const aDef = this.card(a.code);
      // Blockers in the order they were declared.
      const blockers = blocks
        .filter((b) => b.attacker === a.iid)
        .map((b) => defender.battlefield.find((c) => c.iid === b.blocker)!);
      if (!blockers.length) {
        defender.life -= aDef.power;
        this.log(attacker.id, 'damage', `${aDef.name} deals ${aDef.power} damage to ${defender.username} (${defender.life} life)`);
        continue;
      }
      // Attacker assigns lethal damage to each blocker in order; leftover goes to the last one.
      let remaining = aDef.power;
      blockers.forEach((b, i) => {
        const lethal = Math.max(0, this.card(b.code).toughness - b.damage);
        const assigned = i === blockers.length - 1 ? remaining : Math.min(remaining, lethal);
        b.damage += assigned;
        remaining -= assigned;
      });
      a.damage += blockers.reduce((sum, b) => sum + this.card(b.code).power, 0);
    }

    this.destroyLethallyDamaged();
    for (const c of [...attacker.battlefield, ...defender.battlefield]) {
      c.attacking = false;
      c.blocking = null;
    }
    if (defender.life <= 0) return this.finish(attacker.id, `${defender.username} was reduced to 0 life`);
    this.setPhase('main2');
  }

  private destroyLethallyDamaged() {
    for (const player of this.state.players) {
      const dead = player.battlefield.filter((c) => {
        const def = this.card(c.code);
        return def.type === 'creature' && c.damage >= def.toughness;
      });
      for (const c of dead) {
        player.battlefield = player.battlefield.filter((x) => x.iid !== c.iid);
        player.graveyard.push({ ...c, damage: 0, tapped: false, attacking: false, blocking: null });
        this.log(player.id, 'death', `${this.card(c.code).name} dies`);
      }
    }
  }

  private canBlock(c: CardInstance): boolean {
    return this.card(c.code).type === 'creature' && !c.tapped;
  }

  // ---------------------------------------------------------------- turn flow

  private endTurn() {
    for (const p of this.state.players) {
      p.manaPool = emptyPool();
      for (const c of p.battlefield) c.damage = 0; // damage wears off at end of turn
    }
    this.state.activeIndex = (1 - this.state.activeIndex) as 0 | 1;
    this.state.turn++;
    const next = this.active;
    next.landPlayed = false;
    for (const c of next.battlefield) {
      c.tapped = false;
      c.summoningSick = false;
    }
    this.state.phase = 'main1';
    this.log(next.id, 'turn', `Turn ${this.state.turn} — ${next.username}`);
    this.draw(next, true);
  }

  private draw(player: PlayerState, logIt: boolean) {
    const card = player.library.shift();
    if (!card) return this.finish(this.opponentOf(player).id, `${player.username} could not draw from an empty library`);
    player.hand.push(card);
    if (logIt) this.log(player.id, 'draw', `${player.username} draws a card`);
  }

  private setPhase(phase: Phase) {
    this.state.phase = phase;
    for (const p of this.state.players) p.manaPool = emptyPool(); // mana empties between steps
  }

  private finish(winnerId: string, reason: string) {
    this.state.status = 'finished';
    this.state.winnerId = winnerId;
    this.state.endReason = reason;
    this.log(null, 'end', `${reason}. ${this.player(winnerId).username} wins!`);
    this.state.version++;
  }

  // ---------------------------------------------------------------- helpers

  private requireMainPhase() {
    if (this.state.phase !== 'main1' && this.state.phase !== 'main2') throw new RuleViolationError('Only during your main phase');
  }

  private takeFromHand(player: PlayerState, iid: string, type: 'land' | 'creature'): CardInstance {
    const index = player.hand.findIndex((c) => c.iid === iid);
    if (index < 0) throw new RuleViolationError('Card is not in your hand');
    if (this.card(player.hand[index].code).type !== type) throw new RuleViolationError(`That card is not a ${type}`);
    return player.hand.splice(index, 1)[0];
  }

  private opponentOf(player: PlayerState): PlayerState {
    return this.state.players.find((p) => p.id !== player.id)!;
  }

  private log(playerId: string | null, type: LogType, message: string) {
    const seq = (this.state.log.at(-1)?.seq ?? 0) + 1;
    this.state.log.push({ seq, at: Date.now(), playerId, type, message });
    if (this.state.log.length > MAX_LOG) this.state.log.splice(0, this.state.log.length - MAX_LOG);
  }
}

function createPlayer(setup: PlayerSetup): PlayerState {
  const library = shuffle(setup.cardCodes).map<CardInstance>((code) => ({
    iid: randomUUID().slice(0, 8),
    code,
    tapped: false,
    summoningSick: false,
    damage: 0,
    attacking: false,
    blocking: null,
  }));
  return {
    id: setup.id,
    username: setup.username,
    deckName: setup.deckName,
    life: STARTING_LIFE,
    library,
    hand: [],
    battlefield: [],
    graveyard: [],
    manaPool: emptyPool(),
    landPlayed: false,
  };
}
