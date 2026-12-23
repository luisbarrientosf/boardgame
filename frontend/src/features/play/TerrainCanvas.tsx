import { memo, useEffect, useRef } from 'react';
import type { TerrainMap } from '../../shared/game/board';
import { engraveGrid, MAP_PX, paintTerrain } from './terrainPainter';

/** The painted battlefield under the 2D board. Repaints only when the map itself changes. */
export const TerrainCanvas = memo(
  function TerrainCanvas({ map, flip }: { map: TerrainMap; flip: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
      let live = true;
      void paintTerrain(map, flip).then(({ canvas }) => {
        const ctx = ref.current?.getContext('2d');
        if (!live || !ctx) return;
        ctx.drawImage(canvas, 0, 0);
        engraveGrid(ctx);
      });
      return () => {
        live = false;
      };
    }, [map, flip]);
    return <canvas ref={ref} width={MAP_PX} height={MAP_PX} className="absolute inset-0 h-full w-full" aria-hidden />;
  },
  // The server sends a fresh copy of the map with every state
  (a, b) => a.flip === b.flip && JSON.stringify(a.map) === JSON.stringify(b.map),
);
