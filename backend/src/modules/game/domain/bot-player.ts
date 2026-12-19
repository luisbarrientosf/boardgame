import { CardDefinition, parseManaCost, SpellStats } from '../../catalog/domain/card';
import { AttackReach, inAttackRange, isDeploySquare, manhattan, sameSq, SIZE } from './board-geometry';
import { CardLookup, GameEngine } from './game-engine';
import { CardInstance, DEPLOY_DEPTH, GameAction, PlayerState, Square } from './game-state';

export const BOT_ID_PREFIX = 'bot:';
export const isBotId = (id: string) => id.startsWith(BOT_ID_PREFIX);

/**
 * Bot strategy v3 for the tactics board (specs 007, 008: terrain + spells). Pure: reads the engine state, returns the next intent.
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

  // 2b) Removal, heals and shields
  const spellPlay = pickSpell(engine, me, enemy, card);
  if (spellPlay) return spellPlay;

  // 3) Units, closest to the enemy Nexus first
  const units = engine
    .units(me)
    .filter((u) => !u.summoningSick)
    .sort((a, b) => manhattan(a.pos!, enemy.nexus) - manhattan(b.pos!, enemy.nexus));

  for (const unit of units) {
    const stats = engine.unitStats(unit);
    const ability = stats.ability;
    const abilityReady = ability && !unit.abilityUsed && engine.canPay(me, ability.cost);

    if (abilityReady && ability.kind === 'heal' && stats.hp - unit.hp >= 3) return { type: 'ability', iid: unit.iid };

    const targets = engine.targetsFor(me, unit);
    if (targets.length) {
      if (abilityReady && ability.kind === 'empower_attack') return { type: 'ability', iid: unit.iid };
      const empower = spellFor(engine, me, card, 'empower', unit);
      if (empower) return empower;
      return { type: 'attack', iid: unit.iid, ...pickTarget(engine, enemy, targets) };
    }

    const move = pickMove(engine, me, enemy, unit);
    if (move) return { type: 'move', iid: unit.iid, ...move };
    if (!unit.attacked && manhattan(unit.pos!, enemy.nexus) > engine.reachOf(unit).range) {
      if (abilityReady && ability.kind === 'empower_move') return { type: 'ability', iid: unit.iid };
      if (unit.movesLeft <= 0 && manhattan(unit.pos!, enemy.nexus) <= engine.reachOf(unit).range + 3) {
        const haste = spellFor(engine, me, card, 'haste', unit);
        if (haste) return haste;
      }
    }
  }

  return { type: 'end_turn' };
}

/** A castable spell of this effect from hand that can target `unit`. */
function spellFor(engine: GameEngine, me: PlayerState, card: CardLookup, effect: SpellStats['effect'], unit: CardInstance): GameAction | null {
  const c = me.hand.find((h) => card(h.code).spell?.effect === effect && engine.canPay(me, card(h.code).manaCost));
  if (!c || !engine.spellTargets(me, card(c.code).spell!).some((s) => sameSq(s, unit.pos!))) return null;
  return { type: 'cast', iid: c.iid, ...unit.pos! };
}

const avg = (d?: { base: number; count: number; sides: number }) => (d ? d.base + (d.count * (d.sides + 1)) / 2 : 0);

/** Destroy / damage / heal / shield, when clearly useful. */
function pickSpell(engine: GameEngine, me: PlayerState, enemy: PlayerState, card: CardLookup): GameAction | null {
  const spells = me.hand
    .map((c) => ({ c, def: card(c.code) as CardDefinition }))
    .filter(({ def }) => def.spell && engine.canPay(me, def.manaCost));
  const unitAt = (p: PlayerState, s: Square) => engine.units(p).find((u) => sameSq(u.pos!, s));
  const value = (u?: CardInstance) => (u ? card(u.code).manaValue * 10 + u.hp : 0);
  const threatened = (u: CardInstance) => engine.units(enemy).some((e) => manhattan(e.pos!, u.pos!) <= 4);

  for (const { c, def } of spells) {
    const spell = def.spell!;
    const targets = engine.spellTargets(me, spell);
    if (!targets.length) continue;
    const cast = (s: Square): GameAction => ({ type: 'cast', iid: c.iid, ...s });
    switch (spell.effect) {
      case 'destroy':
        return cast([...targets].sort((a, b) => value(unitAt(enemy, b)) - value(unitAt(enemy, a)))[0]);
      case 'damage': {
        const dmg = avg(spell.dice);
        const kills = targets.filter((s) => (unitAt(enemy, s)?.hp ?? 99) <= dmg).sort((a, b) => value(unitAt(enemy, b)) - value(unitAt(enemy, a)));
        if (kills.length) return cast(kills[0]);
        const nexus = targets.find((s) => sameSq(s, enemy.nexus));
        if (nexus && (enemy.life <= dmg * 2 || !engine.units(enemy).length)) return cast(nexus);
        // A unit close to our Nexus
        const danger = targets.filter((s) => !sameSq(s, enemy.nexus) && manhattan(s, me.nexus) <= 4);
        if (danger.length) return cast(danger[0]);
        break;
      }
      case 'heal': {
        const hurt = targets
          .map((s) => unitAt(me, s)!)
          .filter((u) => engine.unitStats(u).hp - u.hp >= 3)
          .sort((a, b) => engine.unitStats(b).hp - b.hp - (engine.unitStats(a).hp - a.hp));
        if (hurt.length) return cast(hurt[0].pos!);
        break;
      }
      case 'shield': {
        const best = targets
          .map((s) => unitAt(me, s)!)
          .filter((u) => threatened(u) && card(u.code).manaValue >= 3)
          .sort((a, b) => value(b) - value(a));
        if (best.length) return cast(best[0].pos!);
        break;
      }
      default:
        break;
    }
  }
  return null;
}

/** Nexus first, then the enemy unit with the lowest HP. */
function pickTarget(engine: GameEngine, enemy: PlayerState, targets: Square[]): Square {
  const nexus = targets.find((t) => sameSq(t, enemy.nexus));
  if (nexus) return nexus;
  const hpAt = (s: Square) => engine.units(enemy).find((u) => sameSq(u.pos!, s))?.hp ?? 99;
  return [...targets].sort((a, b) => hpAt(a) - hpAt(b))[0];
}

/** Score of standing on a square: 0 when the enemy Nexus is in range, otherwise the distance to it. */
function nexusScore(s: Square, enemyNexus: Square, reach: AttackReach): number {
  if (inAttackRange(s, enemyNexus, reach)) return 0;
  const d = manhattan(s, enemyNexus);
  // Too close for units that cannot hit adjacent squares
  return d < (reach.min ?? 1) ? d + 4 : d;
}

function pickMove(engine: GameEngine, me: PlayerState, enemy: PlayerState, unit: CardInstance): Square | null {
  if (unit.movesLeft <= 0) return null;
  const range = engine.reachOf(unit);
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
