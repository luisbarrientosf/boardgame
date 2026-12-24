import { playSfx } from '../../shared/audio/sfx';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import type { Pack, PackType } from '../../shared/api/types';
import { useWallet } from '../../shared/store/wallet';
import { Button, CoinIcon, PageTitle, SectionTitle, Spinner } from '../../shared/ui/primitives';
import { TiltGlare } from '../../shared/ui/TiltGlare';
import { toast } from '../../shared/ui/toast';
import { PackArt, packStyle } from './PackArt';
import { plural, t } from '../../shared/i18n';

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
      playSfx('coins');
      setPacks((p) => [...p, ...result.packs]);
      toast(t('{name} added to your packs', { name: t(type.name) }), 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBuying(null);
    }
  }

  return (
    <>
      <PageTitle title={t('Store')} subtitle={t('Packs are paid with coins you win in matches: 100 for a victory, 25 for a defeat.')} />

      {packs.length > 0 && (
        <section className="mb-12">
          <SectionTitle className="mb-6">{plural(packs.length, 'One pack waiting to be opened', '{n} packs waiting to be opened')}</SectionTitle>
          <div className="flex flex-wrap gap-5">
            <AnimatePresence>
              {packs.map((p, i) => (
                <motion.button
                  key={p.id}
                  initial={{ opacity: 0, scale: 0.6, y: 30 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20, delay: Math.min(i, 10) * 0.03 }}
                  whileHover={{ y: -12, rotate: -2.5, scale: 1.05 }}
                  onClick={() => navigate(`/store/open/${p.id}`)}
                  style={{ filter: `drop-shadow(0 0 16px ${packStyle(p.packType).glow}66)` }}
                  aria-label={t('Open {name}', { name: t(packStyle(p.packType).label) })}
                >
                  <PackArt type={p.packType} className="w-28" />
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        </section>
      )}

      {!types ? (
        <Spinner label={t('Opening the shop')} />
      ) : (
        <div className="grid gap-x-10 gap-y-14 lg:grid-cols-2">
          {types.map((type, i) => {
            const style = packStyle(type.id);
            const short = (coins ?? 0) < type.price;
            return (
              <motion.section key={type.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }} className="relative flex flex-col items-center gap-8 sm:flex-row">
                <div className="pointer-events-none absolute left-0 top-1/2 h-[26rem] w-[26rem] max-w-full -translate-x-[14%] -translate-y-1/2 rounded-full opacity-45" style={{ background: `radial-gradient(circle, ${style.glow}, transparent 66%)` }} aria-hidden />
                <TiltGlare className="relative shrink-0 [filter:drop-shadow(0_30px_30px_rgb(0_0_0/0.7))]">
                  <PackArt type={type.id} className="w-60" />
                </TiltGlare>
                <div className="relative max-w-sm text-center sm:text-left">
                  <h2 className="text-metal font-display text-4xl font-extrabold leading-tight">{t(type.name)}</h2>
                  <p className="mb-6 mt-3 text-lg leading-snug [text-shadow:0_2px_6px_#000]">{t(type.description)}</p>
                  <Button size="lg" disabled={buying === type.id || short} onClick={() => buy(type)}>
                    {t('Buy for {price}', { price: type.price })} <CoinIcon className="h-6 w-6" />
                  </Button>
                  {short && <p className="mt-4 text-mist">{t('You need {n} more coins.', { n: type.price - (coins ?? 0) })}</p>}
                </div>
              </motion.section>
            );
          })}
        </div>
      )}
    </>
  );
}
