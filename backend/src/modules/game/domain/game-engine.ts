import { randomUUID } from 'crypto';
import { RuleViolationError } from '../../../shared/domain/domain-error';
import { shuffle } from '../../../shared/domain/random';
import { CardDefinition, DiceFormula, DrawTrigger, formatDice, parseManaCost, SpellStats, TARGETED_ABILITIES, UnitAbility, UnitStats } from '../../catalog/domain/card';
import { AttackReach, BoardPiece, generateTerrain, inAttackRange, inBounds, isDeploySquare, key, manhattan, reachable, sameSq } from './board-geometry';
import {
  CardInstance,
  DEFAULT_BOARD_SIZE,
  DeclaredAttack,
  DEPLOY_DEPTH,
  DiceRoll,
  emptyPool,
  GameAction,
  GameState,
  LogType,
  MIN_AFTER_COMBAT_MS,
  NEXUS_HP,
  PlayerState,
  RESPONSE_MS,
  Square,
  STARTING_HAND,
  STRIKE_MS,
  TURN_MS,
} from './game-state';
import { formatCost, planPayment } from './mana';
import { LiveStats, liveStats } from './unit-stats';

export type CardLookup = (code: string) => CardDefinition;
export type Rng = () => number;

export interface PlayerSetup {
  id: string;
  username: string;
  deckName: string;
  cardCodes: string[];
}

type LogParams = Record<string, string | number>;

const MAX_LOG = 200;
/** Card codes travel in log params with this mark, so each client can show the name in its language. */
const cardRef = (code: string) => `#${code}`;

/**
 * Aggregate root of a match on the tactics board (specs 007, 008, 010). All rule enforcement lives here.
 * Pure apart from randomness (shuffles, dice) and the clock, both injectable for tests.
 */
export class GameEngine {
  constructor(
    public readonly state: GameState,
    private readonly card: CardLookup,
    private readonly rng: Rng = Math.random,
    private readonly now: () => number = Date.now,
  ) {}

  static create(setups: [PlayerSetup, PlayerSetup], card: CardLookup, size: number = DEFAULT_BOARD_SIZE, rng: Rng = Math.random, now: () => number = Date.now): GameEngine {
    const order = shuffle(setups) as [PlayerSetup, PlayerSetup];
    const players = order.map((setup, i) => createPlayer(setup, i === 0 ? 0 : size - 1, size)) as [PlayerState, PlayerState];
    const engine = new GameEngine(
      {
        id: randomUUID(),
        size,
        players,
        activeIndex: 0,
        turn: 1,
        phase: 'main1',
        attacks: [],
        priority: null,
        resolving: false,
        deadline: now() + TURN_MS,
        status: 'playing',
        winnerId: null,
        endReason: null,
        log: [],
        lastRoll: null,
        terrain: generateTerrain(rng, size),
        version: 0,
        startedAt: now(),
        turnStartedAt: now(),
      },
      card,
      rng,
      now,
    );
    for (const player of players) for (let i = 0; i < STARTING_HAND; i++) engine.drawForTurn(player, false);
    engine.log(null, 'turn', 'first', { player: players[0].username });
    engine.log(players[0].id, 'turn', 'turn', { turn: 1, player: players[0].username });
    return engine;
  }

  get active(): PlayerState {
    return this.state.players[this.state.activeIndex];
  }

  get defending(): PlayerState {
    return this.state.players[1 - this.state.activeIndex];
  }

  /** The player the game is waiting on: whoever has priority in combat, the active player otherwise. */
  get awaitingPlayerId(): string | null {
    if (this.state.status !== 'playing' || this.state.resolving) return null;
    return this.state.priority?.playerId ?? this.active.id;
  }

  player(id: string): PlayerState {
    const player = this.state.players.find((p) => p.id === id);
    if (!player) throw new RuleViolationError('You are not part of this game');
    return player;
  }

  opponentOf(player: PlayerState): PlayerState {
    return this.state.players.find((p) => p.id !== player.id)!;
  }

  apply(playerId: string, action: GameAction): void {
    if (this.state.status !== 'playing') throw new RuleViolationError('The game is over');
    const player = this.player(playerId);
    if (action.type === 'concede') return this.finish(this.opponentOf(player).id, 'concede', player);
    if (this.awaitingPlayerId !== playerId) throw new RuleViolationError(this.state.phase === 'combat' ? 'You do not have priority' : 'It is not your turn');

    switch (action.type) {
      case 'play_land':
        this.requireMain();
        this.playLand(player, action.iid);
        break;
      case 'tap_land':
        this.tapLand(player, action.iid);
        break;
      case 'cast':
        this.cast(player, action.iid, { x: action.x, y: action.y });
        this.passPriorityAfterPlay();
        break;
      case 'move':
        this.requireMain();
        this.move(player, action.iid, { x: action.x, y: action.y });
        break;
      case 'attack':
        this.declareAttack(player, action.iid, { x: action.x, y: action.y });
        break;
      case 'cancel_attack':
        this.cancelAttack(player, action.iid);
        break;
      case 'ability':
        this.useAbility(player, action.iid, action.x === undefined || action.y === undefined ? null : { x: action.x, y: action.y });
        this.passPriorityAfterPlay();
        break;
      case 'combat':
        this.startCombat(player);
        break;
      case 'pass':
        this.pass(player);
        break;
      case 'end_turn':
        this.requireMain();
        if (this.state.attacks.length) throw new RuleViolationError('Resolve or cancel your attacks first');
        this.endTurn();
        break;
      default:
        throw new RuleViolationError('Unknown action');
    }
    this.state.version++;
  }

