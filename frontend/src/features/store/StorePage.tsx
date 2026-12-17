import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import type { Pack, PackType } from '../../shared/api/types';
import { useWallet } from '../../shared/store/wallet';
import { Button, PageTitle, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';

const PACK_STYLE: Record<string, { gradient: string; icon: string }> = {
  'genesis-booster': { gradient: 'from-violet-600 via-indigo-700 to-sky-700', icon: '✦' },
  'genesis-vault': { gradient: 'from-amber-400 via-orange-600 to-rose-700', icon: '♛' },
};

export function PackArt({ type, className = '' }: { type: string; className?: string }) {
  const style = PACK_STYLE[type] ?? PACK_STYLE['genesis-booster'];
  return (
    <div className={`foil relative grid place-items-center overflow-hidden rounded-xl bg-gradient-to-br shadow-2xl ring-2 ring-white/20 ${style.gradient} ${className}`}>
      <div className="text-center">
        <div className="font-display text-5xl text-white/90 drop-shadow-lg">{style.icon}</div>
        <div className="mt-2 font-display text-xs tracking-[0.3em] text-white/80">GENESIS</div>
      </div>
    </div>
  );
}

export function StorePage() {
  const [types, setTypes] = useState<PackType[] | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [buying, setBuying] = useState<string | null>(null);
  const { coins, set: setCoins } = useWallet();
  const navigate = useNavigate();

  useEffect(() => {
    api.packTypes().then(setTypes);
    api.myPacks().then(setPacks);
  }, []);

  async function buy(type: PackType) {
    setBuying(type.id);
    try {
      const result = await api.buyPack(type.id);
      setCoins(result.coins);
      setPacks((p) => [...p, ...result.packs]);
      toast(`${type.name} added to your packs`, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBuying(null);
    }
  }

  return (
    <>
      <PageTitle title="Pack Store" subtitle="Win matches to earn coins: 100 per victory, 25 per defeat." />
      {!types ? (
        <Spinner />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {types.map((t) => (
            <motion.div key={t.id} whileHover={{ y: -4 }} className="flex gap-5 rounded-2xl border border-edge bg-panel/80 p-5">
              <PackArt type={t.id} className="h-44 w-32 shrink-0" />
              <div className="flex flex-col">
                <h3 className="font-display text-xl font-semibold">{t.name}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-400">{t.description}</p>
                <Button className="mt-4 self-start" disabled={buying === t.id || (coins ?? 0) < t.price} onClick={() => buy(t)}>
                  Buy for 🪙 {t.price}
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <h2 className="mb-4 mt-10 font-display text-xl text-gold">My unopened packs ({packs.length})</h2>
      {packs.length === 0 ? (
        <p className="text-sm text-slate-500">No packs yet. Buy one above!</p>
      ) : (
        <div className="flex flex-wrap gap-4">
          <AnimatePresence>
            {packs.map((p, i) => (
              <motion.button
                key={p.id}
                initial={{ opacity: 0, scale: 0.6, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: Math.min(i, 10) * 0.03 }}
                whileHover={{ y: -8, rotate: -2 }}
                onClick={() => navigate(`/store/open/${p.id}`)}
                className="group relative"
                title="Open pack"
              >
                <PackArt type={p.packType} className="h-36 w-26" />
                <span className="absolute inset-x-0 bottom-2 text-center text-xs font-bold text-white opacity-0 transition group-hover:opacity-100">OPEN</span>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
