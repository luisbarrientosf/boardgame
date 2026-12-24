import { CardDefinition, parseManaCost, SpellStats } from '../../catalog/domain/card';
import { AttackReach, inAttackRange, isDeploySquare, manhattan, sameSq } from './board-geometry';
import { CardLookup, GameEngine } from './game-engine';
import { CardInstance, DEPLOY_DEPTH, GameAction, PlayerState, Square } from './game-state';

export const BOT_ID_PREFIX = 'bot:';
export const isBotId = (id: string) => id.startsWith(BOT_ID_PREFIX);

/**
 * Bot strategy v4 (specs 007, 008, 010). Pure: reads the engine state, returns the next intent.
 * Main 1: land, cards, movement, then every attack is declared and combat starts. Combat: respond or pass.
 * Main 2: leftover movement and cards. Every action consumes something (land drop, mana, movement, a declaration),
 * so the loop always ends in combat, pass or end_turn. Returns null when the game is not waiting for the bot.
 */
export function decideBotAction(engine: GameEngine, botId: string, card: CardLookup): GameAction | null {
  const state = engine.state;
  if (state.status !== 'playing' || engine.awaitingPlayerId !== botId) return null;
  const me = engine.player(botId);
  const enemy = engine.opponentOf(me);
  if (state.phase === 'combat') return respond(engine, me, enemy, card) ?? { type: 'pass' };

  // 1) Land drop
  if (!me.landPlayed) {
    const land = pickLand(me, card);
    if (land) return { type: 'play_land', iid: land.iid };
  }

  // 2) Cards from hand
  const permanent = pickPermanent(engine, me, enemy, card);
  if (permanent) return permanent;
  const spellPlay = pickSpell(engine, me, enemy, card);
  if (spellPlay) return spellPlay;
  const support = pickSupport(engine, me);
  if (support) return support;

  // 3) Units, closest to the enemy Nexus first
  const units = engine.creatures(me).sort((a, b) => manhattan(a.pos!, enemy.nexus) - manhattan(b.pos!, enemy.nexus));

  for (const unit of units) {
    if (engine.isDeclared(unit)) continue; // it already has its target: stay there
    const stats = engine.unitStats(unit);
    const ability = stats.ability;
    const abilityReady = !!ability && engine.abilityReady(me, unit) && engine.canPay(me, ability.cost);

    if (abilityReady && ability.kind === 'heal' && engine.live(unit).maxHp - unit.hp >= 3) return { type: 'ability', iid: unit.iid };

    const targets = state.phase === 'main1' ? engine.targetsFor(me, unit) : [];
    if (targets.length) {
      if (abilityReady && ability.kind === 'empower_attack') return { type: 'ability', iid: unit.iid };
      const empower = spellFor(engine, me, card, 'empower', unit);
      if (empower) return empower;
      return { type: 'attack', iid: unit.iid, ...pickTarget(engine, enemy, targets) };
    }

    const move = pickMove(engine, me, enemy, unit);
    if (move) return { type: 'move', iid: unit.iid, ...move };
    const reach = engine.reachOf(unit).range;
    if (state.phase === 'main1' && engine.canAttack(unit) && manhattan(unit.pos!, enemy.nexus) > reach) {
      if (abilityReady && ability.kind === 'empower_move') return { type: 'ability', iid: unit.iid };
      if (unit.movesLeft <= 0 && manhattan(unit.pos!, enemy.nexus) <= reach + 3) {
        const haste = spellFor(engine, me, card, 'haste', unit);
        if (haste) return haste;
      }
    }
  }

  if (state.phase === 'main1' && state.attacks.length) return { type: 'combat' };
  return { type: 'end_turn' };
}

/** Creatures first (most expensive one on the most forward square), then weapons and artifacts. */
function pickPermanent(engine: GameEngine, me: PlayerState, enemy: PlayerState, card: CardLookup): GameAction | null {
  const def = (c: CardInstance) => card(c.code);
  const castable = me.hand
    .filter((c) => ['creature', 'weapon', 'artifact'].includes(def(c).type) && engine.canPay(me, def(c).manaCost))
    .sort((a, b) => Number(def(b).type === 'creature') - Number(def(a).type === 'creature') || def(b).manaValue - def(a).manaValue || def(b).power - def(a).power);
  const mine = engine.creatures(me);
  for (const c of castable) {
    const d = def(c);
    if (d.type === 'weapon') {
      const bearer = mine
        .filter((u) => !u.weapon && !engine.isDeclared(u))
        .sort((a, b) => manhattan(a.pos!, enemy.nexus) - manhattan(b.pos!, enemy.nexus) || b.hp - a.hp)[0];
      if (bearer) return { type: 'cast', iid: c.iid, ...bearer.pos! };
      continue;
    }
    if (d.type === 'creature') {
      const spot = deploySquare(engine, me);
      if (spot) return { type: 'cast', iid: c.iid, ...spot };
      continue;
    }
    // Artifacts: where the aura covers the most creatures of its side; never without company
    const radius = d.aura?.radius ?? 9;
    const crowd = d.aura?.kind === 'weaken' ? engine.creatures(enemy) : mine;
    const covered = (s: Square) => crowd.filter((u) => manhattan(u.pos!, s) <= radius).length;
    const best = engine.castTargets(me, d).sort((a, b) => covered(b) - covered(a) || manhattan(b, enemy.nexus) - manhattan(a, enemy.nexus))[0];
    if (best && (!d.aura || covered(best))) return { type: 'cast', iid: c.iid, ...best };
  }
  return null;
}

