// The timeline's serpent: a body winding down the page, drawn on the character grid.
// Its path is fixed; only how far it has travelled changes.

import { MATERIAL, RAMP, SHADES, glyphIndex, tileCode } from './glyphAtlas';
import { stamp, type CellGrid } from './sharedAtlas';

const WAVE = 46; // CSS px per radian-ish bend: larger is lazier
const SWING = 8;
const HALF_WIDTH = 10;
const TAIL = 150; // length of the taper at the top
const HEAD = 40;

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const bend = (y: number) => Math.sin(y / WAVE) * SWING;

/** Repaints rows between `from` and `to` (CSS px) with the head at `head`. */
export function drawSpine(
  canvas: HTMLCanvasElement,
  grid: CellGrid,
  head: number,
  from: number,
  to: number,
) {
  const ctx = canvas.getContext('2d')!;
  const { cellW, cellH, dpr } = grid;
  const columns = Math.ceil(canvas.width / cellW);
  const center = canvas.width / dpr / 2;
  const first = Math.max(0, Math.floor((from * dpr) / cellH));
  const last = Math.min(Math.ceil(canvas.height / cellH), Math.ceil((to * dpr) / cellH));
  ctx.clearRect(0, first * cellH, canvas.width, (last - first) * cellH);

  for (let row = first; row < last; row++) {
    const y = ((row + 0.5) * cellH) / dpr;
    const middle = center + bend(y);
    const behind = head - y; // distance behind the snout

    if (behind < 0) {
      // The way ahead, as a dotted trajectory.
      if (row % 2 === 0) {
        const column = Math.floor((middle * dpr) / cellW);
        stamp(ctx, grid, tileCode(MATERIAL.dust + 2, glyphIndex('·')), column, row);
      }
      continue;
    }

    let half = HALF_WIDTH * clamp(0.12 + y / TAIL);
    // Wedge head, then a narrow neck.
    if (behind < HEAD) {
      const t = behind / HEAD;
      half = t < 0.6 ? 4 + (t / 0.6) * 11 : 15 - ((t - 0.6) / 0.4) * 7.5;
    } else if (behind < HEAD * 2) half *= 0.75 + 0.25 * ((behind - HEAD) / HEAD);

    for (let column = 0; column < columns; column++) {
      const across = (((column + 0.5) * cellW) / dpr - middle) / half;
      if (Math.abs(across) > 1) continue;
      // Lit from the left, like everything else here.
      const normal = Math.sqrt(1 - across * across);
      let light = 0.26 + clamp(normal * 0.72 - across * 0.5) * 0.74;
      let material = MATERIAL.scale;
      if (behind < HEAD) {
        light += 0.16;
        if (Math.abs(across) < 0.2 && behind > HEAD * 0.35) material = MATERIAL.saddle;
      } else {
        // Diamond saddles down the back, and a pale edge of belly.
        const saddle = Math.abs(((y / 44) % 1) - 0.5) * 2 + Math.abs(across) * 0.9;
        if (saddle < 0.85) {
          material = MATERIAL.saddle;
          light *= 0.8;
        } else if (across < -0.72) material = MATERIAL.belly;
      }
      const shade = Math.min(SHADES - 1, Math.floor(clamp(light) * SHADES));
      const glyph = Math.round(clamp(light) * (RAMP.length - 1));
      stamp(ctx, grid, tileCode(material + shade, glyph), column, row);
    }
  }

  // Eyes, either side of the wedge.
  const eyeRow = Math.floor(((head - HEAD * 0.42) * dpr) / cellH);
  if (head > HEAD && eyeRow >= first && eyeRow < last) {
    const middle = center + bend(head - HEAD * 0.42);
    for (const side of [-1, 1]) {
      const column = Math.floor(((middle + side * 8) * dpr) / cellW);
      stamp(ctx, grid, tileCode(MATERIAL.eye + SHADES - 1, glyphIndex('@')), column, eyeRow);
    }
  }
}

/** How far around the head a move can change rows. */
export const HEAD_REACH = HEAD * 2 + 12;
