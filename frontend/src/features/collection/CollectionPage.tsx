import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../shared/api/http';
import { useCatalog } from '../../shared/store/catalog';
import { CardView } from '../../shared/ui/CardView';
import { PageTitle, Spinner } from '../../shared/ui/primitives';
import { applyFilters, CardFilters, CopiesTag, emptyFilters } from './CardFilters';
import { t } from '../../shared/i18n';

export function CollectionPage() {
  const catalog = useCatalog((s) => s.list);
  const [owned, setOwned] = useState<Record<string, number> | null>(null);
  const [filters, setFilters] = useState(emptyFilters);
  const [showMissing, setShowMissing] = useState(true);

  useEffect(() => {
    api.collection().then((c) => setOwned(Object.fromEntries(c.cards.map((x) => [x.cardCode, x.quantity]))));
  }, []);

  const collectible = useMemo(() => catalog.filter((c) => c.type !== 'land').sort((a, b) => a.code.localeCompare(b.code)), [catalog]);
  const visible = applyFilters(collectible, filters).filter((c) => showMissing || owned?.[c.code]);
  const uniqueOwned = owned ? collectible.filter((c) => owned[c.code]).length : 0;

  return (
    <>
      <PageTitle
        title={t('Collection')}
        subtitle={t('Click a card to see it up close. Basic lands are free and unlimited.')}
        actions={
          owned && (
            <div className="w-64">
              <p className="mb-1.5 flex justify-between">
                <span className="text-mist">{t('Cards found')}</span>
                <b className="font-display tabular-nums text-gold">
                  {uniqueOwned} / {collectible.length}
                </b>
              </p>
              <div className="panel-inset h-2.5 overflow-hidden rounded-full">
                <motion.div className="h-full origin-left rounded-full bg-[linear-gradient(90deg,#9c7433,#ffe9ad)]" initial={{ scaleX: 0 }} animate={{ scaleX: uniqueOwned / Math.max(1, collectible.length) }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
              </div>
            </div>
          )
        }
      />
      <div className="mb-9 flex flex-wrap items-center gap-x-6 gap-y-3">
        <CardFilters value={filters} onChange={setFilters} />
        <label className="flex cursor-pointer items-center gap-2 text-mist">
          <input type="checkbox" className="h-4 w-4 accent-[#ecc877]" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} /> {t('Show missing')}
        </label>
      </div>
      {!owned ? (
        <Spinner label={t('Opening the binder')} />
      ) : visible.length === 0 ? (
        <p className="py-16 text-center text-lg text-mist">{t('No card matches these filters.')}</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(10.6rem,40vw),1fr))] justify-items-center gap-x-3 gap-y-9 sm:gap-x-5">
          {visible.map((card) => (
            <div key={card.code} className={`relative ${owned[card.code] ? '' : 'opacity-55 grayscale-[85%] transition duration-300 hover:opacity-100 hover:grayscale-0'}`}>
              <CardView card={card} siblings={visible} />
              <CopiesTag muted={!owned[card.code]}>{owned[card.code] ? `×${owned[card.code]}` : t('Missing')}</CopiesTag>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
