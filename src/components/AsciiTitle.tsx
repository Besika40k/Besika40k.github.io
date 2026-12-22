import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/hooks/useMediaQuery';
import { prepareGrid, printCell, sampleCells } from '@/scene/rasterize';
import s from './AsciiTitle.module.scss';

const FONT = "'JetBrains Mono Variable', 'Noto Sans Georgian Variable', monospace";
const FONT_SIZE = 78;
const CELL_W = 4.5;
const CELL_H = 7;
const ROWS = 12;

const REVEAL_MS = 900;
const HEAT_RADIUS = 30; // px around the pointer
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛟ';

const randomRune = () => RUNES[Math.floor(Math.random() * RUNES.length)];

/**
 * Text built out of small characters, in any script the page fonts cover. It deciphers
 * itself from runes the first time it comes into view, and turns back into glowing runes
 * where the pointer passes.
 */
export function AsciiTitle({ text }: { text: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const font = `800 ${FONT_SIZE}px ${FONT}`;
    const abort = new AbortController();
    let observer: IntersectionObserver | null = null;
    let frame = 0;

    const setUp = () => {
      if (abort.signal.aborted) return;
      const measure = document.createElement('canvas').getContext('2d')!;
      measure.font = font;
      const css = getComputedStyle(canvas);
      const color = (name: string) => css.getPropertyValue(name).trim();
      const [bright, soft, hot] = [color('--ink'), color('--icon'), color('--ember')];

      const columns = Math.ceil(measure.measureText(text).width / CELL_W) + 1;
      const grid = { columns, rows: ROWS, cellW: CELL_W, cellH: CELL_H };
      canvas.style.aspectRatio = `${columns * CELL_W} / ${ROWS * CELL_H}`;
      const ctx = prepareGrid(canvas, grid);
      const cells = sampleCells({
        ...grid,
        draw: (source) => {
          source.font = font;
          source.fillText(text, 0, FONT_SIZE * 0.8);
        },
      });
      const heat = new Float32Array(cells.length);
      // Left to right, with some cells running late.
      const due = cells.map((cell) => (cell.column / columns) * 0.6 + Math.random() * 0.25);

      let started = 0;
      const draw = (now: number) => {
        frame = 0;
        const progress = prefersReducedMotion() ? 2 : (now - started) / REVEAL_MS;
        let busy = progress < 1;
        ctx.clearRect(0, 0, columns * CELL_W, ROWS * CELL_H);
        cells.forEach((cell, i) => {
          const age = progress - due[i];
          if (age < 0) return;
          heat[i] = heat[i] < 0.05 ? 0 : heat[i] * 0.94;
          if (heat[i]) busy = true;
          const rune = age < 0.15 || Math.random() < heat[i] * 0.8;
          const glyph = rune ? randomRune() : cell.glyph;
          const tint = age < 0.15 || heat[i] > 0.3 ? hot : cell.coverage > 0.6 ? bright : soft;
          printCell(ctx, cell, glyph, tint, CELL_W, CELL_H);
        });
        if (busy) wake();
      };
      const wake = () => {
        if (!frame) frame = requestAnimationFrame(draw);
      };

      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer!.disconnect();
        started = performance.now();
        wake();
      });
      observer.observe(canvas);

      canvas.addEventListener(
        'pointermove',
        (event) => {
          if (!started) return;
          const box = canvas.getBoundingClientRect();
          const scale = (columns * CELL_W) / box.width;
          const x = (event.clientX - box.left) * scale;
          const y = (event.clientY - box.top) * scale;
          cells.forEach((cell, i) => {
            const away = Math.hypot(
              (cell.column + 0.5) * CELL_W - x,
              (cell.row + 0.5) * CELL_H - y,
            );
            if (away < HEAT_RADIUS) heat[i] = Math.max(heat[i], 1 - away / HEAT_RADIUS);
          });
          wake();
        },
        { signal: abort.signal },
      );
    };

    // Without the real fonts the letters would be sampled from a fallback.
    Promise.allSettled([
      document.fonts.load(font, text),
      document.fonts.load(font, '#'),
      document.fonts.load("12px 'Noto Sans Runic'", RUNES),
    ]).then(setUp);

    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      observer?.disconnect();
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
