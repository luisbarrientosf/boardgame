import { parseManaCost } from '../../catalog/domain/card';
import { chebyshev, inAttackRange, isDeploySquare, sameSq, SIZE } from './board-geometry';
import { CardLookup, GameEngine } from './game-engine';
import { CardInstance, DEPLOY_DEPTH, GameAction, PlayerState, Square } from './game-state';

export const BOT_ID_PREFIX = 'bot:';
export const isBotId = (id: string) => id.startsWith(BOT_ID_PREFIX);

/**
 * Bot strategy v2 for the tactics board (spec 007). Pure: reads the engine state, returns the next intent.
 * Every returned action consumes something (land drop, mana, movement, attack), so the loop always ends in end_turn.
 * Returns null when it is not the bot's turn.
 */
export function decideBotAction(engine: GameEngine, botId: string, card: CardLookup): GameAction | null {
  const state = engine.state;
  if (state.status !== 'playing' || engine.awaitingPlayerId !== botId) return null;
  const me = engine.player(botId);
  const enemy = engine.opponentOf(me);
  const def = (c: CardInstance) => card(c.code);

  // 1) Land drop
  if (!me.landPlayed) {
    const land = pickLand(me, card);
    if (land) return { type: 'play_land', iid: land.iid };
  }

  // 2) Deploy the most expensive affordable creature on the most forward free square
  const castable = me.hand
    .filter((c) => def(c).type === 'creature' && engine.canPay(me, def(c).manaCost))
    .sort((a, b) => def(b).manaValue - def(a).manaValue || def(b).power - def(a).power);
  const spot = deploySquare(engine, me);
  if (castable.length && spot) return { type: 'cast', iid: castable[0].iid, ...spot };

  // 3) Units, closest to the enemy Nexus first
  const units = engine
    .units(me)
    .filter((u) => !u.summoningSick)
    .sort((a, b) => chebyshev(a.pos!, enemy.nexus) - chebyshev(b.pos!, enemy.nexus));

  for (const unit of units) {
    const stats = engine.unitStats(unit);
    const ability = stats.ability;
    const abilityReady = ability && !unit.abilityUsed && engine.canPay(me, ability.cost);

    if (abilityReady && ability.kind === 'heal' && stats.hp - unit.hp >= 3) return { type: 'ability', iid: unit.iid };

    const targets = engine.targetsFor(me, unit);
    if (targets.length) {
      if (abilityReady && ability.kind === 'empower_attack') return { type: 'ability', iid: unit.iid };
      return { type: 'attack', iid: unit.iid, ...pickTarget(engine, enemy, targets) };
    }

    const move = pickMove(engine, me, enemy, unit);
    if (move) return { type: 'move', iid: unit.iid, ...move };
    if (abilityReady && ability.kind === 'empower_move' && !unit.attacked && chebyshev(unit.pos!, enemy.nexus) > stats.range) {
      return { type: 'ability', iid: unit.iid };
    }
  }

  return { type: 'end_turn' };
}

/** Nexus first, then the enemy unit with the lowest HP. */
function pickTarget(engine: GameEngine, enemy: PlayerState, targets: Square[]): Square {
  const nexus = targets.find((t) => sameSq(t, enemy.nexus));
  if (nexus) return nexus;
  const hpAt = (s: Square) => engine.units(enemy).find((u) => sameSq(u.pos!, s))?.hp ?? 99;
  return [...targets].sort((a, b) => hpAt(a) - hpAt(b))[0];
}

/** Score of standing on a square: 0 when the enemy Nexus is in range, otherwise the distance to it. */
function nexusScore(s: Square, enemyNexus: Square, range: number): number {
  return inAttackRange(s, enemyNexus, range) ? 0 : chebyshev(s, enemyNexus);
}

function pickMove(engine: GameEngine, me: PlayerState, enemy: PlayerState, unit: CardInstance): Square | null {
  if (unit.movesLeft <= 0) return null;
  const range = engine.unitStats(unit).range;
  const options = [...engine.reachableFor(me, unit).entries()].map(([k, cost]) => {
    const [x, y] = k.split(',').map(Number);
    return { sq: { x, y }, cost };
  });
  if (!options.length) return null;

  // Move into attack range of the Nexus, or of an enemy unit, when we have not attacked yet.
  if (!unit.attacked) {
    const enemySquares = engine.units(enemy).map((u) => u.pos!);
    const nexusSpot = options.filter((o) => inAttackRange(o.sq, enemy.nexus, range)).sort((a, b) => a.cost - b.cost)[0];
    if (nexusSpot) return nexusSpot.sq;
    const unitSpot = options
      .filter((o) => enemySquares.some((e) => inAttackRange(o.sq, e, range)))
      .sort((a, b) => a.cost - b.cost)[0];
    if (unitSpot) return unitSpot.sq;
  }

  // Otherwise advance toward the enemy Nexus (strict progress only, so the bot never oscillates).
  const current = nexusScore(unit.pos!, enemy.nexus, range);
  const best = options
    .map((o) => ({ ...o, score: nexusScore(o.sq, enemy.nexus, range) }))
    .sort((a, b) => a.score - b.score || a.cost - b.cost)[0];
  return best.score < current ? best.sq : null;
}

/** Most forward free deploy square, center columns first. */
function deploySquare(engine: GameEngine, me: PlayerState): Square | null {
  const forward = me.homeRow === 0 ? 1 : -1;
  const center = Math.floor(SIZE / 2);
  const squares: Square[] = [];
  for (let depth = DEPLOY_DEPTH - 1; depth >= 0; depth--) {
    const y = me.homeRow + forward * depth;
    const xs = Array.from({ length: SIZE }, (_, x) => x).sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
    for (const x of xs) squares.push({ x, y });
  }
  return squares.find((s) => isDeploySquare(me.homeRow, s, DEPLOY_DEPTH) && !engine.occupied(s)) ?? null;
}

/** Prefer the land color most demanded by creatures in hand that are not castable yet. */
function pickLand(me: PlayerState, lookup: CardLookup): CardInstance | undefined {
  const lands = me.hand.filter((c) => lookup(c.code).type === 'land');
  if (lands.length <= 1) return lands[0];
  const demand = new Map<string, number>();
  for (const c of me.hand) {
    const cost = parseManaCost(lookup(c.code).manaCost);
    for (const [color, n] of Object.entries(cost.colored)) demand.set(color, (demand.get(color) ?? 0) + (n ?? 0));
  }
  for (const c of me.battlefield) {
    const produced = lookup(c.code).produces;
    if (produced) demand.set(produced, (demand.get(produced) ?? 0) - 1);
  }
  return [...lands].sort((a, b) => (demand.get(lookup(b.code).produces!) ?? 0) - (demand.get(lookup(a.code).produces!) ?? 0))[0];
}
