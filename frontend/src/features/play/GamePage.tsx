import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { CardInstance } from '../../shared/api/types';
import { canAfford } from '../../shared/game/mana';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useWallet } from '../../shared/store/wallet';
import { CardView } from '../../shared/ui/CardView';
import { Button, Spinner } from '../../shared/ui/primitives';
import { GameLog, OpponentHand, PhaseTracker, PlayerBar, Zone, type Highlight } from './board';
import { useGame } from './useGame';

export function GamePage() {
  const code = useParams().code!.toUpperCase();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user)!;
  const cards = useCatalog((s) => s.cards);
  const { room, game, error, pending, send } = useGame(code);

  const [attackers, setAttackers] = useState<Set<string>>(new Set());
  const [blocks, setBlocks] = useState<Record<string, string>>({}); // blocker -> attacker
  const [selectedBlocker, setSelectedBlocker] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(true);

  // Reset local combat selections whenever the phase or turn changes.
  useEffect(() => {
    setAttackers(new Set());
    setBlocks({});
    setSelectedBlocker(null);
  }, [game?.phase, game?.turn]);

  const isType = (c: CardInstance, type: 'land' | 'creature') => cards[c.code]?.type === type;
  const split = (list: CardInstance[]) => ({ lands: list.filter((c) => isType(c, 'land')), creatures: list.filter((c) => isType(c, 'creature')) });
  const mine = useMemo(() => split(game?.you.battlefield ?? []), [game, cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const theirs = useMemo(() => split(game?.opponent.battlefield ?? []), [game, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error)
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="text-center">
          <p className="mb-4 text-red-400">{error}</p>
          <Button onClick={() => navigate('/')}>Back to lobby</Button>
        </div>
      </div>
    );
  if (!game || !room)
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="space-y-4 text-center">
          <Spinner label={room ? `Waiting for an opponent to join room ${code}…` : 'Connecting…'} />
          <Button variant="ghost" onClick={() => navigate('/')}>Back to lobby</Button>
        </div>
      </div>
    );

  const myTurn = game.activePlayerId === me.id;
  const myAction = game.awaitingPlayerId === me.id && !pending;
  const inMain = myTurn && (game.phase === 'main1' || game.phase === 'main2');
  const attacking = game.opponent.battlefield.filter((c) => c.attacking);

  // ---------------------------------------------------------------- interactions
  const handClick = (c: CardInstance) => {
    if (!myAction || !inMain) return undefined;
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? undefined : () => send({ type: 'play_land', iid: c.iid });
    return () => send({ type: 'cast', iid: c.iid });
  };
  const handHighlight = (c: CardInstance): Highlight => {
    if (!myAction || !inMain) return null;
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? null : 'playable';
    return canAfford(def, game.you.manaPool, game.you.battlefield, cards) ? 'playable' : null;
  };

  const canAttackWith = (c: CardInstance) => !c.tapped && !c.summoningSick;
  const myCreatureClick = (c: CardInstance) => {
    if (!myAction) return undefined;
    if (game.phase === 'attack' && canAttackWith(c))
      return () => setAttackers((s) => { const n = new Set(s); if (n.has(c.iid)) n.delete(c.iid); else n.add(c.iid); return n; });
    if (game.phase === 'block' && !c.tapped)
      return () => {
        if (blocks[c.iid]) return setBlocks(({ [c.iid]: _, ...rest }) => rest);
        setSelectedBlocker((s) => (s === c.iid ? null : c.iid));
      };
    return undefined;
  };
  const myCreatureHighlight = (c: CardInstance): Highlight => {
    if (c.attacking || attackers.has(c.iid)) return 'attacking';
    if (blocks[c.iid] || selectedBlocker === c.iid) return selectedBlocker === c.iid ? 'selected' : 'blocking';
    if (myAction && game.phase === 'attack' && canAttackWith(c)) return 'playable';
    if (myAction && game.phase === 'block' && !c.tapped) return 'playable';
    return null;
  };
  const theirCreatureClick = (c: CardInstance) =>
    myAction && game.phase === 'block' && selectedBlocker && c.attacking
      ? () => {
          setBlocks((b) => ({ ...b, [selectedBlocker]: c.iid }));
          setSelectedBlocker(null);
        }
      : undefined;
  const blockBadge = (c: CardInstance) => {
    const target = blocks[c.iid];
    return target ? `🛡 ${cards[game.opponent.battlefield.find((x) => x.iid === target)!.code].name.split(' ')[0]}` : undefined;
  };
  const landClick = (c: CardInstance) => (myAction && inMain && !c.tapped ? () => send({ type: 'tap_land', iid: c.iid }) : undefined);

  // ---------------------------------------------------------------- action bar
  let prompt = '';
  let actions: React.ReactNode = null;
  if (game.status === 'playing') {
    if (!myAction && !pending) prompt = game.phase === 'block' && myTurn ? `${game.opponent.username} is choosing blockers…` : `${game.opponent.username} is playing…`;
    else if (game.phase === 'main1' || game.phase === 'main2') {
      prompt = 'Play a land, tap lands for mana, or click a creature to cast it (mana is paid automatically).';
      actions =
        game.phase === 'main1' ? (
          <Button onClick={() => send({ type: 'next_phase' })}>⚔️ Go to combat</Button>
        ) : (
          <Button onClick={() => send({ type: 'next_phase' })}>End turn ⏭</Button>
        );
    } else if (game.phase === 'attack') {
      prompt = 'Select creatures to attack with.';
      actions = (
        <>
          <Button variant="danger" disabled={!attackers.size} onClick={() => send({ type: 'declare_attackers', attackers: [...attackers] })}>Attack with {attackers.size}</Button>
          <Button variant="ghost" onClick={() => send({ type: 'declare_attackers', attackers: [] })}>Skip attack</Button>
        </>
      );
    } else if (game.phase === 'block') {
      prompt = selectedBlocker ? 'Now click the attacker to block.' : `You are attacked by ${attacking.length} creature(s). Select a blocker, then an attacker.`;
      actions = (
        <Button variant="success" onClick={() => send({ type: 'declare_blockers', blocks: Object.entries(blocks).map(([blocker, attacker]) => ({ blocker, attacker })) })}>
          {Object.keys(blocks).length ? `Confirm ${Object.keys(blocks).length} block(s)` : 'No blocks'}
        </Button>
      );
    }
  }

  return (
    <LayoutGroup>
      <div className="flex h-screen overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
          {/* Opponent */}
          <PlayerBar player={game.opponent} active={!myTurn} awaiting={game.awaitingPlayerId === game.opponent.id} />
          <OpponentHand count={game.opponent.handCount} />
          <section className="flex flex-1 flex-col justify-end gap-2 rounded-xl bg-gradient-to-b from-rose-950/20 to-transparent p-2">
            <Zone cards={theirs.lands} lookup={cards} size="xs" empty="No lands" />
            <Zone
              cards={theirs.creatures}
              lookup={cards}
              size="sm"
              lunge={24}
              onClick={theirCreatureClick}
              highlight={(c) => (c.attacking ? (selectedBlocker ? 'target' : 'attacking') : null)}
            />
          </section>

          {/* Center strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel/80 px-4 py-2">
            <PhaseTracker phase={game.phase} turn={game.turn} />
            <AnimatePresence mode="wait">
              <motion.p key={prompt} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex-1 text-center text-sm text-slate-300">
                {pending ? '…' : prompt}
              </motion.p>
            </AnimatePresence>
            <div className="flex gap-2">{actions}</div>
          </div>

          {/* Me */}
          <section className="flex flex-1 flex-col gap-2 rounded-xl bg-gradient-to-t from-sky-950/20 to-transparent p-2">
            <Zone cards={mine.creatures} lookup={cards} size="sm" lunge={-24} onClick={myCreatureClick} highlight={myCreatureHighlight} badge={blockBadge} />
            <Zone cards={mine.lands} lookup={cards} size="xs" onClick={landClick} highlight={(c) => (myAction && inMain && !c.tapped ? 'playable' : null)} empty="Play a land from your hand" />
          </section>
          <div className="flex justify-center px-6">
            {game.you.hand.map((c, i) => (
              <motion.div
                key={c.iid}
                layout
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="-mx-2 hover:z-10"
                style={{ rotate: (i - (game.you.hand.length - 1) / 2) * 2 }}
              >
                <CardView card={cards[c.code]} size="md" highlight={handHighlight(c)} onClick={handClick(c)} />
              </motion.div>
            ))}
          </div>
          <PlayerBar player={game.you} active={myTurn} awaiting={game.awaitingPlayerId === me.id} you />
        </div>

        {/* Log */}
        <aside className={`flex shrink-0 flex-col border-l border-edge bg-panel/60 transition-[width] ${showLog ? 'w-72' : 'w-10'}`}>
          <div className="flex items-center justify-between border-b border-edge p-2">
            {showLog && <span className="font-display text-sm text-gold">Battle log · {code}</span>}
            <button onClick={() => setShowLog((s) => !s)} className="px-1 text-slate-400" aria-label="Toggle log">{showLog ? '»' : '«'}</button>
          </div>
          {showLog && (
            <>
              <div className="min-h-0 flex-1">
                <GameLog log={game.log} youId={me.id} />
              </div>
              <div className="flex gap-2 border-t border-edge p-2">
                <Button variant="ghost" className="flex-1" onClick={() => navigate('/')}>Lobby</Button>
                {game.status === 'playing' && (
                  <Button variant="danger" className="flex-1" onClick={() => confirm('Concede this game?') && send({ type: 'concede' })}>Concede</Button>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      <GameOver won={game.winnerId === me.id} show={game.status === 'finished'} reason={game.endReason} onExit={() => navigate('/')} />
    </LayoutGroup>
  );
}

function GameOver({ show, won, reason, onExit }: { show: boolean; won: boolean; reason: string | null; onExit: () => void }) {
  const refresh = useWallet((s) => s.refresh);
  useEffect(() => {
    if (show) refresh().catch(() => undefined);
  }, [show, refresh]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 grid place-items-center bg-night/80 backdrop-blur-sm">
          <motion.div initial={{ scale: 0.7, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} className="rounded-3xl border border-edge bg-panel p-10 text-center shadow-2xl">
            <p className="text-7xl">{won ? '🏆' : '💀'}</p>
            <h2 className={`mt-4 font-display text-5xl font-extrabold ${won ? 'text-gold' : 'text-red-400'}`}>{won ? 'Victory!' : 'Defeat'}</h2>
            <p className="mt-2 text-slate-400">{reason}</p>
            <p className="mt-4 text-amber-300">+{won ? 100 : 25} 🪙</p>
            <Button className="mt-6" onClick={onExit}>Back to lobby</Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
