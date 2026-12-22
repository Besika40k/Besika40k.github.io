import { useEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from '@/hooks/useMediaQuery';
import { cellGrid, sceneFontReady, type CellGrid } from '@/scene/sharedAtlas';
import { HEAD_REACH, drawSpine } from '@/scene/spine';
import s from './JourneySection.module.scss';

const EYE_LINE = 0.55; // the head rests this far down the view
const PASSED = 'data-passed';

/**
 * Jörmungandr as the timeline's spine: he follows the reader down the list, and each
 * stop lights up as he reaches it.
 */
export function SpineSerpent({ listRef }: { listRef: RefObject<HTMLOListElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const list = listRef.current!;
    let grid: CellGrid | null = null;
    let height = 0;
    let head = 0;
    let frame = 0;
    let destroyed = false;

    const target = () => {
      const top = list.getBoundingClientRect().top;
      return Math.min(height, Math.max(0, window.innerHeight * EYE_LINE - top));
    };

    const light = () => {
      for (const stop of list.children) {
        if (!(stop instanceof HTMLLIElement)) continue;
        stop.toggleAttribute(PASSED, head > stop.offsetTop + 6);
      }
    };

    const step = () => {
      frame = 0;
      if (!grid) return;
      const goal = target();
      const before = head;
      const gap = goal - head;
      head = Math.abs(gap) < 0.6 || prefersReducedMotion() ? goal : head + gap * 0.13;
      if (head !== before) {
        drawSpine(
          canvas,
          grid,
          head,
          Math.min(before, head) - HEAD_REACH,
          Math.max(before, head) + 12,
        );
        light();
      }
      if (head !== goal) frame = requestAnimationFrame(step);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };

    const layout = () => {
      height = list.offsetHeight;
      grid = cellGrid(4);
      canvas.width = Math.round(canvas.clientWidth * grid.dpr);
      canvas.height = Math.round(height * grid.dpr);
      head = Math.min(head, height);
      drawSpine(canvas, grid, head, 0, height);
      light();
      wake();
    };

    const observer = new ResizeObserver(layout);
    sceneFontReady().finally(() => {
      if (!destroyed) observer.observe(list);
    });
    // Captures the panel's own scrolling as well as the page's.
    document.addEventListener('scroll', wake, { capture: true, passive: true });
    return () => {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('scroll', wake, { capture: true });
    };
  }, [listRef]);

  return <canvas ref={canvasRef} className={s.serpent} aria-hidden="true" />;
}
