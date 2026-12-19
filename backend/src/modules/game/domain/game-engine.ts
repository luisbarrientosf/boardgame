import { randomUUID } from 'crypto';
import { RuleViolationError } from '../../../shared/domain/domain-error';
import { shuffle } from '../../../shared/domain/random';
import { CardDefinition, DiceFormula, FEET_PER_SQUARE, formatDice, parseManaCost, SpellStats, UnitStats } from '../../catalog/domain/card';
import { AttackReach, BoardPiece, effectiveRange, generateTerrain, inAttackRange, inBounds, isDeploySquare, key, reachable, sameSq, terrainAt } from './board-geometry';
import {
  BOARD_SIZE,
  CardInstance,
  DEPLOY_DEPTH,
  emptyPool,
  GameAction,
  GameState,
  LogType,
  NEXUS_HP,
  PlayerState,
  Square,
  STARTING_HAND,
} from './game-state';
import { formatCost, planPayment } from './mana';

export type CardLookup = (code: string) => CardDefinition;
export type Rng = () => number;

export interface PlayerSetup {
  id: string;
  username: string;
  deckName: string;
  cardCodes: string[];
}

const MAX_LOG = 200;
const NEXUS_COLUMN = Math.floor(BOARD_SIZE / 2);

/**
 * Aggregate root of a match on the 9×9 tactics board (spec 007). All rule enforcement lives here.
 * Pure apart from randomness (shuffles, dice), which is injectable for tests.
 */
export class GameEngine {
  constructor(
    public readonly state: GameState,
    private readonly card: CardLookup,
    private readonly rng: Rng = Math.random,
  ) {}