  /** The player the game waits on ran out of time: a pass in combat, the end of the turn otherwise. */
  expire(): void {
    if (!this.awaitingPlayerId) return;
    const late = this.player(this.awaitingPlayerId);
    this.log(late.id, 'phase', 'timeout', { player: late.username });
    if (this.state.phase === 'combat') this.pass(late);
    else this.endTurn();
    this.state.version++;
  }

  /** Gives whoever is playing a full clock (after a server restart). */
  restartClock(): void {
    if (this.state.status !== 'playing') return;
    this.state.deadline = this.now() + (this.state.phase === 'combat' ? RESPONSE_MS : TURN_MS);
  }

  // ---------------------------------------------------------------- queries (used by the bot and views)

  /** Everything of a player on the board: creatures and artifacts. */
  units(player: PlayerState): CardInstance[] {
    return player.battlefield.filter((c) => c.pos);
  }

  creatures(player: PlayerState): CardInstance[] {
    return this.units(player).filter((c) => this.isCreature(c));
  }

  isCreature(unit: CardInstance): boolean {
    return this.card(unit.code).type === 'creature';
  }

  /** Printed stats. */
  unitStats(c: CardInstance): UnitStats {
    const unit = this.card(c.code).unit;
    if (!unit) throw new RuleViolationError('That card is not a unit');
    return unit;
  }

  ownerOf(unit: CardInstance): PlayerState {
    return this.state.players.find((p) => p.battlefield.some((c) => c.iid === unit.iid))!;
  }

