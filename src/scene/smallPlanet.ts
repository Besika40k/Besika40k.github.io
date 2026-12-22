// A project's planet: the same surfaces as the big scene, on a small canvas.

import { MATERIAL, RAMP, SHADES, STAR_GLYPHS, glyphIndex, tileCode } from './glyphAtlas';
import { hash } from './noise';
import { stamp, type CellGrid } from './sharedAtlas';
import { sampleSurface, type Texel, type World } from './surfaces';

const TAU = Math.PI * 2;
const LEAN = 0.32;
const LEAN_COS = Math.cos(LEAN);
const LEAN_SIN = Math.sin(LEAN);
const LIGHT = [-0.68, 0.45, 0.58];
const RING_TILT = 0.24;

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const texel: Texel = { material: 0, shade: 0, glow: false };

const code = (material: number, light: number) => {
  const l = clamp(light);
  return tileCode(
    material + Math.min(SHADES - 1, Math.floor(l * SHADES)),
    Math.round(l * (RAMP.length - 1)),
  );
};

export interface SmallPlanet {
  world: World;
  /** Planet centre and radius in CSS pixels. */
  x: number;
  y: number;
  radius: number;
}

export function drawSmallPlanet(
  canvas: HTMLCanvasElement,
  grid: CellGrid,
  { world, x: centerX, y: centerY, radius }: SmallPlanet,
  spin: number,
) {
  const ctx = canvas.getContext('2d')!;
  const { cellW, cellH, dpr } = grid;
  const columns = Math.ceil(canvas.width / cellW);
  const rows = Math.ceil(canvas.height / cellH);
  const ringed = world.kind === 'giant';
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const px = ((column + 0.5) * cellW) / dpr - centerX;
      const py = centerY - ((row + 0.5) * cellH) / dpr;
      const x = px / radius;
      const y = py / radius;
      // Along and across the leaning axis.
      const u = x * LEAN_COS + y * LEAN_SIN;
      const v = -x * LEAN_SIN + y * LEAN_COS;
      const flat = x * x + y * y;

      if (ringed) {
        const reach = Math.hypot(u, v / RING_TILT);
        const lane = Math.floor(reach * 14);
        if (reach > 1.3 && reach < 1.95 && hash(lane, 7) > 0.25 && (flat > 1 || v < 0)) {
          const shadow = flat > 1 && x > 0.2 && v > 0 ? 0.35 : 1;
          stamp(
            ctx,
            grid,
            code(MATERIAL.cream, (0.4 + hash(lane, 3) * 0.35) * shadow),
            column,
            row,
          );
          continue;
        }
      }
      if (flat < 1) {
        const z = Math.sqrt(1 - flat);
        const turn = Math.atan2(u, z) / TAU + spin + 1;
        sampleSurface(world, turn - Math.floor(turn), (v + 1) / 2, texel);
        const lit = clamp(x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2] + 0.12);
        const rim = clamp((flat - 0.84) / 0.16) * 0.5;
        const light = lit ** 0.8 * texel.shade;
        if (texel.glow && lit < 0.14) stamp(ctx, grid, code(MATERIAL.gold, 0.75), column, row);
        else if (rim > light) stamp(ctx, grid, code(MATERIAL.rim, rim), column, row);
        else stamp(ctx, grid, code(texel.material, light), column, row);
        continue;
      }
      const seed = world.seed * 97;
      if (hash(column + seed, row) < 0.022) {
        const pick = hash(column, row + seed);
        const glyph = glyphIndex(STAR_GLYPHS[Math.floor(pick * pick * STAR_GLYPHS.length)]);
        stamp(ctx, grid, tileCode(MATERIAL.star + Math.floor(pick * 4), glyph), column, row);
      }
    }
  }
}
