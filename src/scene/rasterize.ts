// Turns any drawing into characters: the drawing is sampled per cell and the share of
// the cell it covers picks the glyph. Used for section titles and the avatar serpent.

import { hash } from './noise';

const FAINT = '.:';
const MIDDLE = '-=+*';
const DENSE = '#%@';

export interface SampleOptions {
  columns: number;
  rows: number;
  /** Cell size in CSS pixels. */
  cellW: number;
  cellH: number;
  /** Paints the source on a canvas `width` × `height` units large; only alpha counts. */
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export interface RasterCell {
  column: number;
  row: number;
  /** Share of the cell the drawing covers, 0…1. */
  coverage: number;
  glyph: string;
}

export interface RasterOptions extends SampleOptions {
  /** CSS colour for a cell. */
  color: (cell: RasterCell) => string;
}

const SAMPLES = 6; // per cell, in each direction

/** The drawing as a list of filled cells. */
export function sampleCells({ columns, rows, cellW, cellH, draw }: SampleOptions) {
  const source = document.createElement('canvas');
  source.width = columns * SAMPLES;
  source.height = rows * SAMPLES;
  const ctx = source.getContext('2d', { willReadFrequently: true })!;
  // Draw in CSS pixels; cells aren't square, so each axis has its own scale.
  ctx.scale(SAMPLES / cellW, SAMPLES / cellH);
  draw(ctx, columns * cellW, rows * cellH);
  const { data } = ctx.getImageData(0, 0, source.width, source.height);

  const cells: RasterCell[] = [];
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
      const glyph = set[Math.floor(hash(column, row) * set.length)];
      cells.push({ column, row, coverage, glyph });
    }
  }
  return cells;
}

/** Sizes `canvas` for a grid and returns a context ready for `printCell`. */
export function prepareGrid(
  canvas: HTMLCanvasElement,
  { columns, rows, cellW, cellH }: Omit<SampleOptions, 'draw'>,
) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(columns * cellW * dpr);
  canvas.height = Math.round(rows * cellH * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.font = `700 ${cellW / 0.6}px 'JetBrains Mono Variable', 'Noto Sans Runic', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  return ctx;
}

export function printCell(
  ctx: CanvasRenderingContext2D,
  { column, row, coverage }: RasterCell,
  glyph: string,
  color: string,
  cellW: number,
  cellH: number,
) {
  ctx.fillStyle = color;
  // A tint behind the glyph closes the gaps, so shapes hold together when small.
  ctx.globalAlpha = coverage * 0.28;
  ctx.fillRect(column * cellW, row * cellH, cellW, cellH);
  ctx.globalAlpha = 1;
  ctx.fillText(glyph, (column + 0.5) * cellW, (row + 0.5) * cellH);
}

/** Samples a drawing and prints it straight away. */
export function rasterize(canvas: HTMLCanvasElement, options: RasterOptions) {
  const ctx = prepareGrid(canvas, options);
  for (const cell of sampleCells(options)) {
    printCell(ctx, cell, cell.glyph, options.color(cell), options.cellW, options.cellH);
  }
}
