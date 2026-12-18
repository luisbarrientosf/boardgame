import { CardDefinition, parseManaCost } from '../../catalog/domain/card';
import { CardLookup, GameEngine } from './game-engine';
import { CardInstance, GameAction, PlayerState } from './game-state';
import { planPayment } from './mana';

export const BOT_ID_PREFIX = 'bot:';
export const isBotId = (id: string) => id.startsWith(BOT_ID_PREFIX);

/**
 * Bot strategy v1 (see docs/specs/006-bot-opponent.md). Pure: reads the engine state, returns the next intent.
 * Returns null when it is not the bot's turn to act.
 */
export function decideBotAction(engine: GameEngine, botId: string, card: CardLookup): GameAction | null {
  const state = engine.state;
  if (state.status !== 'playing' || engine.awaitingPlayerId !== botId) return null;
  const me = engine.player(botId);
  const enemy = state.players.find((p) => p.id !== botId)!;
  const def = (c: CardInstance) => card(c.code);
  const creatures = (p: PlayerState) => p.battlefield.filter((c) => def(c).type === 'creature');

  switch (state.phase) {
    case 'main1':
    case 'main2': {
      if (!me.landPlayed) {
        const land = pickLand(me, card);
        if (land) return { type: 'play_land', iid: land.iid };
      }
      const castable = me.hand
        .filter((c) => def(c).type === 'creature' && canPay(def(c), me, card))
        .sort((a, b) => def(b).manaValue - def(a).manaValue || def(b).power - def(a).power);
      if (castable.length) return { type: 'cast', iid: castable[0].iid };
      return { type: 'next_phase' };
    }

    case 'attack': {
      const ready = creatures(me).filter((c) => !c.tapped && !c.summoningSick && def(c).power > 0);
      const blockers = creatures(enemy).filter((c) => !c.tapped);
      // All-in when the damage that cannot be blocked (smallest attackers left over after every blocker is used) is lethal.
      const powers = ready.map((c) => def(c).power).sort((x, y) => x - y);
      const guaranteed = powers.slice(0, Math.max(0, powers.length - blockers.length)).reduce((sum, p) => sum + p, 0);
      if (ready.length && guaranteed >= enemy.life) return { type: 'declare_attackers', attackers: ready.map((c) => c.iid) };
      const safe = ready.filter((a) => !blockers.some((b) => def(b).power >= def(a).toughness && def(b).toughness > def(a).power));
      return { type: 'declare_attackers', attackers: safe.map((c) => c.iid) };
    }

    case 'block': {
      const attackers = creatures(enemy)
        .filter((c) => c.attacking)
        .sort((a, b) => def(b).power - def(a).power);
      const available = creatures(me).filter((c) => !c.tapped);
      const blocks: { blocker: string; attacker: string }[] = [];
      const take = (pred: (b: CardInstance) => boolean, sort: (x: CardInstance, y: CardInstance) => number) => {
        const found = available.filter(pred).sort(sort)[0];
        if (found) available.splice(available.indexOf(found), 1);
        return found;
      };
      let incoming = attackers.reduce((sum, a) => sum + def(a).power, 0);
      for (const a of attackers) {
        const ap = def(a).power;
        const at = def(a).toughness;
        const value = (c: CardInstance) => def(c).manaValue;
        // 1) kill and survive (cheapest such blocker)
        let blocker = take((b) => def(b).power >= at && def(b).toughness > ap, (x, y) => value(x) - value(y));
        // 2) even or better trade
        blocker ??= take((b) => def(b).power >= at && value(b) <= def(a).manaValue, (x, y) => value(x) - value(y));
        // 3) survive without killing (wall)
        blocker ??= take((b) => def(b).toughness > ap, (x, y) => value(x) - value(y));
        // 4) chump only if the remaining damage is lethal
        if (!blocker && incoming >= me.life) blocker = take(() => true, (x, y) => value(x) - value(y));
        if (blocker) {
          blocks.push({ blocker: blocker.iid, attacker: a.iid });
          incoming -= ap;
        }
      }
      return { type: 'declare_blockers', blocks };
    }
  }
}

function canPay(card: CardDefinition, me: PlayerState, lookup: CardLookup): boolean {
  const lands = me.battlefield
    .filter((c) => !c.tapped && lookup(c.code).type === 'land')
    .map((c) => ({ iid: c.iid, color: lookup(c.code).produces! }));
  return planPayment(parseManaCost(card.manaCost), me.manaPool, lands) !== null;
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
