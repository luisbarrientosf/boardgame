import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Card, GameView, Square } from '../../../shared/api/types';
import { playRealm, playSfx } from '../../../shared/audio/sfx';
import { key } from '../../../shared/game/board';
import { CardView } from '../../../shared/ui/CardView';
import { COLOR_META } from '../../../shared/ui/theme';
import { battleEvents, colorOf, strikeOf } from '../battleEvents';
import * as draw from './effects';
import { FxEngine } from './engine';

/** The 3D board registers where its squares are on screen; the 2D board is measured from the DOM. */
export const squareLocator: { current: ((s: Square) => draw.Spot) | null } = { current: null };

function spot(s: Square): draw.Spot | null {
  if (squareLocator.current) return squareLocator.current(s);
  const r = document.querySelector(`[data-board-cell="${key(s)}"]`)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width } : null;
}

export interface BattleFxHandle {
  /** An attack or spell will land in `ms`: swing or shoot in time */
  strike: (prev: GameView, next: GameView, ms: number) => void;
  /** The board now shows `next` */
  applied: (prev: GameView, next: GameView) => void;
}

/** Seconds a projectile flies; the board waits for it (see useDelayedGame) */
export const FLIGHT_MS = 330;
const REVEAL_MS = 1500;
const ALLY: [string, string, string] = ['#e2f6ff', '#59c7ff', '#2a6fe0'];
const FOE: [string, string, string] = ['#ffe2da', '#ff5d55', '#b3201a'];

