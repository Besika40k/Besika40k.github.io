import { useEffect, useRef } from 'react';
import serpentUrl from '@/assets/serpent.svg';
import { rasterize } from '@/scene/rasterize';

const COLUMNS = 40;
const ROWS = 25;
const CELL_W = 3;
const CELL_H = 4.8;
// Eye centre on the ring, measured from the source image.
const EYE_X = 0.413;
const EYE_Y = 0.041;

/** The owner's ouroboros artwork, redrawn in characters. */
export function AsciiSerpent({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.src = serpentUrl;
    Promise.allSettled([
      image.decode(),
      document.fonts.load("700 12px 'JetBrains Mono Variable'", '#'),
    ]).then(([decoded]) => {
      const canvas = canvasRef.current;
      if (cancelled || !canvas || decoded.status === 'rejected') return;
      const style = getComputedStyle(canvas);
      const ink = style.getPropertyValue('--ice').trim();
      const shade = style.getPropertyValue('--sage').trim();
      const ember = style.getPropertyValue('--ember').trim();
      const eyeColumn = Math.floor(EYE_X * COLUMNS);
      const eyeRow = Math.floor(EYE_Y * ROWS);
      rasterize(canvas, {
        columns: COLUMNS,
        rows: ROWS,
        cellW: CELL_W,
        cellH: CELL_H,
        draw: (ctx, width, height) => ctx.drawImage(image, 0, 0, width, height),
        color: ({ column, row, coverage }) => {
          if (row === eyeRow && column === eyeColumn) return ember;
          // Lit from the upper left, like the planet.
          const lit = column / COLUMNS + row / ROWS < 1.05;
          return coverage > 0.45 && lit ? ink : shade;
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