  /** Current stats: weapon, auras, synergies and terrain included (spec 010). */
  live(unit: CardInstance): LiveStats {
    return liveStats(this.state, this.card, this.ownerOf(unit), unit);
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

  canMove(unit: CardInstance): boolean {
    return this.isCreature(unit) && (!unit.summoningSick || this.live(unit).keywords.includes('rush')) && !this.isRooted(unit);
  }

  canAttack(unit: CardInstance): boolean {
    return this.isCreature(unit) && !unit.attacked && (!unit.summoningSick || this.live(unit).keywords.includes('ambush')) && !this.isDisarmed(unit);
  }

  isRooted(unit: CardInstance): boolean {
    return (unit.rootedUntil ?? 0) >= this.state.turn;
  }

  isDisarmed(unit: CardInstance): boolean {
    return (unit.disarmedUntil ?? 0) >= this.state.turn;
  }

  isDeclared(unit: CardInstance): boolean {
    return this.state.attacks.some((a) => a.iid === unit.iid);
  }

  reachableFor(player: PlayerState, unit: CardInstance): Map<string, number> {
    if (!unit.pos || !this.canMove(unit)) return new Map();
    return reachable(unit.pos, player.id, unit.movesLeft, this.pieces(), this.state.size, this.state.terrain, this.unitStats(unit).terrain?.type);
  }

  /** Attack reach of a unit where it stands (weapon and terrain included). */
  reachOf(unit: CardInstance): AttackReach {
    const s = this.unitStats(unit);
    return { range: this.live(unit).range, shape: s.attackShape, min: s.minRange };
  }

  /** Enemy squares (units or nexus) this unit can attack from where it is. */
  targetsFor(player: PlayerState, unit: CardInstance): Square[] {
    if (!unit.pos || !this.canAttack(unit)) return [];
    const enemy = this.opponentOf(player);
    const reach = this.reachOf(unit);
    return [enemy.nexus, ...this.units(enemy).map((u) => u.pos!)].filter((s) => inAttackRange(unit.pos!, s, reach));
  }

  /** Squares where a card from hand can go right now (spells, creatures, artifacts and weapons). */
  castTargets(player: PlayerState, def: CardDefinition): Square[] {
    if (def.type === 'spell') return this.spellTargets(player, def.spell!);
    if (def.type === 'weapon') return this.creatures(player).map((u) => u.pos!);
    if (def.type !== 'creature' && def.type !== 'artifact') return [];
    const squares: Square[] = [];
    for (let y = 0; y < this.state.size; y++) for (let x = 0; x < this.state.size; x++) if (this.canDeploy(player, def, { x, y })) squares.push({ x, y });
    return squares;
  }

  /** Creatures: own zone. Artifacts: own zone or next to one of your creatures (spec 010). */
  private canDeploy(player: PlayerState, def: CardDefinition, at: Square): boolean {
    if (!inBounds(at, this.state.size) || this.occupied(at)) return false;
    if (isDeploySquare(player.homeRow, at, this.state.size, DEPLOY_DEPTH)) return true;
    return def.type === 'artifact' && this.creatures(player).some((u) => manhattan(u.pos!, at) === 1);
  }

  /** Squares a spell can target right now (specs 008, 010). */
  spellTargets(player: PlayerState, spell: SpellStats): Square[] {
    const enemy = this.opponentOf(player);
    const ownTurn = this.active.id === player.id;
    const at = (units: CardInstance[]) => units.map((u) => u.pos!);
    switch (spell.effect) {
      case 'damage':
      case 'destroy': {
        const units = at(this.units(enemy).filter((u) => !u.shielded));
        return spell.nexus ? [enemy.nexus, ...units] : units;
      }
      case 'disarm':
      case 'root':
      case 'stun':
        return at(this.creatures(enemy).filter((u) => !u.shielded));
      case 'draw':
        return [player.nexus];
      case 'heal':
        return at(this.units(player).filter((u) => u.hp < this.live(u).maxHp));
      case 'shield':
        return at(this.units(player).filter((u) => !u.shielded));
      // Nobody moves or attacks on the rival's turn
      case 'empower':
        return ownTurn && this.state.phase !== 'main2' ? at(this.creatures(player).filter((u) => !u.attacked)) : [];
      case 'haste':
        return ownTurn && this.state.phase !== 'combat' ? at(this.creatures(player).filter((u) => this.canMove(u))) : [];
    }
  }

  /** Can this ability be used now, apart from its mana? Targeted ones also need a target. */
  abilityReady(player: PlayerState, unit: CardInstance): boolean {
    const ability = this.unitStats(unit).ability;
    if (!ability || !unit.pos || unit.abilityUsed) return false;
    const ownTurn = this.active.id === player.id;
    switch (ability.kind) {
      case 'heal':
        return unit.hp < this.live(unit).maxHp;
      case 'empower_attack':
        return ownTurn && this.state.phase !== 'main2' && !unit.attacked;
      case 'empower_move':
        return ownTurn && this.state.phase !== 'combat' && this.canMove(unit);
      case 'shield':
        return !unit.shielded;
      case 'draw':
        return true;
      default:
        return this.abilityTargets(player, unit).length > 0;
    }
  }

  /** Squares a targeted ability can choose. */
  abilityTargets(player: PlayerState, unit: CardInstance): Square[] {
    const ability = this.unitStats(unit).ability;
    if (!ability || !unit.pos || !TARGETED_ABILITIES.includes(ability.kind)) return [];
    const near = (u: CardInstance) => manhattan(u.pos!, unit.pos!) <= (ability.range ?? 1);
    if (ability.kind === 'mend') return this.units(player).filter((u) => near(u) && u.hp < this.live(u).maxHp).map((u) => u.pos!);
    return this.creatures(this.opponentOf(player)).filter((u) => near(u) && !u.shielded).map((u) => u.pos!);
  }

  canPay(player: PlayerState, notation: string): boolean {
    return !!planPayment(parseManaCost(notation), player.manaPool, this.untappedLands(player));
  }

  // ---------------------------------------------------------------- main phases

  private requireMain() {
    if (this.state.phase === 'combat') throw new RuleViolationError('You can only do that in a main phase');
  }

  private playLand(player: PlayerState, iid: string) {
    if (player.landPlayed) throw new RuleViolationError('You already played a land this turn');
    const card = this.fromHand(player, iid);
    if (this.card(card.code).type !== 'land') throw new RuleViolationError('That card is not a land');
    this.removeFromHand(player, iid);
    player.battlefield.push(card);
    player.landPlayed = true;
    this.log(player.id, 'land', 'land', { player: player.username, card: cardRef(card.code) });
  }

  private tapLand(player: PlayerState, iid: string) {
    const land = player.battlefield.find((c) => c.iid === iid);
    const def = land && this.card(land.code);
    if (!land || !def || def.type !== 'land' || !def.produces) throw new RuleViolationError('That is not your land');
    if (land.tapped) throw new RuleViolationError('Land is already tapped');
    land.tapped = true;
    player.manaPool[def.produces]++;
    this.log(player.id, 'mana', 'mana', { player: player.username, card: cardRef(def.code), mana: def.produces });
  }

  private cast(player: PlayerState, iid: string, at: Square) {
    const card = this.fromHand(player, iid);
    const def = this.card(card.code);
    if (def.type === 'spell') return this.castSpell(player, card, def, def.spell!, at);
    this.requireMain();
    if (def.type === 'weapon') return this.equip(player, card, def, at);
    if (def.type === 'land') throw new RuleViolationError('Lands are played, not cast');
    this.deploy(player, card, def, at);
  }

  /** Puts a creature or an artifact on the board. */
  private deploy(player: PlayerState, card: CardInstance, def: CardDefinition, at: Square) {
    if (!inBounds(at, this.state.size)) throw new RuleViolationError('Outside the board');
    if (this.occupied(at)) throw new RuleViolationError('That square is occupied');
    if (!this.canDeploy(player, def, at))
      throw new RuleViolationError(def.type === 'artifact' ? 'Deploy artifacts on your first two rows or next to one of your creatures' : 'Deploy on your first two rows');
    this.pay(player, def.manaCost, def);
    this.removeFromHand(player, card.iid);
    Object.assign(card, { pos: at, hp: def.unit!.hp, summoningSick: true, movesLeft: 0, attacked: false, abilityUsed: false, bonusDice: [], shielded: false, weapon: null });
    player.battlefield.push(card);
    this.log(player.id, def.type === 'artifact' ? 'artifact' : 'cast', 'deploy', { player: player.username, card: cardRef(def.code), cost: formatCost(parseManaCost(def.manaCost)) });
    const live = this.live(card);
    if (live.keywords.includes('rush')) card.movesLeft = live.speed;
    this.trigger(player, def, 'deploy');
  }

  private equip(player: PlayerState, card: CardInstance, def: CardDefinition, at: Square) {
    const bearer = this.creatures(player).find((u) => sameSq(u.pos!, at));
    if (!bearer) throw new RuleViolationError('Weapons go on one of your creatures');
    this.pay(player, def.manaCost, def);
    this.removeFromHand(player, card.iid);
    const before = this.live(bearer);
    if (bearer.weapon) player.graveyard.push(blankCard(bearer.weapon.code, bearer.weapon.iid));
    bearer.weapon = { iid: card.iid, code: card.code };
    const after = this.live(bearer);
    bearer.hp = Math.min(after.maxHp, bearer.hp + Math.max(0, after.maxHp - before.maxHp));
    // Speed counts right away; a creature that just entered needs `rush` to use it.
    const couldMove = !bearer.summoningSick || before.keywords.includes('rush');
    const canMoveNow = !bearer.summoningSick || after.keywords.includes('rush');
    if (couldMove) bearer.movesLeft = Math.max(0, bearer.movesLeft + after.speed - before.speed);
    else if (canMoveNow) bearer.movesLeft = after.speed;
    this.log(player.id, 'equip', 'equip', { player: player.username, weapon: cardRef(def.code), card: cardRef(bearer.code) });
    this.dropImpossibleAttacks();
  }

  private move(player: PlayerState, iid: string, to: Square) {
    const unit = this.ownUnit(player, iid);
    const def = this.card(unit.code);
    if (def.type === 'artifact') throw new RuleViolationError('Artifacts cannot move');
    if (this.isRooted(unit)) throw new RuleViolationError(`${def.name} is rooted and cannot move`);
    if (!this.canMove(unit)) throw new RuleViolationError(`${def.name} was just deployed and cannot move yet`);
    if (!inBounds(to, this.state.size)) throw new RuleViolationError('Outside the board');
    const cost = this.reachableFor(player, unit).get(key(to));
    if (cost === undefined) throw new RuleViolationError(`${def.name} cannot reach that square (${unit.movesLeft} squares left)`);
    unit.pos = to;
    unit.movesLeft -= cost;
    this.log(player.id, 'move', 'move', { card: cardRef(def.code), squares: cost });
    this.dropImpossibleAttacks();
  }

  private declareAttack(player: PlayerState, iid: string, target: Square) {
    if (this.state.phase !== 'main1') throw new RuleViolationError('Attacks are declared in main phase 1');
    const unit = this.ownUnit(player, iid);
    const def = this.card(unit.code);
    if (def.type === 'artifact') throw new RuleViolationError('Artifacts cannot attack');
    if (this.isDisarmed(unit)) throw new RuleViolationError(`${def.name} is disarmed and cannot attack`);
    if (unit.attacked) throw new RuleViolationError(`${def.name} already attacked this turn`);
    if (!this.canAttack(unit)) throw new RuleViolationError(`${def.name} was just deployed and cannot attack yet`);
    if (!inAttackRange(unit.pos!, target, this.reachOf(unit))) throw new RuleViolationError('Target is out of range');
    const enemy = this.opponentOf(player);
    const victim = this.units(enemy).find((u) => sameSq(u.pos!, target));
    if (!victim && !sameSq(enemy.nexus, target)) throw new RuleViolationError('There is no enemy there');
    this.state.attacks = this.state.attacks.filter((a) => a.iid !== iid); // declaring again changes the target
    this.state.attacks.push({ iid, target, victim: victim?.iid ?? 'nexus' });
    this.log(player.id, 'attack', victim ? 'declare' : 'declareNexus', { card: cardRef(def.code), target: victim ? cardRef(victim.code) : enemy.username });
  }

  private cancelAttack(player: PlayerState, iid: string) {
    if (this.state.phase !== 'main1' || !this.state.attacks.some((a) => a.iid === iid)) throw new RuleViolationError('That unit has no declared attack');
    this.ownUnit(player, iid);
    this.state.attacks = this.state.attacks.filter((a) => a.iid !== iid);
  }

  /** In main 1 the table can still change: declarations that are no longer possible disappear. */
  private dropImpossibleAttacks() {
    this.state.attacks = this.state.attacks.filter((a) => {
      const unit = this.units(this.active).find((u) => u.iid === a.iid);
      const alive = a.victim === 'nexus' || this.units(this.defending).some((u) => u.iid === a.victim);
      return !!unit && alive && !unit.attacked && inAttackRange(unit.pos!, a.target, this.reachOf(unit));
    });
  }

  // ---------------------------------------------------------------- spells and abilities

  private castSpell(player: PlayerState, inHand: CardInstance, def: CardDefinition, spell: SpellStats, at: Square) {
    const enemy = this.opponentOf(player);
    if (!this.spellTargets(player, spell).some((s) => sameSq(s, at))) {
      const shielded = this.units(enemy).some((u) => u.shielded && sameSq(u.pos!, at));
      throw new RuleViolationError(shielded ? 'That unit is shielded' : `${def.name} cannot target that square`);
    }
    this.pay(player, def.manaCost, def);
    this.removeFromHand(player, inHand.iid);
    player.graveyard.push(inHand);
    const foe = this.units(enemy).find((u) => sameSq(u.pos!, at));
    const ally = this.units(player).find((u) => sameSq(u.pos!, at));
    const dice = spell.dice ?? { base: 0, count: 0, sides: 4 };
    const card = cardRef(def.code);
    const rollIt = (iid: string) => {
      const roll = this.roll(dice, []);
      this.setRoll({ playerId: player.id, iid, kind: 'spell', formula: formatDice(dice), ...roll, target: at, spell: def.code });
      return roll;
    };

    switch (spell.effect) {
      case 'damage': {
        const roll = rollIt(foe?.iid ?? inHand.iid);
        if (!foe) return this.hitNexus(player, enemy, card, roll, 'spell');
        const dealt = this.damageUnit(enemy, foe, roll.total, () =>
          this.log(player.id, 'spell', 'hit', { card, target: cardRef(foe.code), dice: shownDice(dice, roll), damage: this.damageAfterGuard(foe, roll.total) }),
        );
        if (dealt) this.dropImpossibleAttacks();
        return;
      }
      case 'destroy':
        this.log(player.id, 'spell', 'destroy', { card, target: cardRef(foe!.code) });
        this.kill(enemy, foe!);
        this.dropImpossibleAttacks();
        return;
      case 'root':
      case 'stun':
      case 'disarm': {
        if (spell.effect !== 'disarm') foe!.rootedUntil = this.endOfTheirTurn(enemy);
        if (spell.effect !== 'root') foe!.disarmedUntil = this.endOfTheirTurn(enemy);
        this.log(player.id, 'deny', spell.effect, { card, target: cardRef(foe!.code) });
        if (spell.dice) {
          const roll = rollIt(foe!.iid);
          this.damageUnit(enemy, foe!, roll.total, () =>
            this.log(player.id, 'spell', 'hit', { card, target: cardRef(foe!.code), dice: shownDice(dice, roll), damage: this.damageAfterGuard(foe!, roll.total) }),
          );
          this.dropImpossibleAttacks();
        }
        return;
      }
      case 'draw':
        this.log(player.id, 'spell', 'cast', { player: player.username, card });
        this.drawCards(player, spell.amount ?? 1);
        return;
      case 'heal': {
        const roll = rollIt(ally!.iid);
        this.log(player.id, 'spell', 'heal', { card, target: cardRef(ally!.code), dice: shownDice(dice, roll), hp: this.heal(ally!, roll.total) });
        return;
      }
      case 'empower':
        ally!.bonusDice.push({ count: dice.count, sides: dice.sides });
        this.log(player.id, 'spell', 'empower', { card, target: cardRef(ally!.code), dice: formatDice(dice) });
        return;
      case 'haste': {
        const roll = rollIt(ally!.iid);
        ally!.movesLeft += roll.total;
        this.log(player.id, 'spell', 'haste', { card, target: cardRef(ally!.code), squares: roll.total });
        return;
      }
      case 'shield':
        ally!.shielded = true;
        this.log(player.id, 'spell', 'shield', { card, target: cardRef(ally!.code) });
        return;
    }
  }

  private useAbility(player: PlayerState, iid: string, at: Square | null) {
    const unit = this.ownUnit(player, iid);
    const def = this.card(unit.code);
    const ability = def.unit!.ability;
    if (!ability) throw new RuleViolationError(`${def.name} has no ability`);
    if (unit.abilityUsed) throw new RuleViolationError('Ability already used this turn');
    if (ability.kind === 'heal' && unit.hp >= this.live(unit).maxHp) throw new RuleViolationError(`${def.name} is already at full HP`);
    if (!this.abilityReady(player, unit)) throw new RuleViolationError('That ability has no effect right now');
    const targeted = TARGETED_ABILITIES.includes(ability.kind);
    if (targeted && !(at && this.abilityTargets(player, unit).some((s) => sameSq(s, at)))) throw new RuleViolationError('Choose a target for the ability');
    this.pay(player, ability.cost, def);
    unit.abilityUsed = true;
    this.resolveAbility(player, unit, def, ability, at);
  }

  private resolveAbility(player: PlayerState, unit: CardInstance, def: CardDefinition, ability: UnitAbility, at: Square | null) {
    const card = cardRef(def.code);
    const formula = formatDice(ability.dice);
    const target = at && this.state.players.flatMap((p) => this.units(p)).find((u) => sameSq(u.pos!, at));
    const rollIt = (kind: DiceRoll['kind'], square?: Square) => {
      const roll = this.roll(ability.dice, []);
      this.setRoll({ playerId: player.id, iid: unit.iid, kind, formula, ...roll, ...(square ? { target: square } : {}) });
      return roll;
    };
    switch (ability.kind) {
      case 'empower_attack':
        unit.bonusDice.push({ count: ability.dice.count, sides: ability.dice.sides });
        this.log(player.id, 'ability', 'abilityEmpower', { card, dice: formula });
        return;
      case 'heal': {
        const roll = rollIt('heal');
        this.log(player.id, 'ability', 'abilityHeal', { card, dice: shownDice(ability.dice, roll), hp: this.heal(unit, roll.total) });
        return;
      }
      case 'mend': {
        const roll = rollIt('mend', at!);
        this.log(player.id, 'ability', 'heal', { card, target: cardRef(target!.code), dice: shownDice(ability.dice, roll), hp: this.heal(target!, roll.total) });
        return;
      }
      case 'empower_move': {
        const roll = rollIt('empower_move');
        unit.movesLeft += roll.total;
        this.log(player.id, 'ability', 'abilityMove', { card, dice: shownDice(ability.dice, roll), squares: roll.total });
        return;
      }
      case 'draw':
        this.log(player.id, 'ability', 'ability', { card });
        this.drawCards(player, ability.dice.base || 1);
        return;
      case 'shield':
        unit.shielded = true;
        this.log(player.id, 'ability', 'shield', { card, target: card });
        return;
      case 'root':
        target!.rootedUntil = this.endOfTheirTurn(this.opponentOf(player));
        this.log(player.id, 'deny', 'root', { card, target: cardRef(target!.code) });
        return;
      case 'disarm':
        target!.disarmedUntil = this.endOfTheirTurn(this.opponentOf(player));
        this.log(player.id, 'deny', 'disarm', { card, target: cardRef(target!.code) });
        return;
    }
  }

  /** Denial lasts until the end of the affected player's turn: the current one if it is theirs, otherwise the next. */
  private endOfTheirTurn(owner: PlayerState): number {
    return this.active.id === owner.id ? this.state.turn : this.state.turn + 1;
  }

  // ---------------------------------------------------------------- combat (spec 010)

  private startCombat(player: PlayerState) {
    if (this.state.phase !== 'main1') throw new RuleViolationError('Attacks are declared in main phase 1');
    if (!this.state.attacks.length) throw new RuleViolationError('Declare an attack first');
    this.state.phase = 'combat';
    this.state.turnLeftMs = Math.max(MIN_AFTER_COMBAT_MS, (this.state.deadline ?? this.now()) - this.now());
    this.log(player.id, 'phase', 'combat', { player: player.username });
    this.givePriority(this.defending, 0);
  }

  private givePriority(player: PlayerState, passes: number) {
    this.state.priority = { playerId: player.id, passes };
    this.state.deadline = this.now() + RESPONSE_MS;
  }

  /** In combat every spell or ability hands the priority to the rival. */
  private passPriorityAfterPlay() {
    if (this.state.status !== 'playing' || this.state.phase !== 'combat' || !this.state.priority) return;
    if (!this.state.attacks.length) return this.closeWindow(); // the responses stopped every attack
    this.givePriority(this.opponentOf(this.player(this.state.priority.playerId)), 0);
  }

  private pass(player: PlayerState) {
    if (this.state.phase !== 'combat' || !this.state.priority) throw new RuleViolationError('There is nothing to respond to');
    const passes = this.state.priority.passes + 1;
    this.log(player.id, 'phase', 'pass', { player: player.username });
    if (passes < 2) return this.givePriority(this.opponentOf(player), passes);
    this.closeWindow();
  }

  /** No more responses: `resolveNext` takes over. */
  private closeWindow() {
    this.state.priority = null;
    this.state.deadline = null;
    this.state.resolving = true;
  }

  /**
   * Resolves the next declared attack. Call it while `state.resolving`: every step is a separate update,
   * so clients can play one attack at a time. The last call opens main 2.
   */
  resolveNext(): void {
    if (!this.state.resolving || this.state.status !== 'playing') return;
    const attack = this.state.attacks.shift();
    if (attack) {
      this.strike(attack);
      this.state.turnLeftMs = (this.state.turnLeftMs ?? MIN_AFTER_COMBAT_MS) + STRIKE_MS;
    }
    if (this.state.status === 'playing' && !this.state.attacks.length) {
      this.state.resolving = false;
      this.state.phase = 'main2';
      this.state.deadline = this.now() + (this.state.turnLeftMs ?? MIN_AFTER_COMBAT_MS);
      delete this.state.turnLeftMs;
    }
    this.state.version++;
  }

  private strike(attack: DeclaredAttack) {
    const player = this.active;
    const enemy = this.defending;
    const unit = this.units(player).find((u) => u.iid === attack.iid);
    if (!unit) return; // it died during the responses
    const def = this.card(unit.code);
    const card = cardRef(def.code);
    unit.attacked = true;
    const extra = this.live(unit).perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice; // terrain perk: +1d4 (spec 008)
    unit.bonusDice = [];
    if (this.isDisarmed(unit)) return this.log(player.id, 'deny', 'denied', { card });
    const victim = attack.victim === 'nexus' ? null : this.units(enemy).find((u) => u.iid === attack.victim);
    const inReach = inAttackRange(unit.pos!, attack.target, this.reachOf(unit));
    if (victim === undefined || !inReach) return this.log(player.id, 'attack', 'fizzle', { card });

    const bonus = this.live(unit).attack;
    const attackDice = def.unit!.attack;
    const roll = this.roll(attackDice, extra, bonus);
    const formula = formatDice(attackDice) + extra.map((d) => `+${d.count}d${d.sides}`).join('') + (bonus ? `${bonus > 0 ? '+' : '−'}${Math.abs(bonus)}` : '');
    this.setRoll({ playerId: player.id, iid: unit.iid, kind: 'attack', formula, ...roll, target: attack.target });
    if (!victim) {
      this.hitNexus(player, enemy, card, { ...roll, formula }, 'damage');
      if (this.state.status === 'playing') this.trigger(player, def, 'nexus_hit');
      return;
    }
    const dice = roll.rolls.length ? `${formula} [${roll.rolls.join(', ')}]` : formula;
    this.damageUnit(enemy, victim, roll.total, () =>
      this.log(player.id, 'attack', victim.shielded ? 'hitShielded' : 'hit', { card, target: cardRef(victim.code), dice, damage: this.damageAfterGuard(victim, roll.total) }),
    );
    if (victim.hp <= 0) this.trigger(player, def, 'kill');
  }

  private hitNexus(player: PlayerState, enemy: PlayerState, card: string, roll: { rolls: number[]; total: number; formula?: string }, type: LogType) {
    enemy.life = Math.max(0, enemy.life - roll.total);
    this.log(player.id, type, 'hitNexus', { card, player: enemy.username, damage: roll.total, hp: enemy.life });
    if (enemy.life <= 0) this.finish(player.id, 'nexus', enemy);
  }

  private damageAfterGuard(victim: CardInstance, amount: number): number {
    return victim.shielded ? 0 : Math.max(0, amount - this.live(victim).guard);
  }

  /** Applies damage to a unit (shield and guard included). `before` logs the hit ahead of a possible death. */
  private damageUnit(owner: PlayerState, victim: CardInstance, amount: number, before: () => void): number {
    const dealt = this.damageAfterGuard(victim, amount);
    before();
    victim.hp = Math.max(0, victim.hp - dealt);
    if (victim.hp <= 0) this.kill(owner, victim);
    return dealt;
  }

  private heal(unit: CardInstance, amount: number): number {
    const before = unit.hp;
    unit.hp = Math.max(before, Math.min(this.live(unit).maxHp, before + amount));
    return unit.hp - before;
  }

  /** To the graveyard, with its weapon (spec 010). */
  private kill(owner: PlayerState, victim: CardInstance) {
    owner.battlefield = owner.battlefield.filter((c) => c.iid !== victim.iid);
    owner.graveyard.push(blankCard(victim.code, victim.iid));
    if (victim.weapon) owner.graveyard.push(blankCard(victim.weapon.code, victim.weapon.iid));
    victim.hp = 0;
    this.log(owner.id, 'death', 'death', { card: cardRef(victim.code) });
    // Losing a lord, an aura or a shield bearer may lower the maximum of the others
    for (const p of this.state.players) for (const u of this.units(p)) u.hp = Math.min(u.hp, this.live(u).maxHp);
    this.trigger(owner, this.card(victim.code), 'death');
  }

  // ---------------------------------------------------------------- turn flow

  private endTurn() {
    for (const p of this.state.players) p.manaPool = emptyPool();
    this.state.attacks = [];
    this.state.priority = null;
    this.state.phase = 'main1';
    this.state.activeIndex = (1 - this.state.activeIndex) as 0 | 1;
    this.state.turn++;
    this.state.turnStartedAt = this.now();
    this.state.deadline = this.now() + TURN_MS;
    delete this.state.turnLeftMs;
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
      c.movesLeft = this.isCreature(c) ? this.live(c).speed : 0;
    }
    this.log(next.id, 'turn', 'turn', { turn: this.state.turn, player: next.username });
    this.healAuras(next);
    this.drawForTurn(next, true);
  }

