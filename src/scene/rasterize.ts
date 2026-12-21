// Turns any drawing into characters: the drawing is sampled per cell and the share of
// the cell it covers picks the glyph. Used for section titles and the avatar serpent.

import { hash } from './noise';

const FAINT = '.:';
const MIDDLE = '-=+*';
const DENSE = '#%@';

export interface RasterOptions {
  columns: number;
  rows: number;
  /** Cell size in CSS pixels. */
  cellW: number;
  cellH: number;
  /** Paints the source on a canvas `width` × `height` units large; only alpha counts. */
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  /** CSS colour for a cell; coverage runs 0…1. */
  color: (column: number, row: number, coverage: number) => string;
}

const SAMPLES = 6; // per cell, in each direction

export function rasterize(canvas: HTMLCanvasElement, options: RasterOptions) {
  const { columns, rows, cellW, cellH, draw, color } = options;
  const source = document.createElement('canvas');
  source.width = columns * SAMPLES;
  source.height = rows * SAMPLES;
  const sourceCtx = source.getContext('2d', { willReadFrequently: true })!;
  // Draw in CSS pixels; cells aren't square, so each axis has its own scale.
  sourceCtx.scale(SAMPLES / cellW, SAMPLES / cellH);
  draw(sourceCtx, columns * cellW, rows * cellH);
  const { data } = sourceCtx.getImageData(0, 0, source.width, source.height);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(columns * cellW * dpr);
  canvas.height = Math.round(rows * cellH * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.font = `700 ${cellW / 0.6}px 'JetBrains Mono Variable', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let sum = 0;
      for (let y = 0; y < SAMPLES; y++) {
        for (let x = 0; x < SAMPLES; x++) {
          const px = (row * SAMPLES + y) * source.width + column * SAMPLES + x;
          sum += data[px * 4 + 3];
        }
      }
      const coverage = sum / (SAMPLES * SAMPLES * 255);
      if (coverage < 0.08) continue;
      const set = coverage < 0.3 ? FAINT : coverage < 0.68 ? MIDDLE : DENSE;
      ctx.fillStyle = color(column, row, coverage);
      // A tint behind the glyph closes the gaps, so shapes hold together when small.
      ctx.globalAlpha = coverage * 0.28;
      ctx.fillRect(column * cellW, row * cellH, cellW, cellH);
      ctx.globalAlpha = 1;
      ctx.fillText(
        set[Math.floor(hash(column, row) * set.length)],
        (column + 0.5) * cellW,
        (row + 0.5) * cellH,
      );
    }
  }
}
