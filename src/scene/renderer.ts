// The space scene: a banded planet with Jörmungandr as its ring, on a field of stars.
// Everything lives on one character grid. Each frame works out a glyph and colour per
// cell, then repaints only the cells that changed. Framework-free, like the mini-game.
//
// World units: the planet's radius is 1, x points right, y up and z towards the viewer.

import {
  MATERIAL,
  RAMP,
  RUNES,
  SCENE_FONT,
  SHADES,
  STAR_GLYPHS,
  STREAK,
  createGlyphAtlas,
  glyphIndex,
  tileCode,
  type GlyphAtlas,
} from './glyphAtlas';
import { hash, noise } from './noise';
import { sampleSurface, type Texel, type World } from './surfaces';
import { SECTION_WORLD, currentWorld, onTravel, worldKey } from './worlds';

const TAU = Math.PI * 2;
const FRAME_MS = 1000 / 30;
const MAX_DPR = 2;
const MAX_COLUMNS = 280; // very wide screens get bigger cells instead of more of them

// How the ring (and the planet's equator) leans.
const TILT = 0.42; // 0 = seen edge-on, 1 = seen from straight above
const ROLL = 0.3;
const LIGHT = normalize([-0.62, 0.5, 0.6]);

const BAKE_MS = 4; // per frame, while a new world is prepared
const TRAVEL_SECONDS = 1.5; // from one world to the next

const PLANET_SPEED = 0.07; // radians per second
const SERPENT_SPEED = 0.055;
const SERPENT_START = -1.75; // head just left of front centre

const RING = 1.74; // radius of the serpent's loop
const BODY_LENGTH = TAU * RING * 1.012; // slightly over a full turn: the tail is in the mouth

// Serpent outline: [distance behind the snout, half-width, half-height].
const OUTLINE = [
  [0, 0.06, 0.04],
  [0.05, 0.105, 0.07],
  [0.24, 0.15, 0.115],
  [0.44, 0.25, 0.155],
  [0.6, 0.225, 0.15],
  [0.86, 0.13, 0.12],
  [2, 0.19, 0.175],
  [5, 0.195, 0.18],
  [7.6, 0.14, 0.135],
  [9.3, 0.07, 0.07],
  [10.5, 0.03, 0.03],
  [BODY_LENGTH, 0.012, 0.012],
];

const MAP_W = 512;
const MAP_H = 192;

type Vec = [number, number, number];

