import type { Card, CardInstance, GameView, Square } from '../../shared/api/types';
import { manhattan } from '../../shared/game/board';
import { type Realm, realmOf } from '../../shared/ui/theme';

/** What visibly changed between two game states, for effects and sound. */
export type BattleEvent =
  | { type: 'turn'; mine: boolean }
  | { type: 'draw' }
  | { type: 'land'; mine: boolean; color: Realm }
  | { type: 'mana' }
  | { type: 'deploy'; at: Square; card: Card }
  | { type: 'move'; from: Square }
  | { type: 'spell'; card: Card; mine: boolean }
  | { type: 'hit'; at: Square; amount: number; by: 'spell' | 'attack'; color: Realm }
  | { type: 'death'; at: Square; card: Card }
  | { type: 'heal' | 'shield' | 'empower' | 'haste' | 'equip' | 'deny'; at: Square }
  | { type: 'combat' }
  | { type: 'nexus'; at: Square; mine: boolean; amount: number; by: 'spell' | 'attack'; color: Realm }
  | { type: 'end'; won: boolean; loser: Square | null; loserMine: boolean };

export const colorOf = (card: Card | undefined): Realm => (card ? realmOf(card) : 'C');

/** An attack or rolled spell that is about to land. */
export interface Strike {
  from: Square;
  to: Square;
  color: Realm;
  kind: 'melee' | 'ranged' | 'spell';
}

type Cards = Record<string, Card>;
const units = (g: GameView) => [...g.you.battlefield, ...g.opponent.battlefield];

export function strikeOf(prev: GameView, next: GameView, cards: Cards): Strike | null {
  const roll = next.lastRoll;
  if (!roll?.target || roll.seq === prev.lastRoll?.seq) return null;
  if (roll.kind === 'attack') {
    const unit = units(prev).find((u) => u.iid === roll.iid);
    if (!unit?.pos) return null;
    return { from: unit.pos, to: roll.target, color: colorOf(cards[unit.code]), kind: manhattan(unit.pos, roll.target) > 1 ? 'ranged' : 'melee' };
  }
  const spell = roll.kind === 'spell' && roll.spell ? cards[roll.spell] : undefined;
  if (!spell?.spell || !['damage', 'root'].includes(spell.spell.effect)) return null;
  const caster = roll.playerId === next.you.id ? next.you : next.opponent;
  return { from: caster.nexus, to: roll.target, color: colorOf(spell), kind: 'spell' };
}

export function battleEvents(prev: GameView, next: GameView, cards: Cards): BattleEvent[] {
  const out: BattleEvent[] = [];
  const roll = next.lastRoll && next.lastRoll.seq !== prev.lastRoll?.seq ? next.lastRoll : null;
  const by = roll?.kind === 'spell' ? 'spell' : 'attack';
  const attacker = roll ? units(prev).find((u) => u.iid === roll.iid) : undefined;
  const color = colorOf(roll?.spell ? cards[roll.spell] : attacker ? cards[attacker.code] : undefined);

  if (next.turn !== prev.turn && next.status === 'playing') out.push({ type: 'turn', mine: next.activePlayerId === next.you.id });
  if (next.phase === 'combat' && prev.phase !== 'combat') out.push({ type: 'combat' });
  const before = new Map<string, CardInstance>(units(prev).map((u) => [u.iid, u]));
  const now = new Set(units(next).map((u) => u.iid));

  for (const [side, was] of [
    [next.you, prev.you],
    [next.opponent, prev.opponent],
  ] as const) {
    const mine = side === next.you;
    const buried = new Set(was.graveyard.map((c) => c.iid));
    for (const c of side.graveyard) if (!buried.has(c.iid) && cards[c.code]?.type === 'spell') out.push({ type: 'spell', card: cards[c.code], mine });
    for (const u of side.battlefield) {
      const def = cards[u.code];
      const old = before.get(u.iid);
      if (!old) {
        if (u.pos) out.push({ type: 'deploy', at: u.pos, card: def });
        else out.push({ type: 'land', mine, color: colorOf(def) });
        continue;
      }
      if (!u.pos) {
        if (u.tapped && !old.tapped && mine && !out.some((e) => e.type === 'mana')) out.push({ type: 'mana' });
        continue;
      }
      if (old.pos && (old.pos.x !== u.pos.x || old.pos.y !== u.pos.y)) out.push({ type: 'move', from: old.pos });
      const changedWeapon = u.weapon?.iid !== old.weapon?.iid;
      if (changedWeapon && u.weapon) out.push({ type: 'equip', at: u.pos });
      if ((u.rooted && !old.rooted) || (u.disarmed && !old.disarmed)) out.push({ type: 'deny', at: u.pos });
      if (u.hp < old.hp) out.push({ type: 'hit', at: u.pos, amount: old.hp - u.hp, by, color });
      if (u.hp > old.hp && !changedWeapon) out.push({ type: 'heal', at: u.pos });
      if (u.shielded && !old.shielded) out.push({ type: 'shield', at: u.pos });
      if (u.bonusDice.length > old.bonusDice.length) out.push({ type: 'empower', at: u.pos });
      if (u.movesLeft > old.movesLeft && next.turn === prev.turn && !changedWeapon) out.push({ type: 'haste', at: u.pos });
    }
    for (const u of was.battlefield) if (u.pos && !now.has(u.iid)) out.push({ type: 'death', at: u.pos, card: cards[u.code] });
    if (side.life < was.life) out.push({ type: 'nexus', at: side.nexus, mine, amount: was.life - side.life, by, color });
    if (mine && side.handCount > was.handCount) out.push({ type: 'draw' });
  }
  if (next.status === 'finished' && prev.status !== 'finished') {
    const won = next.winnerId === next.you.id;
    const loser = won ? next.opponent : next.you;
    out.push({ type: 'end', won, loser: loser.life <= 0 ? loser.nexus : null, loserMine: !won });
  }
  return out;
}
