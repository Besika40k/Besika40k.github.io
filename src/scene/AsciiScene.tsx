import { useEffect, useRef } from 'react';
import { createAsciiScene, type Placement } from './renderer';
import s from './AsciiScene.module.scss';

const WIDE = 1000; // $bp-wide

/** Where the planet sits so that the page leaves it in view. */
function place(width: number, height: number): Placement {
  // Two columns: right of the text, running off the edge.
  if (width >= WIDE) {
    return { x: width * 0.95, y: height * 0.54, radius: Math.min(height * 0.38, width * 0.25) };
  }
  // Stacked: in the see-through top of the profile card, beside the avatar.
  return { x: width * 0.8, y: 195, radius: Math.min(width * 0.215, 92) };
}

/** Full-screen decorative backdrop: planet, serpent ring and stars. */
export default function AsciiScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = createAsciiScene(canvasRef.current!, place);
    return () => scene.destroy();
  }, []);

  return (
    <div className={s.scene} aria-hidden="true">
      <canvas ref={canvasRef} className={s.canvas} />
    </div>
  );
}