/** Table abilities that are not about attacking: draw, mend, root and disarm. */
function pickSupport(engine: GameEngine, me: PlayerState): GameAction | null {
  for (const unit of engine.units(me)) {
    const ability = engine.unitStats(unit).ability;
    if (!ability || !engine.abilityReady(me, unit) || !engine.canPay(me, ability.cost)) continue;
    if (ability.kind === 'draw' && me.library.length > 5) return { type: 'ability', iid: unit.iid };
    const targets = engine.abilityTargets(me, unit);
    const at = (s: Square) => engine.units(engine.opponentOf(me)).concat(engine.units(me)).find((u) => sameSq(u.pos!, s))!;
    if (ability.kind === 'mend') {
      const hurt = targets.filter((s) => engine.live(at(s)).maxHp - at(s).hp >= 3)[0];
      if (hurt) return { type: 'ability', iid: unit.iid, ...hurt };
    }
    if (ability.kind === 'root' || ability.kind === 'disarm') {
      const best = targets.filter((s) => !(ability.kind === 'root' ? engine.isRooted(at(s)) : engine.isDisarmed(at(s)))).sort((a, b) => at(b).hp - at(a).hp)[0];
      if (best) return { type: 'ability', iid: unit.iid, ...best };
    }
  }
  return null;
}

/** Average damage of a unit's next attack. */
function expectedDamage(engine: GameEngine, unit: CardInstance): number {
  const live = engine.live(unit);
  const dice = avg(engine.unitStats(unit).attack) + unit.bonusDice.reduce((n, d) => n + (d.count * (d.sides + 1)) / 2, 0);
  return Math.max(0, dice + live.attack + (live.perk === 'attack' ? 2.5 : 0));
}

/** Combat with priority. Defending: stop the most dangerous attack. Attacking: only save its own attackers. */
function respond(engine: GameEngine, me: PlayerState, enemy: PlayerState, card: CardLookup): GameAction | null {
  const defending = engine.active.id !== me.id;
  const find = (p: PlayerState, iid: string) => engine.units(p).find((u) => u.iid === iid);
  if (!defending) return null;

  const threats = engine.state.attacks
    .map((a) => ({ attack: a, unit: find(enemy, a.iid), victim: a.victim === 'nexus' ? null : find(me, a.victim) }))
    .filter((t): t is typeof t & { unit: CardInstance } => !!t.unit && !engine.isDisarmed(t.unit))
    .map((t) => {
      const damage = expectedDamage(engine, t.unit) - (t.victim ? engine.live(t.victim).guard : 0);
      const lethal = t.victim ? !t.victim.shielded && damage >= t.victim.hp : damage >= me.life;
      // The Nexus matters more the lower it is
      const danger = t.victim ? (lethal ? card(t.victim.code).manaValue * 2 : 0) : damage * (me.life <= 12 ? 3 : 1);
      return { ...t, danger };
    })
    .filter((t) => t.danger >= 4)
    .sort((a, b) => b.danger - a.danger);

  const spells = me.hand.map((c) => ({ c, def: card(c.code) })).filter(({ def }) => def.spell && engine.canPay(me, def.manaCost));
  for (const { unit, victim } of threats) {
    for (const u of engine.units(me)) {
      const ability = engine.unitStats(u).ability;
      if (ability?.kind !== 'disarm' || !engine.abilityReady(me, u) || !engine.canPay(me, ability.cost)) continue;
      if (engine.abilityTargets(me, u).some((s) => sameSq(s, unit.pos!))) return { type: 'ability', iid: u.iid, ...unit.pos! };
    }
    for (const { c, def } of spells) {
      const spell = def.spell!;
      const reaches = (s: Square) => engine.spellTargets(me, spell).some((t) => sameSq(t, s));
      const stops = spell.effect === 'destroy' || spell.effect === 'disarm' || spell.effect === 'stun' || (spell.effect === 'damage' && avg(spell.dice) - engine.live(unit).guard >= unit.hp);
      if (stops && reaches(unit.pos!)) return { type: 'cast', iid: c.iid, ...unit.pos! };
      if (spell.effect === 'shield' && victim && reaches(victim.pos!)) return { type: 'cast', iid: c.iid, ...victim.pos! };
    }
  }
  return null;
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
  const ownTurn = engine.active.id === me.id;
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
          .filter((u) => engine.live(u).maxHp - u.hp >= 3)
          .sort((a, b) => engine.live(b).maxHp - b.hp - (engine.live(a).maxHp - a.hp));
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
      case 'draw':
        if (me.hand.length <= 5 && me.library.length > 5) return cast(targets[0]);
        break;
      case 'root':
      case 'stun': {
        // Keep the closest enemy away from our Nexus
        const near = targets.filter((s) => manhattan(s, me.nexus) <= 4 && !engine.isRooted(unitAt(enemy, s)!)).sort((a, b) => manhattan(a, me.nexus) - manhattan(b, me.nexus));
        if (ownTurn && near.length) return cast(near[0]);
        break;
      }
      default:
        break; // disarm is kept for the responses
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
  if (engine.state.phase === 'main1' && engine.canAttack(unit)) {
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
  const center = Math.floor(engine.state.size / 2);
  const squares: Square[] = [];
  for (let depth = DEPLOY_DEPTH - 1; depth >= 0; depth--) {
    const y = me.homeRow + forward * depth;
    const xs = Array.from({ length: engine.state.size }, (_, x) => x).sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
    for (const x of xs) squares.push({ x, y });
  }
  return squares.find((s) => isDeploySquare(me.homeRow, s, engine.state.size, DEPLOY_DEPTH) && !engine.occupied(s)) ?? null;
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