function normalize([x, y, z]: Vec): Vec {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (v: number, min = 0, max = 1) => (v < min ? min : v > max ? max : v);
const fract = (v: number) => v - Math.floor(v);

function roll([x, y, z]: Vec): Vec {
  const c = Math.cos(ROLL);
  const s = Math.sin(ROLL);
  return [x * c - y * s, x * s + y * c, z];
}

// Ring plane: AXIS is its normal, U and V span it.
const RISE = Math.sqrt(1 - TILT * TILT);
const AXIS = roll([0, RISE, TILT]);
const U = roll([1, 0, 0]);
const V = roll([0, TILT, -RISE]);

interface WorldMap {
  tone: Uint8Array;
  shade: Float32Array;
  glow: Uint8Array;
  /** Lights itself instead of being lit from outside. */
  burning: boolean;
  /** Rows baked so far; the map is ready at MAP_H. */
  rows: number;
}

const texel: Texel = { material: 0, shade: 0, glow: false };

/**
 * Bakes a world's surface into its longitude × latitude map until `budget` ms run out.
 * A whole map takes up to 100 ms, so doing it in one go would stall scrolling.
 */
function bake(world: World, map: WorldMap, budget: number) {
  const start = performance.now();
  while (map.rows < MAP_H && performance.now() - start < budget) {
    const y = map.rows++;
    for (let x = 0; x < MAP_W; x++) {
      sampleSurface(world, x / MAP_W, y / MAP_H, texel);
      const i = y * MAP_W + x;
      map.tone[i] = texel.material;
      map.shade[i] = texel.shade;
      map.glow[i] = texel.glow ? 1 : 0;
    }
  }
}

function outlineAt(distance: number): [number, number] {
  let i = 1;
  while (i < OUTLINE.length - 1 && OUTLINE[i][0] < distance) i++;
  const [d0, w0, h0] = OUTLINE[i - 1];
  const [d1, w1, h1] = OUTLINE[i];
  const t = clamp((distance - d0) / (d1 - d0));
  return [w0 + (w1 - w0) * t, h0 + (h1 - h0) * t];
}

/** Planet centre and radius in CSS pixels. */
export interface Placement {
  x: number;
  y: number;
  radius: number;
}

/** Runs the scene on `canvas`. `place` positions the planet for the canvas size. */
export function createAsciiScene(
  canvas: HTMLCanvasElement,
  place: (width: number, height: number) => Placement,
) {
  const ctx = canvas.getContext('2d')!;

  const maps = new Map<string, WorldMap>();
  const mapOf = (world: World) => {
    const key = worldKey(world);
    let map = maps.get(key);
    if (!map) {
      map = {
        tone: new Uint8Array(MAP_W * MAP_H),
        shade: new Float32Array(MAP_W * MAP_H),
        glow: new Uint8Array(MAP_W * MAP_H),
        burning: world.kind === 'star',
        rows: 0,
      };
      maps.set(key, map);
    }
    return map;
  };
  let goal = currentWorld();
  let map = mapOf(goal);
  bake(goal, map, Infinity);
  // Travelling: `next` replaces `map` cell by cell as `progress` runs 0…1.
  let next: WorldMap | null = null;
  let progress = 0;
  let burn = map.burning ? 1 : 0; // how much of the light comes from the world itself

  const dense = RAMP.length - 1;
  const eyeGlyph = glyphIndex('@');

  let atlas: GlyphAtlas | null = null;
  let columns = 0;
  let rows = 0;
  let cellW = 0; // device pixels
  let cellH = 0;
  let radius = 0; // planet radius, device pixels
  let originX = 0;
  let originY = 0;

  let cells = new Uint16Array(0);
  let painted = new Uint16Array(0);
  let depth = new Float32Array(0);
  let planetDepth = new Float32Array(0);

  // Cells whose geometry never changes, worked out once per resize.
  let stars: { cell: number; glyph: number; level: number; phase: number; rate: number }[] = [];
  let planet = { cell: new Uint32Array(0), row: new Uint32Array(0) };
  let planetLon = new Float32Array(0);
  let planetLight = new Float32Array(0);
  let planetRim = new Float32Array(0);
  let planetSweep = new Float32Array(0); // when the change reaches each cell
  let corona: { cell: number; angle: number; out: number }[] = [];
  let dust: { cell: number; angle: number; ring: number; light: number }[] = [];

  // Serpent samples: rings of points along the body.
  let slices: { at: number; w: number; h: number }[] = [];
  let around: { cos: number; sin: number; turn: number }[] = [];

  let time = 0;
  let last = 0;
  let frame = 0;
  let onScreen = true;
  let destroyed = false;

  const put = (cell: number, material: number, light: number) => {
    const l = clamp(light);
    const shade = Math.min(SHADES - 1, Math.floor(l * SHADES));
    cells[cell] = tileCode(material + shade, Math.round(l * dense));
  };

  /** Fraction of sunlight reaching a point that may sit in the planet's shadow. */
  const sunlight = (x: number, y: number, z: number) => {
    const along = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
    if (along > 0) return 1;
    const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
    return clamp((off - 0.94) / 0.12, 0.12, 1);
  };

  function layout() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const cssCell = Math.max(box.width < 700 ? 4.5 : 7, box.width / MAX_COLUMNS);
    cellW = Math.max(4, Math.round(cssCell * dpr));
    cellH = Math.round(cellW * 1.55);
    columns = Math.ceil((box.width * dpr) / cellW);
    rows = Math.ceil((box.height * dpr) / cellH);
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    atlas = createGlyphAtlas(cellW, cellH, cellW / 0.6);

    const placement = place(box.width, box.height);
    radius = placement.radius * dpr;
    originX = placement.x * dpr;
    originY = placement.y * dpr;

    const count = columns * rows;
    cells = new Uint16Array(count);
    painted = new Uint16Array(count);
    depth = new Float32Array(count);
    planetDepth = new Float32Array(count).fill(-Infinity);

    const body: {
      cell: number;
      row: number;
      lon: number;
      light: number;
      rim: number;
      sweep: number;
    }[] = [];
    corona = [];
    stars = [];
    dust = [];

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const cell = row * columns + column;
        const x = ((column + 0.5) * cellW - originX) / radius;
        const y = -((row + 0.5) * cellH - originY) / radius;
        const flat = x * x + y * y;

        if (flat < 1) {
          const p: Vec = [x, y, Math.sqrt(1 - flat)];
          planetDepth[cell] = p[2];
          const lat = dot(p, AXIS);
          const lit = dot(p, LIGHT);
          // The serpent's shadow: follow the light back to the ring plane.
          const reach = -lat / dot(LIGHT, AXIS);
          let shadow = 1;
          if (reach > 0) {
            const q = p.map((c, i) => c + LIGHT[i] * reach) as Vec;
            const miss = Math.abs(Math.hypot(...q) - RING);
            shadow = 0.3 + 0.7 * clamp((miss - 0.12) / 0.09);
          }
          body.push({
            cell,
            row: Math.min(MAP_H - 1, Math.floor(((lat + 1) / 2) * MAP_H)),
            lon: Math.atan2(dot(p, V), dot(p, U)) / TAU + 1,
            light: clamp(lit * 1.1 + 0.1) ** 0.8 * shadow,
            rim: clamp((flat - 0.86) / 0.14) * clamp(0.75 - lit),
            sweep: 0.05 + (x + 1) * 0.36 + hash(column, row + 3) * 0.18,
          });
        } else if (flat < 2.6) {
          corona.push({ cell, angle: Math.atan2(y, x) / TAU + 1, out: Math.sqrt(flat) - 1 });
        }

        // Thin dust lanes either side of the serpent, in the same plane.
        const z = -(x * AXIS[0] + y * AXIS[1]) / AXIS[2];
        const reach = Math.hypot(x, y, z);
        const inner = reach > 1.22 && reach < 1.44;
        const outer = reach > 2.08 && reach < 2.36;
        if ((inner || outer) && z > planetDepth[cell]) {
          const p: Vec = [x, y, z];
          dust.push({
            cell,
            angle: Math.atan2(dot(p, V), dot(p, U)) / TAU + 1,
            ring: Math.floor(reach * 46),
            light: sunlight(x, y, z) * (inner ? 0.62 : 0.42),
          });
        }

        // Stars gather in a loose diagonal band.
        const px = (column * cellW) / cellH;
        const lane = Math.exp(-(((px * 0.42 + row - rows * 1.02) / (rows * 0.3)) ** 2));
        const cloud = noise(px * 0.09, row * 0.09);
        if (hash(column + 7, row + 31) < 0.007 + lane * cloud * 0.05) {
          const pick = hash(column + 91, row + 17);
          const glyph =
            pick > 0.975
              ? RUNES[Math.floor(hash(column, row + 5) * RUNES.length)]
              : STAR_GLYPHS[Math.floor(pick ** 2.6 * STAR_GLYPHS.length)];
          stars.push({
            cell,
            glyph: glyphIndex(glyph),
            level: 0.6 + hash(column + 3, row + 77) * 3.2,
            phase: hash(column + 11, row + 13) * TAU,
            rate: 0.3 + hash(column + 23, row + 41) * 1.3,
          });
        }
      }
    }

    planet = {
      cell: Uint32Array.from(body, (b) => b.cell),
      row: Uint32Array.from(body, (b) => b.row),
    };
    planetLon = Float32Array.from(body, (b) => b.lon);
    planetLight = Float32Array.from(body, (b) => b.light);
    planetRim = Float32Array.from(body, (b) => b.rim);
    planetSweep = Float32Array.from(body, (b) => b.sweep);

    // Sample the body a little finer than one cell, so no gaps show.
    const step = (cellW / radius) * 0.62;
    const sliceCount = Math.ceil(BODY_LENGTH / step);
    slices = Array.from({ length: sliceCount + 1 }, (_, i) => {
      const at = (i / sliceCount) * BODY_LENGTH;
      const [w, h] = outlineAt(at);
      return { at, w, h };
    });
    const aroundCount = Math.ceil((TAU * 0.22) / step);
    around = Array.from({ length: aroundCount }, (_, i) => {
      const angle = (i / aroundCount) * TAU;
      return { cos: Math.cos(angle), sin: Math.sin(angle), turn: i / aroundCount };
    });
  }

  function drawStars() {
    // While travelling, stars stretch into streaks.
    const rush = next ? Math.sin(Math.PI * clamp(progress)) : 0;
    for (const star of stars) {
      const level = star.level + Math.sin(time * star.rate + star.phase) * 0.9;
      if (level < 0) continue;
      const shade = Math.min(SHADES - 1, Math.floor(level));
      const length = Math.round(rush * (1 + star.level * 1.7));
      for (let i = length; i > 0; i--) {
        const cell = star.cell + i * columns;
        if (cell >= cells.length) continue;
        cells[cell] = tileCode(MATERIAL.star + Math.max(0, shade - (i >> 1)), glyphIndex(STREAK));
      }
      cells[star.cell] = tileCode(
        MATERIAL.star + shade,
        length > 1 ? glyphIndex(STREAK) : star.glyph,
      );
    }
  }

  function drawPlanet() {
    const spin = (time * PLANET_SPEED) / TAU;
    for (let i = 0; i < planet.cell.length; i++) {
      const cell = planet.cell[i];
      let world = map;
      if (next) {
        const passed = progress - planetSweep[i];
        if (passed > 0) world = next;
        // The change burns across the disc as a bright front.
        if (Math.abs(passed) < 0.035) {
          put(cell, MATERIAL.eye, 1 - Math.abs(passed) * 14);
          continue;
        }
      }
      const u = Math.floor(fract(planetLon[i] - spin) * MAP_W);
      const texel = planet.row[i] * MAP_W + u;
      if (world.burning) {
        put(cell, world.tone[texel], world.shade[texel] * (0.6 + 0.45 * planetDepth[cell]));
        continue;
      }
      const light = planetLight[i] * world.shade[texel];
      const rim = planetRim[i];
      if (world.glow[texel] && planetLight[i] < 0.16) put(cell, MATERIAL.gold, 0.72);
      else if (rim * 0.75 > light) put(cell, MATERIAL.rim, rim * 0.75);
      else put(cell, world.tone[texel], light * 0.95);
    }
  }

  /** Flames licking outwards from a star. */
  function drawCorona() {
    if (burn < 0.02) return;
    for (const { cell, angle, out } of corona) {
      const fade = (1 - out / 0.62) ** 2.6;
      const lick = noise(angle * 26, out * 6 - time * 0.8, 26);
      const heat = fade * (0.25 + lick * 0.95) * burn;
      if (heat < 0.1) continue;
      put(cell, heat > 0.55 ? MATERIAL.gold : heat > 0.25 ? MATERIAL.ember : MATERIAL.rust, heat);
    }
  }

  function drawDust() {
    const spin = (time * SERPENT_SPEED * 1.6) / TAU;
    for (const speck of dust) {
      const around = Math.floor(fract(speck.angle - spin) * 420);
      const grain = hash(around, speck.ring);
      const lane = hash(speck.ring, 5);
      if (grain > 0.16 + lane * 0.5) continue;
      const light = speck.light + (0.6 - speck.light) * burn;
      put(speck.cell, MATERIAL.dust, light * (0.3 + grain));
    }
  }

  function drawSerpent() {
    const head = SERPENT_START + time * SERPENT_SPEED;
    const scaleX = radius / cellW;
    const scaleY = radius / cellH;
    const offsetX = originX / cellW;
    const offsetY = originY / cellH;

    for (const { at, w, h } of slices) {
      // The body follows the head round the ring with a slow sideways wave.
      const angle = head - at / RING;
      const calm = clamp((at - 0.3) / 1.2) * clamp((BODY_LENGTH - at) / 1.2);
      const reach = RING + Math.sin(angle * 9 - time * 0.7) * 0.035 * calm;
      const lift = Math.sin(angle * 5 + time * 0.5) * 0.03 * calm;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const outX = U[0] * c + V[0] * s;
      const outY = U[1] * c + V[1] * s;
      const outZ = U[2] * c + V[2] * s;
      const midX = outX * reach + AXIS[0] * lift;
      const midY = outY * reach + AXIS[1] * lift;
      const midZ = outZ * reach + AXIS[2] * lift;
      const shaded = sunlight(midX, midY, midZ);
      const sun = shaded + (1 - shaded) * burn;
      const isHead = at < 0.72;

      for (const { cos, sin, turn } of around) {
        const nw = cos / w;
        const nh = sin / h;
        const size = 1 / Math.sqrt(nw * nw + nh * nh);
        const nz = (outZ * nw + AXIS[2] * nh) * size;
        if (nz <= 0) continue; // faces away

        const x = midX + outX * w * cos + AXIS[0] * h * sin;
        const y = midY + outY * w * cos + AXIS[1] * h * sin;
        const z = midZ + outZ * w * cos + AXIS[2] * h * sin;
        const column = Math.floor(x * scaleX + offsetX);
        const row = Math.floor(offsetY - y * scaleY);
        if (column < 0 || column >= columns || row < 0 || row >= rows) continue;
        const cell = row * columns + column;
        if (z <= depth[cell]) continue;
        depth[cell] = z;

        const nx = (outX * nw + AXIS[0] * nh) * size;
        const ny = (outY * nw + AXIS[1] * nh) * size;
        const facing = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        let light = 0.3 + clamp(facing) * 0.76;
        // Mirror-like glint where the normal sits halfway between light and viewer.
        const half = (facing + nz) / 1.789;
        light += clamp(half) ** 22 * 0.35;
        if (burn > 0) {
          // Lit from the star inside the ring: the near side falls into silhouette.
          const inward = -(nx * x + ny * y + nz * z) / Math.sqrt(x * x + y * y + z * z);
          light += (0.2 + clamp(inward + 0.25) * 0.9 - light) * burn;
        }

        // Overlapping diamond scales, darkest along their edges.
        const along = at / 0.13;
        const across = turn * 9;
        const edge = Math.abs(fract(along + across) - 0.5) + Math.abs(fract(along - across) - 0.5);
        if (at > 0.45) light *= 0.62 + 0.5 * clamp(1.25 - edge * 1.1);

        let material = MATERIAL.scale;
        if (sin < -0.45) material = MATERIAL.belly;
        else if (!isHead) {
          // Dark saddles down the back.
          const saddle = Math.abs(fract(at / 0.52) - 0.5) * 2 + Math.abs(cos) * 0.75;
          // A dark collar sets the head apart from the body.
          if (saddle < 0.8 || at < 1) {
            material = MATERIAL.saddle;
            light *= 0.7;
          }
        } else {
          light += 0.12;
          // Mouth line along the jaw, and a brow ridge above the eye.
          if (at < 0.52 && sin < 0.02 && sin > -0.34) light *= 0.15;
          if (sin > 0.86) material = MATERIAL.saddle;
        }
        put(cell, material, light * sun);
      }
    }

    // Eyes: a point on either side of the head, lit from within.
    const angle = head - 0.27 / RING;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (const side of [-1, 1]) {
      const reach = RING + side * 0.115;
      const x = (U[0] * c + V[0] * s) * reach + AXIS[0] * 0.105;
      const y = (U[1] * c + V[1] * s) * reach + AXIS[1] * 0.105;
      const z = (U[2] * c + V[2] * s) * reach + AXIS[2] * 0.105;
      const column = Math.floor(x * scaleX + offsetX);
      const row = Math.floor(offsetY - y * scaleY);
      const wide = scaleX > 40 ? 1 : 0;
      for (let i = 0; i <= wide; i++) {
        if (column + i < 0 || column + i >= columns || row < 0 || row >= rows) continue;
        const cell = row * columns + column + i;
        if (z + 0.03 < depth[cell]) continue;
        cells[cell] = tileCode(MATERIAL.eye + SHADES - 1, eyeGlyph);
      }
    }
  }

  function paint() {
    if (!atlas) return;
    for (let cell = 0; cell < cells.length; cell++) {
      const code = cells[cell];
      if (code === painted[cell]) continue;
      painted[cell] = code;
      const x = (cell % columns) * cellW;
      const y = Math.floor(cell / columns) * cellH;
      ctx.clearRect(x, y, cellW, cellH);
      if (!code) continue;
      const tile = code - 1;
      ctx.drawImage(
        atlas.image,
        (tile % atlas.columns) * cellW,
        Math.floor(tile / atlas.columns) * cellH,
        cellW,
        cellH,
        x,
        y,
        cellW,
        cellH,
      );
    }
  }

  function render() {
    cells.fill(0);
    depth.set(planetDepth);
    drawStars();
    drawCorona();
    drawPlanet();
    drawDust();
    drawSerpent();
    paint();
  }

  /** Bakes the world we're heading for, then the other sections' worlds ahead of time. */
  function prepare() {
    const isRaw = (world: World) => mapOf(world).rows < MAP_H;
    const raw = isRaw(goal) ? goal : Object.values(SECTION_WORLD).find(isRaw);
    if (raw) bake(raw, mapOf(raw), BAKE_MS);
  }

  function travel(dt: number) {
    if (!next) {
      const target = mapOf(goal);
      if (target === map || target.rows < MAP_H) return;
      next = target;
    }
    progress += dt / TRAVEL_SECONDS;
    const from = map.burning ? 1 : 0;
    burn = from + ((next.burning ? 1 : 0) - from) * clamp(progress);
    if (progress < 1) return;
    map = next;
    next = null;
    progress = 0;
  }

  const stopListening = onTravel((world) => {
    goal = world;
  });

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 2) return;
    last = now;
    const dt = Math.min(elapsed, 100) / 1000; // no jump after the tab was hidden
    time += dt;
    prepare();
    travel(dt);
    render();
  }

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const resume = () => {
    if (destroyed || frame || !onScreen || document.hidden || !atlas) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(() => {
    layout();
    if (atlas) render();
    resume();
  });
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) resume();
    else stop();
  });
  const onVisibility = () => (document.hidden ? stop() : resume());

  // The atlas needs the real fonts, or it would be drawn with a fallback.
  Promise.allSettled([
    document.fonts.load(`500 14px ${SCENE_FONT}`, RAMP),
    document.fonts.load(`500 14px ${SCENE_FONT}`, RUNES),
  ]).then(() => {
    if (destroyed) return;
    resizeObserver.observe(canvas);
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
  });

  return {
    destroy() {
      destroyed = true;
      stop();
      stopListening();
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
