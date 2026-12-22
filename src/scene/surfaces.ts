// What a world is made of. A surface function gives the material and brightness at any
// longitude/latitude; the big scene and the small project planets share these.

import { MATERIAL } from './glyphAtlas';
import { hash, noise } from './noise';

export type WorldKind = 'giant' | 'living' | 'star' | 'rock' | 'ice';

export interface World {
  kind: WorldKind;
  /** Different seeds give different planets of the same kind. */
  seed: number;
}

export interface Texel {
  material: number;
  shade: number;
  /** Shines on the night side, like a city. */
  glow: boolean;
}

const BANDS = [
  MATERIAL.rust,
  MATERIAL.gold,
  MATERIAL.cream,
  MATERIAL.ember,
  MATERIAL.gold,
  MATERIAL.rose,
  MATERIAL.cream,
  MATERIAL.gold,
  MATERIAL.rust,
  MATERIAL.ember,
  MATERIAL.cream,
  MATERIAL.gold,
  MATERIAL.rose,
  MATERIAL.rust,
];

const clamp = (v: number, min = 0, max = 1) => (v < min ? min : v > max ? max : v);

/** Gas giant: cloud bands torn by swirls. */
function giant(lon: number, lat: number, seed: number, out: Texel) {
  const y = lat + seed * 7;
  const swirl = noise(lon * 9, y * 14, 9) - 0.5;
  const curl = noise(lon * 28 + swirl * 2, y * 40, 28) - 0.5;
  const streak = noise(lon * 14, y * 90, 14) - 0.5;
  const at = clamp(lat + swirl * 0.05 + curl * 0.022, 0, 0.999) * BANDS.length;
  const edge = Math.abs(at - Math.floor(at) - 0.5) * 2;
  out.material = BANDS[(Math.floor(at) + seed * 5) % BANDS.length];
  out.shade = 1 - edge ** 6 * 0.35 + streak * 0.42 + curl * 0.25;
}

/** Nudges a point sideways, so the noise grid never shows as blocks. */
function warp(lon: number, y: number, amount: number): [number, number] {
  return [
    lon + (noise(lon * 13, y * 9 + 20, 13) - 0.5) * amount,
    y + (noise(lon * 11, y * 9 + 70, 11) - 0.5) * amount * 1.6,
  ];
}

/** Inhabited world: seas, continents, clouds, and city lights after dark. */
function living(lon: number, lat: number, seed: number, out: Texel) {
  const [u, v] = warp(lon, lat + seed * 11, 0.09);
  const height =
    noise(u * 5, v * 3.4, 5) * 0.55 +
    noise(u * 13, v * 9, 13) * 0.29 +
    noise(u * 34, v * 24, 34) * 0.16;
  // Clouds stretch along the lines of latitude.
  const cloud = noise(u * 9, v * 16 + 40, 9) * 0.62 + noise(u * 27, v * 48 + 40, 27) * 0.38;
  const pole = Math.abs(lat - 0.5) * 2 + (height - 0.5) * 0.35;
  if (cloud > 0.67 || pole > 0.94) {
    out.material = MATERIAL.belly;
    out.shade = 0.75 + cloud * 0.35;
  } else if (height > 0.53) {
    out.material = height > 0.69 ? MATERIAL.gold : MATERIAL.land;
    out.shade = 0.7 + (height - 0.53) * 1.8;
    out.glow = noise(lon * 90, lat * 60, 90) > 0.66;
  } else {
    out.material = MATERIAL.ocean;
    out.shade = 0.5 + height * 0.8;
  }
}

/** Star: a boiling surface with the odd dark spot. */
function star(lon: number, lat: number, seed: number, out: Texel) {
  const [u, v] = warp(lon, lat + seed * 5, 0.05);
  const boil =
    noise(u * 40, v * 26, 40) * 0.45 +
    noise(u * 84, v * 56, 84) * 0.35 +
    noise(u * 12, v * 8, 12) * 0.2;
  const spot = noise(u * 14, v * 12 + 9, 14) + Math.abs(lat - 0.5) * 0.5;
  out.material =
    spot < 0.14
      ? MATERIAL.rust
      : boil < 0.4
        ? MATERIAL.ember
        : boil < 0.62
          ? MATERIAL.gold
          : MATERIAL.cream;
  out.shade = 0.6 + boil * 0.62;
}

/** Bare rock: craters with a bright rim and a dark floor. */
function rock(lon: number, lat: number, seed: number, out: Texel) {
  const y = lat + seed * 3;
  const grain = noise(lon * 34, y * 26, 34);
  out.material = noise(lon * 6, y * 5, 6) > 0.52 ? MATERIAL.rose : MATERIAL.rust;
  out.shade = 0.6 + grain * 0.45;
  for (const across of [7, 15]) {
    const down = across * 0.55;
    const cx = Math.floor(lon * across);
    const cy = Math.floor(y * down);
    for (let i = 0; i < 9; i++) {
      const gx = cx + (i % 3) - 1;
      const gy = cy + Math.floor(i / 3) - 1;
      const wrapped = ((gx % across) + across) % across;
      if (hash(wrapped, gy + across) < 0.35) continue;
      const dx = lon * across - gx - 0.25 - hash(wrapped + 3, gy) * 0.5;
      const dy = y * down - gy - 0.25 - hash(wrapped, gy + 9) * 0.5;
      const reach = Math.hypot(dx, dy) / (0.2 + hash(wrapped + 5, gy + 5) * 0.22);
      if (reach < 0.78) out.shade *= 0.5;
      else if (reach < 1.05) {
        out.shade = 1.1;
        out.material = MATERIAL.cream;
      }
    }
  }
}

/** Ice: a pale shell split by long cracks. */
function ice(lon: number, lat: number, seed: number, out: Texel) {
  const y = lat + seed * 9;
  const bend = noise(lon * 6, y * 6, 6);
  const ridge = 1 - Math.abs(noise(lon * 9 + bend, y * 12 + bend * 3, 9) * 2 - 1);
  const fine = 1 - Math.abs(noise(lon * 24, y * 26 + bend * 5, 24) * 2 - 1);
  const crack = ridge > 0.9 || fine > 0.95;
  out.material = crack ? MATERIAL.rust : bend > 0.55 ? MATERIAL.belly : MATERIAL.rim;
  out.shade = crack ? 0.7 : 0.75 + bend * 0.35;
}

const SURFACES = { giant, living, star, rock, ice };

/** Fills `out` for a point; `lon` and `lat` run 0…1. */
export function sampleSurface(world: World, lon: number, lat: number, out: Texel) {
  out.glow = false;
  SURFACES[world.kind](lon, lat, world.seed, out);
}
