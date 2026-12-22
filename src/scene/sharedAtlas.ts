import { SCENE_FONT, createGlyphAtlas, type GlyphAtlas } from './glyphAtlas';

// Small canvases on the page use the same few cell sizes, so they share atlases.
const atlases = new Map<string, GlyphAtlas>();

export interface CellGrid {
  atlas: GlyphAtlas;
  /** Cell size in device pixels. */
  cellW: number;
  cellH: number;
  dpr: number;
}

/** Cell size and glyph atlas for a canvas whose cells are about `cssWidth` px wide. */
export function cellGrid(cssWidth: number): CellGrid {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cellW = Math.max(4, Math.round(cssWidth * dpr));
  const cellH = Math.round(cellW * 1.55);
  const key = `${cellW}x${cellH}`;
  let atlas = atlases.get(key);
  if (!atlas) atlases.set(key, (atlas = createGlyphAtlas(cellW, cellH, cellW / 0.6)));
  return { atlas, cellW, cellH, dpr };
}

export const sceneFontReady = () => document.fonts.load(`500 14px ${SCENE_FONT}`, '#');

/** Copies one tile (see `tileCode`) to a cell. */
export function stamp(
  ctx: CanvasRenderingContext2D,
  { atlas, cellW, cellH }: CellGrid,
  code: number,
  column: number,
  row: number,
) {
  const tile = code - 1;
  ctx.drawImage(
    atlas.image,
    (tile % atlas.columns) * cellW,
    Math.floor(tile / atlas.columns) * cellH,
    cellW,
    cellH,
    column * cellW,
    row * cellH,
    cellW,
    cellH,
  );
}