  /** Artifacts that heal the creatures around them at the start of their owner's turn (spec 010). */
  private healAuras(player: PlayerState) {
    for (const source of this.units(player)) {
      const aura = this.card(source.code).aura;
      if (aura?.kind !== 'heal') continue;
      for (const unit of this.creatures(player)) {
        if (manhattan(unit.pos!, source.pos!) > aura.radius) continue;
        const hp = this.heal(unit, aura.amount);
        if (hp) this.log(player.id, 'artifact', 'auraHeal', { card: cardRef(source.code), target: cardRef(unit.code), hp });
      }
    }
  }

  private trigger(player: PlayerState, def: CardDefinition, on: DrawTrigger['on']) {
    const draw = def.unit?.draw;
    if (draw?.on === on) this.drawCards(player, draw.amount, def);
  }

  /** The draw of each turn: an empty library loses the game. */
  private drawForTurn(player: PlayerState, logIt: boolean) {
    const card = player.library.shift();
    if (!card) return this.finish(this.opponentOf(player).id, 'library', player);
    player.hand.push(card);
    if (logIt) this.log(player.id, 'draw', 'draw', { player: player.username, count: 1 });
  }

  /** Draws from card effects never lose the game: they stop at the last card. */
  private drawCards(player: PlayerState, count: number, source?: CardDefinition) {
    const cards = player.library.splice(0, count);
    if (!cards.length) return;
    player.hand.push(...cards);
    this.log(player.id, 'draw', source ? 'drawFrom' : 'draw', { player: player.username, count: cards.length, ...(source ? { card: cardRef(source.code) } : {}) });
  }