/** Full-screen effects over either board, their sounds, and the card reveal when somebody casts a spell. */
export function BattleFx({ ref, cards }: { ref: Ref<BattleFxHandle>; cards: Record<string, Card> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<FxEngine | null>(null);
  const [cast, setCast] = useState<{ id: number; card: Card; mine: boolean } | null>(null);
  useEffect(() => {
    const fx = new FxEngine(canvas.current!);
    engine.current = fx;
    return () => fx.stop();
  }, []);
  useEffect(() => {
    if (!cast) return;
    const t = setTimeout(() => setCast(null), REVEAL_MS);
    return () => clearTimeout(t);
  }, [cast]);

  // Reduced motion: keep sounds and the reveal, skip the particles
  const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useImperativeHandle(
    ref,
    () => ({
      strike(prev, next, ms) {
        const s = strikeOf(prev, next, cards);
        const roll = next.lastRoll;
        if (roll?.rolls.length) playSfx('dice');
        if (roll?.kind === 'spell' && roll.spell) setCast({ id: roll.seq, card: cards[roll.spell], mine: roll.playerId === next.you.id });
        if (!s) return;
        setTimeout(() => {
          if (s.kind === 'spell') playRealm(s.color);
          else playSfx(s.kind === 'ranged' ? 'shoot' : 'slash');
          const from = spot(s.from);
          const to = spot(s.to);
          const fx = engine.current;
          if (calm || !fx || !from || !to || s.kind === 'melee') return;
          draw.projectile(fx, from, to, draw.REALM_FX[s.color], FLIGHT_MS / 1000, s.kind === 'spell');
        }, Math.max(0, ms - FLIGHT_MS));
      },
      applied(prev, next) {
        const fx = engine.current;
        const at = (s: Square) => (calm ? null : spot(s));
        const strike = strikeOf(prev, next, cards);
        const from = strike && at(strike.from);
        const roll = next.lastRoll;
        // Ability rolls do not hold the board back, but the dice still rattle
        if (roll?.rolls.length && roll.seq !== prev.lastRoll?.seq && (roll.kind === 'heal' || roll.kind === 'empower_move')) playSfx('dice');
        for (const e of battleEvents(prev, next, cards)) {
          switch (e.type) {
            case 'turn':
              playSfx(e.mine ? 'myTurn' : 'foeTurn');
              break;
            case 'draw':
              playSfx('draw');
              break;
            case 'mana':
              playSfx('mana');
              break;
            case 'land': {
              playSfx('land');
              const r = e.mine ? document.querySelector('[data-drop="lands"]')?.getBoundingClientRect() : null;
              if (fx && r && !calm) draw.manaBurst(fx, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, e.color);
              break;
            }
            case 'move': {
              playSfx('move');
              const p = at(e.from);
              if (fx && p) draw.dust(fx, p);
              break;
            }
            case 'deploy': {
              const precious = e.card.rarity === 'rare' || e.card.rarity === 'mythic';
              playSfx('deploy');
              if (precious) playRealm(colorOf(e.card));
              const p = at(e.at);
              if (fx && p) draw.deploy(fx, p, colorOf(e.card), precious);
              break;
            }
            case 'spell':
              // Rolled spells were already shown when the dice started
              if (next.lastRoll?.seq === prev.lastRoll?.seq || next.lastRoll?.kind !== 'spell') {
                setCast({ id: next.version, card: e.card, mine: e.mine });
                playRealm(colorOf(e.card));
              }
              break;
            case 'hit':
            case 'nexus': {
              playSfx(e.type === 'nexus' ? 'nexusHit' : e.amount >= 6 ? 'bigHit' : 'hit');
              const p = at(e.at);
              if (!fx || !p) break;
              if (e.by === 'spell') draw.realmBurst[e.color](fx, p, e.amount);
              else {
                if (strike?.kind === 'melee' && from) draw.slash(fx, from, p, draw.REALM_FX[e.color]);
                draw.impact(fx, p, draw.REALM_FX[e.color], e.amount);
              }
              break;
            }
            case 'death': {
              playSfx('death');
              const p = at(e.at);
              if (!fx || !p) break;
              const killer = strike ?? null;
              const spell = !killer && [...next.you.graveyard, ...next.opponent.graveyard].at(-1);
              if (killer?.kind === 'spell') draw.realmBurst[killer.color](fx, p, 8);
              else if (killer) draw.impact(fx, p, draw.REALM_FX[killer.color], 8);
              else if (spell) draw.realmBurst.B(fx, p, 8);
              draw.death(fx, p, colorOf(e.card));
              break;
            }
            case 'heal':
            case 'shield':
            case 'empower':
            case 'haste': {
              playSfx(e.type);
              const p = at(e.at);
              if (!fx || !p) break;
              if (e.type === 'heal') draw.heal(fx, p);
              else if (e.type === 'shield') draw.shield(fx, p);
              else draw.empower(fx, p, e.type === 'haste' ? '#8fd6ff' : '#ffb347');
              break;
            }
            case 'end': {
              setTimeout(() => playSfx(e.won ? 'victory' : 'defeat'), 2300);
              const p = e.loser && at(e.loser);
              if (e.loser) playSfx('nexusBreak');
              if (fx && p) draw.nexusBreak(fx, p, e.loserMine ? ALLY : FOE);
              break;
            }
          }
        }
      },
    }),
    [cards, calm],
  );

  return (
    <>
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-[46] h-full w-full" aria-hidden />
      <AnimatePresence>
        {cast && (
          <motion.div
            key={cast.id}
            className="pointer-events-none fixed left-[calc(11.5rem+4vw)] top-1/2 z-[44] xl:left-[calc(13.5rem+5vw)]"
            style={{ perspective: 900 }}
            initial={{ opacity: 0, x: -70, y: '-50%', rotateY: -70, scale: 0.7 }}
            animate={{ opacity: 1, x: 0, y: '-50%', rotateY: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 1.12, y: '-54%', transition: { duration: 0.28 } }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <span className="absolute inset-[-30%] rounded-full opacity-80" style={{ background: `radial-gradient(closest-side, ${COLOR_META[colorOf(cast.card)].glow}, transparent)` }} />
            <div className="relative">
              <CardView card={cast.card} size="md" preview={false} hover={false} />
            </div>
            <p className={`relative mt-2 text-center font-display text-sm font-bold [text-shadow:0_1px_3px_#000,0_0_8px_#000] ${cast.mine ? 'text-ally' : 'text-[#ff9b90]'}`}>{cast.mine ? 'You cast' : 'Enemy casts'}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
