import { useEffect, useMemo, useState } from 'react';
import { api } from '../../shared/api/http';
import { useCatalog } from '../../shared/store/catalog';
import { CardView } from '../../shared/ui/CardView';
import { PageTitle, Spinner } from '../../shared/ui/primitives';
import { applyFilters, CardFilters, emptyFilters } from './CardFilters';

export function CollectionPage() {
  const catalog = useCatalog((s) => s.list);
  const [owned, setOwned] = useState<Record<string, number> | null>(null);
  const [filters, setFilters] = useState(emptyFilters);
  const [showMissing, setShowMissing] = useState(true);

  useEffect(() => {
    api.collection().then((c) => setOwned(Object.fromEntries(c.cards.map((x) => [x.cardCode, x.quantity]))));
  }, []);

  const creatures = useMemo(() => catalog.filter((c) => c.type === 'creature').sort((a, b) => a.code.localeCompare(b.code)), [catalog]);
  const visible = applyFilters(creatures, filters).filter((c) => showMissing || owned?.[c.code]);
  const uniqueOwned = owned ? creatures.filter((c) => owned[c.code]).length : 0;

  return (
    <>
      <PageTitle
        title="My Cards"
        subtitle={`${uniqueOwned} / ${creatures.length} creatures collected · basic lands are free and unlimited`}
        actions={
          <div className="flex flex-wrap items-center gap-4">
            <CardFilters value={filters} onChange={setFilters} />
            <label className="flex items-center gap-2 text-sm text-slate-400">
              <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} /> Show missing
            </label>
          </div>
        }
      />
      {!owned ? (
        <Spinner label="Loading collection…" />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] justify-items-center gap-5">
          {visible.map((card) => (
            <div key={card.code} className="relative">
              <CardView card={card} dimmed={!owned[card.code]} />
              <span className={`absolute -right-2 -top-2 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ${owned[card.code] ? 'bg-amber-400 text-slate-950 ring-amber-200' : 'bg-slate-800 text-slate-500 ring-slate-700'}`}>
                ×{owned[card.code] ?? 0}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