  private finish(winnerId: string, reason: 'nexus' | 'concede' | 'library', loser: PlayerState) {
    this.state.status = 'finished';
    this.state.finishedAt = this.now();
    this.state.winnerId = winnerId;
    this.state.endReason = reason;
    this.state.resolving = false;
    this.state.priority = null;
    this.state.deadline = null;
    this.state.attacks = [];
    this.log(null, 'end', `end_${reason}`, { loser: loser.username, winner: this.player(winnerId).username });
    this.state.version++;
  }

  // ---------------------------------------------------------------- helpers

  private roll(dice: DiceFormula, extra: { count: number; sides: number }[], bonus = 0) {
    const all = [{ count: dice.count, sides: dice.sides }, ...extra];
    const rolls = all.flatMap((d) => Array.from({ length: d.count }, () => 1 + Math.floor(this.rng() * d.sides)));
    const base = dice.base + bonus;
    return { rolls, base, total: Math.max(0, base + rolls.reduce((a, b) => a + b, 0)) };
  }

  private setRoll(roll: Omit<DiceRoll, 'seq'>) {
    this.state.lastRoll = { seq: (this.state.lastRoll?.seq ?? 0) + 1, ...roll };
  }

  private untappedLands(player: PlayerState) {
    return player.battlefield
      .filter((c) => !c.tapped && this.card(c.code).type === 'land')
      .map((c) => ({ iid: c.iid, color: this.card(c.code).produces! }));
  }

