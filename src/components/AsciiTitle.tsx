import { useEffect, useRef } from 'react';
import { rasterize } from '@/scene/rasterize';
import s from './AsciiTitle.module.scss';

const FONT = "'JetBrains Mono Variable', 'Noto Sans Georgian Variable', monospace";
const FONT_SIZE = 78;
const CELL_W = 4.5;
const CELL_H = 7;
const ROWS = 12;

/** Text built out of small characters. Works for any script the page fonts cover. */
export function AsciiTitle({ text }: { text: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const font = `800 ${FONT_SIZE}px ${FONT}`;
    // Without the real fonts the letters would be sampled from a fallback.
    Promise.allSettled([document.fonts.load(font, text), document.fonts.load(font, '#')]).then(
      () => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const measure = document.createElement('canvas').getContext('2d')!;
        measure.font = font;
        const ink = getComputedStyle(canvas);
        const bright = ink.getPropertyValue('--ink').trim();
        const soft = ink.getPropertyValue('--icon').trim();
        const columns = Math.ceil(measure.measureText(text).width / CELL_W) + 1;
        canvas.style.aspectRatio = `${columns * CELL_W} / ${ROWS * CELL_H}`;
        rasterize(canvas, {
          columns,
          rows: ROWS,
          cellW: CELL_W,
          cellH: CELL_H,
          draw: (ctx) => {
            ctx.font = font;
            ctx.fillText(text, 0, FONT_SIZE * 0.8);
          },
          color: (_column, _row, coverage) => (coverage > 0.6 ? bright : soft),
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <>
      <span className="visually-hidden">{text}</span>
      <canvas
        ref={canvasRef}
        className={s.title}
        style={{ height: ROWS * CELL_H }}
        aria-hidden="true"
      />
    </>
  );
}
