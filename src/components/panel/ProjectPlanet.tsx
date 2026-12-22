import { useEffect, useRef } from 'react';
import type { Project } from '@/data/types';
import { cellGrid, sceneFontReady, type CellGrid } from '@/scene/sharedAtlas';
import { drawSmallPlanet } from '@/scene/smallPlanet';
import { projectWorld } from '@/scene/worlds';
import s from './ProjectCard.module.scss';

const FRAME_MS = 1000 / 18;
const TURN_SECONDS = 26;

interface ProjectPlanetProps {
  project: Project;
  /** Turn while true; otherwise hold still. */
  spinning: boolean;
}

/** The project's own planet, rising over the top of its card. */
export function ProjectPlanet({ project, spinning }: ProjectPlanetProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spin = useRef(0.1);
  const redraw = useRef(() => {});

  useEffect(() => {
    const canvas = canvasRef.current!;
    const world = projectWorld(project);
    let grid: CellGrid | null = null;
    let destroyed = false;

    redraw.current = () => {
      if (!grid || !canvas.width) return;
      const width = canvas.clientWidth;
      const planet = {
        world,
        x: width - 112,
        y: world.kind === 'giant' ? 72 : 104,
        radius: world.kind === 'giant' ? 52 : 86,
      };
      drawSmallPlanet(canvas, grid, planet, spin.current);
    };
    const observer = new ResizeObserver(() => {
      grid = cellGrid(4);
      canvas.width = Math.round(canvas.clientWidth * grid.dpr);
      canvas.height = Math.round(canvas.clientHeight * grid.dpr);
      redraw.current();
    });
    sceneFontReady().finally(() => {
      if (!destroyed) observer.observe(canvas);
    });
    return () => {
      destroyed = true;
      observer.disconnect();
    };
  }, [project]);

  useEffect(() => {
    if (!spinning) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function turn(now) {
      frame = requestAnimationFrame(turn);
      if (now - last < FRAME_MS) return;
      spin.current -= Math.min(now - last, 100) / 1000 / TURN_SECONDS;
      last = now;
      redraw.current();
    });
    return () => cancelAnimationFrame(frame);
  }, [spinning]);

  return <canvas ref={canvasRef} className={s.planet} aria-hidden="true" />;
}