  private pay(player: PlayerState, notation: string, what: CardDefinition) {
    const cost = parseManaCost(notation);
    const plan = planPayment(cost, player.manaPool, this.untappedLands(player));
    if (!plan) throw new RuleViolationError(`Not enough mana for ${what.name} (${formatCost(cost)})`);
    for (const landId of plan.tap) player.battlefield.find((c) => c.iid === landId)!.tapped = true;
    player.manaPool = plan.pool;
  }

  private ownUnit(player: PlayerState, iid: string): CardInstance {
    const unit = player.battlefield.find((c) => c.iid === iid && c.pos);
    if (!unit) throw new RuleViolationError('That is not your unit');
    return unit;
  }

  private fromHand(player: PlayerState, iid: string): CardInstance {
    const card = player.hand.find((c) => c.iid === iid);
    if (!card) throw new RuleViolationError('Card is not in your hand');
    return card;
  }

  private removeFromHand(player: PlayerState, iid: string) {
    player.hand = player.hand.filter((c) => c.iid !== iid);
  }

  private log(playerId: string | null, type: LogType, key: string, params: LogParams = {}) {
    const seq = (this.state.log.at(-1)?.seq ?? 0) + 1;
    this.state.log.push({ seq, at: this.now(), playerId, type, key, params });
    if (this.state.log.length > MAX_LOG) this.state.log.splice(0, this.state.log.length - MAX_LOG);
  }
}