  static create(setups: [PlayerSetup, PlayerSetup], card: CardLookup, rng: Rng = Math.random): GameEngine {
    const order = shuffle(setups) as [PlayerSetup, PlayerSetup];
    const players = order.map((setup, i) => createPlayer(setup, i === 0 ? 0 : BOARD_SIZE - 1)) as [PlayerState, PlayerState];
    const engine = new GameEngine(
      {
        id: randomUUID(),
        players,
        activeIndex: 0,
        turn: 1,
        phase: 'main',
        status: 'playing',
        winnerId: null,
        endReason: null,
        log: [],
        lastRoll: null,
        terrain: generateTerrain(rng),
        version: 0,
        startedAt: Date.now(),
        turnStartedAt: Date.now(),
      },
      card,
      rng,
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
    return this.state.status === 'playing' ? this.active.id : null;
  }

  player(id: string): PlayerState {
    const player = this.state.players.find((p) => p.id === id);
    if (!player) throw new RuleViolationError('You are not part of this game');
    return player;
  }

  unitStats(c: CardInstance): UnitStats {
    const unit = this.card(c.code).unit;
    if (!unit) throw new RuleViolationError('That card is not a unit');
    return unit;
  }

  apply(playerId: string, action: GameAction): void {
    if (this.state.status !== 'playing') throw new RuleViolationError('The game is over');
    const player = this.player(playerId);
    if (action.type === 'concede') return this.finish(this.opponentOf(player).id, `${player.username} conceded`);
    if (this.awaitingPlayerId !== playerId) throw new RuleViolationError('It is not your turn');

    switch (action.type) {
      case 'play_land':
        this.playLand(player, action.iid);
        break;
      case 'tap_land':
        this.tapLand(player, action.iid);
        break;
      case 'cast':
        this.cast(player, action.iid, { x: action.x, y: action.y });
        break;
      case 'move':
        this.move(player, action.iid, { x: action.x, y: action.y });
        break;
      case 'attack':
        this.attack(player, action.iid, { x: action.x, y: action.y });
        break;
      case 'ability':
        this.useAbility(player, action.iid);
        break;
      case 'end_turn':
        this.endTurn();
        break;
      default:
        throw new RuleViolationError('Unknown action');
    }
    this.state.version++;
  }

  // ---------------------------------------------------------------- queries (used by the bot and views)

  units(player: PlayerState): CardInstance[] {
    return player.battlefield.filter((c) => c.pos);
  }

  /** Everything that occupies a square. */
  pieces(): BoardPiece[] {
    return this.state.players.flatMap((p) => [
      { pos: p.nexus, owner: p.id, nexus: true },
      ...this.units(p).map((u) => ({ pos: u.pos!, owner: p.id })),
    ]);
  }

  occupied(s: Square): boolean {
    return this.pieces().some((p) => sameSq(p.pos, s));
  }

  reachableFor(player: PlayerState, unit: CardInstance): Map<string, number> {
    if (!unit.pos || unit.summoningSick) return new Map();
    return reachable(unit.pos, player.id, unit.movesLeft, this.pieces(), this.state.terrain, this.unitStats(unit).terrain?.type);
  }

  /** The unit's terrain perk if it stands on its home terrain (spec 008). */
  perk(unit: CardInstance): 'attack' | 'guard' | 'range' | null {
    const home = this.card(unit.code).unit?.terrain;
    if (!home || !unit.pos) return null;
    return terrainAt(this.state.terrain, unit.pos) === home.type ? home.perk : null;
  }

  /** Attack reach of a unit where it stands (terrain perk included). */
  reachOf(unit: CardInstance): AttackReach {
    const s = this.unitStats(unit);
    return { range: effectiveRange(s.range, this.perk(unit) === 'range'), shape: s.attackShape, min: s.minRange };
  }

  /** Squares a spell in hand can target right now (spec 008). */
  spellTargets(player: PlayerState, spell: SpellStats): Square[] {
    const enemy = this.opponentOf(player);
    if (spell.effect === 'damage' || spell.effect === 'destroy') {
      const units = this.units(enemy).filter((u) => !u.shielded).map((u) => u.pos!);
      return spell.effect === 'damage' && spell.nexus ? [enemy.nexus, ...units] : units;
    }
    return this.units(player)
      .filter((u) => !(spell.effect === 'heal' && u.hp >= this.unitStats(u).hp) && !(spell.effect === 'shield' && u.shielded))
      .map((u) => u.pos!);
  }

  /** Enemy squares (units or nexus) this unit can attack right now. */
  targetsFor(player: PlayerState, unit: CardInstance): Square[] {
    if (!unit.pos || unit.summoningSick || unit.attacked) return [];
    const enemy = this.opponentOf(player);
    const reach = this.reachOf(unit);
    return [enemy.nexus, ...this.units(enemy).map((u) => u.pos!)].filter((s) => inAttackRange(unit.pos!, s, reach));
  }

  canPay(player: PlayerState, notation: string): boolean {
    return !!planPayment(parseManaCost(notation), player.manaPool, this.untappedLands(player));
  }

  // ---------------------------------------------------------------- actions

  private playLand(player: PlayerState, iid: string) {
    if (player.landPlayed) throw new RuleViolationError('You already played a land this turn');
    const card = this.takeFromHand(player, iid, 'land');
    player.battlefield.push(card);
    player.landPlayed = true;
    this.log(player.id, 'land', `${player.username} plays ${this.card(card.code).name}`);
  }

  private tapLand(player: PlayerState, iid: string) {
    const land = player.battlefield.find((c) => c.iid === iid);
    const def = land && this.card(land.code);
    if (!land || !def || def.type !== 'land' || !def.produces) throw new RuleViolationError('That is not your land');
    if (land.tapped) throw new RuleViolationError('Land is already tapped');
    land.tapped = true;
    player.manaPool[def.produces]++;
    this.log(player.id, 'mana', `${player.username} taps ${def.name} for {${def.produces}}`);
  }

  private cast(player: PlayerState, iid: string, at: Square) {
    const inHand = player.hand.find((c) => c.iid === iid);
    if (!inHand) throw new RuleViolationError('Card is not in your hand');
    const def = this.card(inHand.code);
    if (def.type === 'spell' && def.spell) return this.castSpell(player, inHand, def, def.spell, at);
    if (def.type !== 'creature' || !def.unit) throw new RuleViolationError('Only creatures can be deployed');
    if (!isDeploySquare(player.homeRow, at, DEPLOY_DEPTH)) throw new RuleViolationError('Deploy on your first two rows');
    if (this.occupied(at)) throw new RuleViolationError('That square is occupied');
    this.pay(player, def.manaCost, def.name);
    const card = this.takeFromHand(player, iid, 'creature');
    Object.assign(card, { pos: at, hp: def.unit.hp, summoningSick: true, movesLeft: 0, attacked: false, abilityUsed: false, bonusDice: [], shielded: false });
    player.battlefield.push(card);
    this.log(player.id, 'cast', `${player.username} deploys ${def.name} (${formatCost(parseManaCost(def.manaCost))})`);
  }

  private castSpell(player: PlayerState, inHand: CardInstance, def: CardDefinition, spell: SpellStats, at: Square) {
    const enemy = this.opponentOf(player);
    if (!this.spellTargets(player, spell).some((s) => sameSq(s, at))) {
      const shielded = this.units(enemy).some((u) => u.shielded && sameSq(u.pos!, at));
      throw new RuleViolationError(shielded ? 'That unit is shielded' : `${def.name} cannot target that square`);
    }
    this.pay(player, def.manaCost, def.name);
    player.hand = player.hand.filter((c) => c.iid !== inHand.iid);
    player.graveyard.push(inHand);
    const foe = this.units(enemy).find((u) => sameSq(u.pos!, at));
    const ally = this.units(player).find((u) => sameSq(u.pos!, at));
    const name = (u: CardInstance) => this.card(u.code).name;
    const dice = spell.dice ?? { base: 0, count: 0, sides: 4 };
    const formula = spell.dice ? formatDice(spell.dice) : '';
    const rollIt = (iid: string) => {
      const roll = this.roll(dice, []);
      this.setRoll(player.id, iid, 'spell', formula, roll, at, def.code);
      return roll;
    };

    switch (spell.effect) {
      case 'damage': {
        if (!foe) {
          const roll = rollIt(inHand.iid);
          enemy.life = Math.max(0, enemy.life - roll.total);
          this.log(player.id, 'spell', `${def.name} hits ${enemy.username}'s Nexus: ${formula} [${roll.rolls.join(', ')}] = ${roll.total} (${enemy.life} HP)`);
          if (enemy.life <= 0) this.finish(player.id, `${enemy.username}'s Nexus was destroyed`);
          return;
        }
        const roll = rollIt(foe.iid);
        const dealt = this.damageUnit(enemy, foe, roll.total);
        this.log(player.id, 'spell', `${def.name} hits ${name(foe)}: ${formula} [${roll.rolls.join(', ')}] = ${dealt} damage`);
        return;
      }
      case 'destroy':
        this.log(player.id, 'spell', `${def.name} destroys ${name(foe!)}`);
        this.kill(enemy, foe!);
        return;
      case 'heal': {
        const roll = rollIt(ally!.iid);
        const before = ally!.hp;
        ally!.hp = Math.min(this.unitStats(ally!).hp, ally!.hp + roll.total);
        this.log(player.id, 'spell', `${def.name} heals ${name(ally!)}: ${formula} [${roll.rolls.join(', ')}] → +${ally!.hp - before} HP`);
        return;
      }
      case 'empower':
        ally!.bonusDice.push({ count: dice.count, sides: dice.sides });
        this.log(player.id, 'spell', `${def.name}: ${name(ally!)}'s next attack +${formula}`);
        return;
      case 'haste': {
        const roll = rollIt(ally!.iid);
        ally!.movesLeft += roll.total;
        this.log(player.id, 'spell', `${def.name}: ${name(ally!)} gains ${roll.total * FEET_PER_SQUARE} ft of movement`);
        return;
      }
      case 'shield':
        ally!.shielded = true;
        this.log(player.id, 'spell', `${def.name}: ${name(ally!)} is immune until ${player.username}'s next turn`);
        return;
    }
  }

  /** Applies damage to a unit (shield and guard perk included); returns the damage actually dealt. */
  private damageUnit(owner: PlayerState, victim: CardInstance, amount: number): number {
    let dealt = amount;
    if (victim.shielded) dealt = 0;
    else if (this.perk(victim) === 'guard') dealt = Math.max(0, amount - 2);
    victim.hp = Math.max(0, victim.hp - dealt);
    if (victim.hp <= 0) this.kill(owner, victim);
    return dealt;
  }

  private kill(owner: PlayerState, victim: CardInstance) {
    owner.battlefield = owner.battlefield.filter((c) => c.iid !== victim.iid);
    owner.graveyard.push({ ...victim, pos: null, hp: 0, bonusDice: [], shielded: false });
    this.log(owner.id, 'death', `${this.card(victim.code).name} is destroyed`);
  }

  private move(player: PlayerState, iid: string, to: Square) {
    const unit = this.ownUnit(player, iid);
    const name = this.card(unit.code).name;
    if (unit.summoningSick) throw new RuleViolationError(`${name} was just deployed and cannot move yet`);
    if (!inBounds(to)) throw new RuleViolationError('Outside the board');
    const cost = this.reachableFor(player, unit).get(key(to));
    if (cost === undefined) throw new RuleViolationError(`${name} cannot reach that square (${unit.movesLeft} squares left)`);
    unit.pos = to;
    unit.movesLeft -= cost;
    this.log(player.id, 'move', `${name} moves ${cost * FEET_PER_SQUARE} ft`);
  }

  private attack(player: PlayerState, iid: string, target: Square) {
    const unit = this.ownUnit(player, iid);
    const def = this.card(unit.code);
    if (unit.summoningSick) throw new RuleViolationError(`${def.name} was just deployed and cannot attack yet`);
    if (unit.attacked) throw new RuleViolationError(`${def.name} already attacked this turn`);
    if (!inAttackRange(unit.pos!, target, this.reachOf(unit))) throw new RuleViolationError('Target is out of range');
    const enemy = this.opponentOf(player);
    const victim = this.units(enemy).find((u) => sameSq(u.pos!, target));
    const hitsNexus = sameSq(enemy.nexus, target);
    if (!victim && !hitsNexus) throw new RuleViolationError('There is no enemy there');

    // Terrain perk: +1d4 while standing on its home terrain (spec 008)
    const extra = this.perk(unit) === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice;
    const roll = this.roll({ ...def.unit!.attack }, extra);
    unit.attacked = true;
    unit.bonusDice = [];
    const formula = formatDice(def.unit!.attack) + extra.map((d) => `+${d.count}d${d.sides}`).join('');
    this.setRoll(player.id, unit.iid, 'attack', formula, roll, target);
    const shown = roll.rolls.length ? `${formula} [${roll.rolls.join(', ')}]` : formula; // flat damage rolls nothing

    if (hitsNexus) {
      enemy.life = Math.max(0, enemy.life - roll.total);
      this.log(player.id, 'damage', `${def.name} hits ${enemy.username}'s Nexus: ${shown} = ${roll.total} (${enemy.life} HP)`);
      if (enemy.life <= 0) this.finish(player.id, `${enemy.username}'s Nexus was destroyed`);
      return;
    }
    const vDef = this.card(victim!.code);
    const note = victim!.shielded ? ' (shielded)' : this.perk(victim!) === 'guard' ? ' (−2 terrain guard)' : '';
    const dealt = roll.total - (victim!.shielded ? roll.total : this.perk(victim!) === 'guard' ? Math.min(2, roll.total) : 0);
    this.log(player.id, 'attack', `${def.name} attacks ${vDef.name}: ${shown} = ${dealt} damage${note}`);
    this.damageUnit(enemy, victim!, roll.total);
  }

  private useAbility(player: PlayerState, iid: string) {
    const unit = this.ownUnit(player, iid);
    const def = this.card(unit.code);
    const ability = def.unit!.ability;
    if (!ability) throw new RuleViolationError(`${def.name} has no ability`);
    if (unit.abilityUsed) throw new RuleViolationError('Ability already used this turn');
    const max = def.unit!.hp;
    if (ability.kind === 'heal' && unit.hp >= max) throw new RuleViolationError(`${def.name} is already at full HP`);
    this.pay(player, ability.cost, def.name);
    unit.abilityUsed = true;
    const formula = formatDice(ability.dice);
    if (ability.kind === 'empower_attack') {
      unit.bonusDice.push({ count: ability.dice.count, sides: ability.dice.sides });
      this.log(player.id, 'ability', `${def.name} is empowered: next attack +${formula}`);
      return;
    }
    const roll = this.roll(ability.dice, []);
    this.setRoll(player.id, unit.iid, ability.kind, formula, roll);
    if (ability.kind === 'heal') {
      const before = unit.hp;
      unit.hp = Math.min(max, unit.hp + roll.total);
      this.log(player.id, 'ability', `${def.name} heals ${formula} [${roll.rolls.join(', ')}] → +${unit.hp - before} HP`);
    } else {
      unit.movesLeft += roll.total;
      this.log(player.id, 'ability', `${def.name} gains ${formula} [${roll.rolls.join(', ')}] = ${roll.total * FEET_PER_SQUARE} ft of movement`);
    }
  }

  // ---------------------------------------------------------------- turn flow

  private endTurn() {
    for (const p of this.state.players) p.manaPool = emptyPool();
    this.state.activeIndex = (1 - this.state.activeIndex) as 0 | 1;
    this.state.turn++;
    this.state.turnStartedAt = Date.now();
    const next = this.active;
    next.landPlayed = false;
    for (const c of next.battlefield) {
      c.tapped = false;
      if (!c.pos) continue;
      c.summoningSick = false;
      c.attacked = false;
      c.abilityUsed = false;
      c.bonusDice = [];
      c.shielded = false;
      c.movesLeft = Math.floor(this.unitStats(c).speed / FEET_PER_SQUARE);
    }
    this.log(next.id, 'turn', `Turn ${this.state.turn} — ${next.username}`);
    this.draw(next, true);
  }

  private draw(player: PlayerState, logIt: boolean) {
    const card = player.library.shift();
    if (!card) return this.finish(this.opponentOf(player).id, `${player.username} could not draw from an empty library`);
    player.hand.push(card);
    if (logIt) this.log(player.id, 'draw', `${player.username} draws a card`);
  }

  private finish(winnerId: string, reason: string) {
    this.state.status = 'finished';
    this.state.finishedAt = Date.now();
    this.state.winnerId = winnerId;
    this.state.endReason = reason;
    this.log(null, 'end', `${reason}. ${this.player(winnerId).username} wins!`);
    this.state.version++;
  }

  // ---------------------------------------------------------------- helpers

  private roll(dice: DiceFormula, extra: { count: number; sides: number }[]) {
    const all = [{ count: dice.count, sides: dice.sides }, ...extra];
    const rolls = all.flatMap((d) => Array.from({ length: d.count }, () => 1 + Math.floor(this.rng() * d.sides)));
    return { rolls, base: dice.base, total: dice.base + rolls.reduce((a, b) => a + b, 0) };
  }

  private setRoll(
    playerId: string,
    iid: string,
    kind: 'attack' | 'heal' | 'empower_move' | 'spell',
    formula: string,
    roll: { rolls: number[]; base: number; total: number },
    target?: Square,
    spell?: string,
  ) {
    this.state.lastRoll = { seq: (this.state.lastRoll?.seq ?? 0) + 1, playerId, iid, kind, formula, ...roll, ...(target ? { target } : {}), ...(spell ? { spell } : {}) };
  }

  private untappedLands(player: PlayerState) {
    return player.battlefield
      .filter((c) => !c.tapped && this.card(c.code).type === 'land')
      .map((c) => ({ iid: c.iid, color: this.card(c.code).produces! }));
  }

  private pay(player: PlayerState, notation: string, what: string) {
    const cost = parseManaCost(notation);
    const plan = planPayment(cost, player.manaPool, this.untappedLands(player));
    if (!plan) throw new RuleViolationError(`Not enough mana for ${what} (${formatCost(cost)})`);
    for (const landId of plan.tap) player.battlefield.find((c) => c.iid === landId)!.tapped = true;
    player.manaPool = plan.pool;
  }

  private ownUnit(player: PlayerState, iid: string): CardInstance {
    const unit = player.battlefield.find((c) => c.iid === iid && c.pos);
    if (!unit) throw new RuleViolationError('That is not your unit');
    return unit;
  }

  private takeFromHand(player: PlayerState, iid: string, type: 'land' | 'creature' | 'spell'): CardInstance {
    const index = player.hand.findIndex((c) => c.iid === iid);
    if (index < 0) throw new RuleViolationError('Card is not in your hand');
    if (this.card(player.hand[index].code).type !== type) throw new RuleViolationError(`That card is not a ${type}`);
    return player.hand.splice(index, 1)[0];
  }

  opponentOf(player: PlayerState): PlayerState {
    return this.state.players.find((p) => p.id !== player.id)!;
  }

  private log(playerId: string | null, type: LogType, message: string) {
    const seq = (this.state.log.at(-1)?.seq ?? 0) + 1;
    this.state.log.push({ seq, at: Date.now(), playerId, type, message });
    if (this.state.log.length > MAX_LOG) this.state.log.splice(0, this.state.log.length - MAX_LOG);
  }
}

function createPlayer(setup: PlayerSetup, homeRow: number): PlayerState {
  const library = shuffle(setup.cardCodes).map<CardInstance>((code) => ({
    iid: randomUUID().slice(0, 8),
    code,
    tapped: false,
    summoningSick: false,
    pos: null,
    hp: 0,
    movesLeft: 0,
    attacked: false,
    abilityUsed: false,
    bonusDice: [],
  }));
  return {
    id: setup.id,
    username: setup.username,
    deckName: setup.deckName,
    life: NEXUS_HP,
    nexus: { x: NEXUS_COLUMN, y: homeRow },
    homeRow,
    library,
    hand: [],
    battlefield: [],
    graveyard: [],
    manaPool: emptyPool(),
    landPlayed: false,
  };
}
