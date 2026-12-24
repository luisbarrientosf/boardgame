import { memo, type CSSProperties } from 'react';

/** Always the same numbers for the same card, so its sparkles do not jump between renders */
const seeded = (code: string) => {
  let s = [...code].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7);
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const GROUPS = 3;

/** Each group of stars is one layer with several backgrounds: three animated layers per card, whatever the number of stars. */
function starGroups(code: string, perGroup: number, delayStep: number): CSSProperties[] {
  const rnd = seeded(code);
  return Array.from({ length: GROUPS }, (_, g) => {
    const stars = Array.from({ length: perGroup }, () => ({ x: 5 + rnd() * 90, y: 4 + rnd() * 74, size: 4 + rnd() ** 2 * 9 }));
    return {
      backgroundImage: stars.map(() => "url('/ui/sparkle.svg')").join(','),
      backgroundPosition: stars.map((s) => `${s.x.toFixed(1)}% ${s.y.toFixed(1)}%`).join(','),
      backgroundSize: stars.map((s) => `${s.size.toFixed(1)}cqw`).join(','),
      animationDelay: `${-(g * delayStep + rnd() * 0.8).toFixed(2)}s`,
      filter: 'drop-shadow(0 0 1cqw rgb(255 240 200 / 0.9))',
    };
  });
}

/** Foil of rares (gold) and mythics (rainbow): the color bands, glitter flakes that flash with the light, and twinkling stars. */
export const Foil = memo(function Foil({ code, mythic }: { code: string; mythic: boolean }) {
  return (
    <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden data-foil>
      <span className={`holo ${mythic ? 'holo-mythic' : 'holo-rare'}`} />
      <span className="glitter" />
      <span className="glitter glitter-b" />
      {starGroups(code, mythic ? 5 : 3, 1.2).map((style, i) => (
        <span key={i} className="sparkles" style={style} />
      ))}
    </span>
  );
});