/** "1+1d6 [4]" */
const shownDice = (dice: DiceFormula, roll: { rolls: number[] }) => (roll.rolls.length ? `${formatDice(dice)} [${roll.rolls.join(', ')}]` : formatDice(dice));

/** A card that is not on the table: no position, no damage, no status. */
function blankCard(code: string, iid: string = randomUUID().slice(0, 8)): CardInstance {
  return { iid, code, tapped: false, summoningSick: false, pos: null, hp: 0, movesLeft: 0, attacked: false, abilityUsed: false, bonusDice: [] };
}

function createPlayer(setup: PlayerSetup, homeRow: number, size: number): PlayerState {
  return {
    id: setup.id,
    username: setup.username,
    deckName: setup.deckName,
    life: NEXUS_HP,
    nexus: { x: Math.floor(size / 2), y: homeRow },
    homeRow,
    library: shuffle(setup.cardCodes).map((code) => blankCard(code)),
    hand: [],
    battlefield: [],
    graveyard: [],
    manaPool: emptyPool(),
    landPlayed: false,
  };
}

/** Brings a game saved before spec 010 up to date: 9×9 board, one main phase, no clocks. */
export function upgradeState(state: GameState): GameState {
  state.size ??= state.terrain?.length ?? 9;
  if (!['main1', 'combat', 'main2'].includes(state.phase)) state.phase = 'main1';
  state.attacks ??= [];
  state.priority ??= null;
  state.resolving ??= false;
  state.deadline ??= null;
  for (const entry of state.log) {
    entry.key ??= '';
    entry.params ??= {};
  }
  return state;
}
