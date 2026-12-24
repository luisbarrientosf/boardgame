import type { CSSProperties } from 'react';
import { uiArt } from '../../shared/ui/art';
import { Logo } from '../../shared/ui/Scene';
import { t } from '../../shared/i18n';

const PACKS: Record<string, { art: string; foil: [string, string, string]; label: string; glow: string }> = {
  'genesis-booster': { art: 'pack-booster', foil: ['#c9b8ff', '#5a3fb8', '#1b1240'], label: 'Genesis', glow: '#9a7bff' },
  'genesis-vault': { art: 'pack-vault', foil: ['#fff0bd', '#cf9436', '#4d2c08'], label: 'Genesis Vault', glow: '#ffc55c' },
  'sakura-booster': { art: 'pack-sakura', foil: ['#ffd9ea', '#d64f8c', '#3d0f33'], label: 'Sakura', glow: '#ff86ba' },
  'sakura-vault': { art: 'pack-sakura', foil: ['#d8fbff', '#2f9fc4', '#1a1048'], label: 'Sakura Vault', glow: '#6fe0ff' },
};
export const packStyle = (type: string) => PACKS[type] ?? PACKS['genesis-booster'];

/** Zigzag cut on the top and bottom edges of the pouch */
const TEETH = 22;
const crimp = (() => {
  const top = Array.from({ length: TEETH * 2 + 1 }, (_, i) => `${((i / (TEETH * 2)) * 100).toFixed(2)}% ${i % 2 ? 0 : 1.3}%`);
  const bottom = Array.from({ length: TEETH * 2 + 1 }, (_, i) => `${(100 - (i / (TEETH * 2)) * 100).toFixed(2)}% ${i % 2 ? 100 : 98.7}%`);
  return `polygon(${[...top, ...bottom].join(',')})`;
})();

/** Where the pouch tears: everything above this height (%) is the strip that comes off. */
export const TEAR_AT = 11;

/** A sealed foil booster. Sizes inside are in cqw, so it can be drawn at any size. `part` draws only the strip or the body. */
export function PackArt({ type, className = '', part }: { type: string; className?: string; part?: 'strip' | 'body' }) {
  const p = packStyle(type);
  const band: CSSProperties = {
    background: `repeating-linear-gradient(90deg, rgb(255 255 255 / 0.18) 0 0.8cqw, transparent 0.8cqw 1.9cqw), linear-gradient(180deg, ${p.foil[0]}, ${p.foil[1]} 45%, ${p.foil[2]})`,
  };
  const cut = part === 'strip' ? `inset(0 0 ${99.6 - TEAR_AT}% 0)` : part === 'body' ? `inset(${TEAR_AT}% 0 0 0)` : undefined;
  return (
    <div className={`relative aspect-[5/8] ${className}`} style={{ clipPath: cut }}>
      <div className="absolute inset-0 overflow-hidden" style={{ containerType: 'inline-size', clipPath: crimp, background: `linear-gradient(100deg, ${p.foil[2]}, ${p.foil[1]} 14%, ${p.foil[2]} 30%, ${p.foil[1]} 82%, ${p.foil[2]})` }}>
        <img src={uiArt(p.art)} alt="" draggable={false} className="absolute inset-x-0 top-[8%] h-[84%] w-full object-cover" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${p.foil[2]} 9%, transparent 30%, transparent 58%, ${p.foil[2]} 90%)` }} />
        <div className="absolute inset-x-0 top-[15%] text-center text-[9.2cqw]">
          <Logo />
        </div>
        <div className="absolute inset-x-[8cqw] bottom-[12.5%] text-center font-display text-[#fff6dc]" style={{ textShadow: '0 0.6cqw 1.6cqw #000' }}>
          <p className="text-[9.5cqw] font-extrabold leading-none">{t(p.label)}</p>
          <p className="mt-[2cqw] font-sans text-[5.4cqw] font-medium" style={{ color: p.foil[0] }}>
            {t('Trading cards')}
          </p>
        </div>
        {/* Crimped seals */}
        <div className="absolute inset-x-0 top-0 h-[8%] shadow-[0_0.8cqw_1.6cqw_rgb(0_0_0/0.6)]" style={band} />
        <div className="absolute inset-x-0 bottom-0 h-[8%] shadow-[0_-0.8cqw_1.6cqw_rgb(0_0_0/0.6)]" style={band} />
        {/* Volume of the pouch: darker sides, a long highlight, wrinkles */}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(0_0_0/0.6),transparent_14%,rgb(255_255_255/0.2)_24%,transparent_36%,transparent_80%,rgb(255_255_255/0.12)_88%,rgb(0_0_0/0.6))]" />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(174deg,transparent_0_17%,rgb(255_255_255/0.05)_18%,rgb(0_0_0/0.09)_20%,transparent_23%)]" />
        <span className="foil absolute inset-0" />
      </div>
    </div>
  );
}
