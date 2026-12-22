// Every glyph in every colour, drawn once to an offscreen canvas. The scene then copies
// tiles with drawImage, which is far cheaper than fillText for thousands of cells.

export const SCENE_FONT = "'JetBrains Mono Variable', 'Noto Sans Runic', monospace";

/** Light to dense: how much of the cell the glyph fills stands in for brightness. */
export const RAMP = '.·:-~=+*x#%@';
export const STAR_GLYPHS = '.·+*';
export const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᛃᛇᛉᛊᛏᛒᛗᛟ';
/** Star trails while travelling between worlds. */
export const STREAK = '|';
const GLYPHS = RAMP + RUNES + STREAK;

/** Brightness steps per material. */
export const SHADES = 5;

const SPACE = [6, 10, 17];

// The owner's palette, warm on the planet and cool on the serpent.
const MATERIALS = {
  cream: [246, 222, 184],
  gold: [232, 170, 88],
  ember: [230, 126, 34],
  rust: [158, 78, 40],
  rose: [184, 143, 136],
  rim: [104, 138, 160],
  scale: [128, 178, 176],
  saddle: [66, 112, 118],
  belly: [226, 240, 240],
  eye: [255, 150, 48],
  ocean: [62, 128, 158],
  land: [150, 172, 112],
  dust: [138, 163, 166],
  star: [214, 228, 240],
} as const;

export type Material = keyof typeof MATERIALS;
const materialNames = Object.keys(MATERIALS) as Material[];

/** Index of a material's darkest shade; add 0…SHADES-1 for the lighter ones. */
export const MATERIAL = Object.fromEntries(
  materialNames.map((name, i) => [name, i * SHADES]),
) as Record<Material, number>;

/** Cell value for a glyph and colour. 0 is reserved for an empty cell. */
export const tileCode = (color: number, glyph: number) => color * GLYPHS.length + glyph + 1;

export const glyphIndex = (glyph: string) => GLYPHS.indexOf(glyph);

export interface GlyphAtlas {
  image: HTMLCanvasElement;
  columns: number;
}

export function createGlyphAtlas(cellW: number, cellH: number, fontSize: number): GlyphAtlas {
  const image = document.createElement('canvas');
  const columns = GLYPHS.length;
  image.width = columns * cellW;
  image.height = materialNames.length * SHADES * cellH;

  const ctx = image.getContext('2d')!;
  ctx.font = `500 ${fontSize}px ${SCENE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText('#');
  const baseline = (cellH + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;

  materialNames.forEach((name, m) => {
    for (let shade = 0; shade < SHADES; shade++) {
      const strength = 0.3 + (0.7 * shade) / (SHADES - 1);
      const lift = shade === SHADES - 1 ? 0.22 : 0; // brightest step leans to white
      const rgb = MATERIALS[name].map((c, i) => {
        const lit = SPACE[i] + (c - SPACE[i]) * strength;
        return Math.round(lit + (255 - lit) * lift);
      });
      const y = (m * SHADES + shade) * cellH;
      const solid = name !== 'star' && name !== 'dust';

      for (let g = 0; g < columns; g++) {
        const x = g * cellW;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cellW, cellH);
        ctx.clip();
        if (solid) {
          // Faint tint behind the glyph, so bodies read as solid and seem to glow.
          ctx.fillStyle = `rgba(${rgb}, ${0.05 + shade * 0.035})`;
          ctx.fillRect(x, y, cellW, cellH);
        }
        ctx.fillStyle = `rgb(${rgb})`;
        ctx.fillText(GLYPHS[g], x + cellW / 2, y + baseline);
        ctx.restore();
      }
    }
  });

  return { image, columns };
}
