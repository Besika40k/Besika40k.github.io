// A small endless runner in the spirit of Chrome's offline dino game: Jörmungandr
// slithers along a dust lane, jumping asteroids and (later) dodging comets.
// Shapes are painted small and out of sight, then every cell of that picture becomes
// one character. Framework-free; the React wrapper only mounts it and passes labels.

import { RAMP } from '@/scene/glyphAtlas';
import { hash } from '@/scene/noise';

export interface RunnerLabels {
  start: string;
  over: string;
  retry: string;
  best: string;
}

const FONT = '"JetBrains Mono Variable", "Noto Sans Georgian Variable", monospace';
const BEST_KEY = 'serpent-runner-best';

// Physics, in CSS pixels and seconds.
const GRAVITY = 2300;
const JUMP_VELOCITY = 680;
const RELEASE_VELOCITY = 260; // letting go early cuts the jump short
const START_SPEED = 320;
const MAX_SPEED = 720;
const ACCELERATION = 7;
const COMETS_FROM_SCORE = 350;

const BODY_SEGMENTS = 16;
const SEGMENT_SPACING = 3.4;
const BODY_RADIUS = 6.2;
const TAIL_RADIUS = 1.6;

// Character grid, in CSS pixels, and how finely the picture under it is sampled.
const CELL_W = 4;
const CELL_H = 6;
const SAMPLES = 3;

const BODY = '#5f9694';
const BODY_LIT = '#d5ebe9';
const SADDLE = '#33605f';
const ROCK = ['#e2b9a4', '#a0705f', '#3f2a28']; // lit side to night side
const COMET = '#ffe2b0';
const COMET_TAIL = '230 126 34';

type Asteroid = { kind: 'asteroid'; x: number; w: number; h: number; seed: number };
type Comet = { kind: 'comet'; x: number; w: number; h: number; altitude: number };
type Obstacle = Asteroid | Comet;
type State = 'idle' | 'running' | 'over';

const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};

const saveBest = (value: number) => {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage blocked; the best score just won't persist.
  }
};

const random = (min: number, max: number) => min + Math.random() * (max - min);
const pad = (n: number) => String(Math.floor(n)).padStart(5, '0');

const isInteractive = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.closest('a, button, input, textarea, select, [contenteditable="true"]') !== null;

export function createSerpentRunner(canvas: HTMLCanvasElement, initialLabels: RunnerLabels) {
  const ctx = canvas.getContext('2d')!;
  // The hidden picture the characters are made from.
  const picture = document.createElement('canvas');
  const pic = picture.getContext('2d', { willReadFrequently: true })!;
  let labels = initialLabels;

  let width = 0;
  let height = 0;
  let state: State = 'idle';
  let best = readBest();
  let score = 0;
  let speed = START_SPEED;
  let nextSpawn = 0;
  let distance = 0;
  let obstacles: Obstacle[] = [];
  let phase = 0;
  let frame = 0;
  let last = 0;
  let visible = true;

  const player = { x: 64, altitude: 0, velocity: 0, holding: false };
  // Body as a follow-the-leader chain (screen x, altitude above ground), head first.
  let segments: { x: number; altitude: number }[] = [];
  const layBody = () => {
    segments = Array.from({ length: BODY_SEGMENTS }, (_, i) => ({
      x: player.x - i * SEGMENT_SPACING,
      altitude: 0,
    }));
  };
  layBody();
  const radius = (i: number) =>
    TAIL_RADIUS + (BODY_RADIUS - TAIL_RADIUS) * (1 - (i / (BODY_SEGMENTS - 1)) ** 1.5);

  // Kept on a row boundary, so the serpent sits right on the dust.
  const groundY = () => Math.floor((height - 22) / CELL_H) * CELL_H;

  const colours = () => {
    const css = getComputedStyle(canvas);
    const get = (name: string) => css.getPropertyValue(name).trim();
    return {
      title: get('--ink'),
      dust: get('--scroll-thumb'),
      text: get('--ink-muted'),
      eye: get('--ember'),
    };
  };

  // ── State changes
  const reset = () => {
    score = 0;
    distance = 0;
    speed = START_SPEED;
    nextSpawn = 380;
    obstacles = [];
    player.altitude = 0;
    player.velocity = 0;
    layBody();
  };

  const start = () => {
    reset();
    state = 'running';
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };

  const gameOver = () => {
    state = 'over';
    if (score > best) {
      best = Math.floor(score);
      saveBest(best);
    }
    cancelAnimationFrame(frame);
    draw();
  };

  const press = () => {
    if (state !== 'running') {
      start();
    }
    player.holding = true;
    if (player.altitude === 0) player.velocity = JUMP_VELOCITY;
  };

  const release = () => {
    player.holding = false;
    if (player.velocity > RELEASE_VELOCITY) player.velocity = RELEASE_VELOCITY;
  };

  // ── Simulation
  const spawn = () => {
    const cometsAllowed = score >= COMETS_FROM_SCORE;
    if (cometsAllowed && Math.random() < 0.3) {
      const altitude = [8, 36, 74][Math.floor(Math.random() * 3)];
      obstacles.push({ kind: 'comet', x: width + 20, w: 28, h: 14, altitude });
    } else {
      const count = Math.random() < 0.25 ? 2 : 1;
      let x = width + 10;
      for (let i = 0; i < count; i++) {
        const size = random(24, count > 1 ? 28 : 38);
        obstacles.push({ kind: 'asteroid', x, w: size, h: size, seed: Math.random() * 100 });
        x += size + 4;
      }
    }
    nextSpawn = distance + speed * random(0.85, 1.6) + 140;
  };

  const bodyPoints = () => {
    const ground = groundY();
    return segments.map((segment, i) => {
      const r = radius(i);
      // Travelling humps along the body while it slithers on the ground.
      const grounded = segment.altitude < 0.5;
      const hump = grounded && i > 1 ? Math.max(0, Math.sin(phase - i * 0.7)) * 3.4 : 0;
      return { x: segment.x, y: ground - segment.altitude - r - hump, r };
    });
  };

  const hits = (points: { x: number; y: number; r: number }[], o: Obstacle) => {
    if (o.kind === 'asteroid') {
      const reach = o.w / 2 - 2;
      const x = o.x + o.w / 2;
      const y = groundY() - o.h / 2;
      return points.some((p) => Math.hypot(p.x - x, p.y - y) < reach + p.r);
    }
    const inset = 2;
    const top = groundY() - o.altitude - o.h;
    const rect = { l: o.x + inset, r: o.x + o.w - inset, t: top + inset, b: top + o.h - inset };
    return points.some((p) => {
      const cx = Math.max(rect.l, Math.min(p.x, rect.r));
      const cy = Math.max(rect.t, Math.min(p.y, rect.b));
      return (p.x - cx) ** 2 + (p.y - cy) ** 2 < p.r * p.r;
    });
  };

  const update = (dt: number) => {
    speed = Math.min(MAX_SPEED, speed + ACCELERATION * dt);
    distance += speed * dt;
    score += (speed * dt) / 12;
    phase += dt * (speed / 28);

    // Jump physics
    if (player.altitude > 0 || player.velocity > 0) {
      player.velocity -= GRAVITY * dt;
      player.altitude = Math.max(0, player.altitude + player.velocity * dt);
      if (player.altitude === 0) player.velocity = 0;
    }
    // The head leads; every other segment drifts back with the ground and is pulled
    // to stay one spacing behind the segment ahead, so the body traces the jump arc.
    segments[0] = { x: player.x, altitude: player.altitude };
    for (let i = 1; i < segments.length; i++) {
      const ahead = segments[i - 1];
      const segment = segments[i];
      segment.x -= speed * dt;
      const dx = segment.x - ahead.x;
      const dy = segment.altitude - ahead.altitude;
      const length = Math.hypot(dx, dy) || 1;
      if (length > SEGMENT_SPACING) {
        segment.x = ahead.x + (dx / length) * SEGMENT_SPACING;
        segment.altitude = Math.max(0, ahead.altitude + (dy / length) * SEGMENT_SPACING);
      }
    }

    for (const o of obstacles) o.x -= speed * dt;
    obstacles = obstacles.filter((o) => o.x + o.w > -60);
    if (distance >= nextSpawn) spawn();

    const points = bodyPoints();
    // Only the front half collides: a trailing tail clipping a rock the head cleared feels unfair.
    const snout = { x: points[0].x + 8, y: points[0].y, r: 3.5 };
    const sample = [snout, points[0], points[2], points[4], points[7]];
    if (obstacles.some((o) => hits(sample, o))) gameOver();
  };

  // ── Drawing
  const paintSerpent = () => {
    const points = bodyPoints();
    pic.lineCap = 'round';
    // Tapered body from tail to neck, with dark saddles and a lit back.
    for (let i = points.length - 1; i > 0; i--) {
      const from = points[i];
      const to = points[i - 1];
      const size = from.r + to.r;
      pic.strokeStyle = i % 5 === 0 ? SADDLE : BODY;
      pic.lineWidth = size * 1.15;
      pic.beginPath();
      pic.moveTo(from.x, from.y);
      pic.lineTo(to.x, to.y);
      pic.stroke();
      if (i % 5 === 0) continue;
      pic.strokeStyle = BODY_LIT;
      pic.lineWidth = size * 0.4;
      pic.beginPath();
      pic.moveTo(from.x, from.y - size * 0.25);
      pic.lineTo(to.x, to.y - size * 0.25);
      pic.stroke();
    }
    // Wedge-shaped head with a pointed snout, tilted along the neck.
    const head = points[0];
    const neck = points[1];
    pic.save();
    pic.translate(head.x, head.y);
    pic.rotate(Math.atan2(head.y - neck.y, head.x - neck.x));
    pic.fillStyle = BODY_LIT;
    pic.beginPath();
    pic.moveTo(-5, -7.6);
    pic.quadraticCurveTo(9, -8, 17, 0.8);
    pic.quadraticCurveTo(8, 6.6, -5, 6.6);
    pic.closePath();
    pic.fill();
    pic.restore();
  };

  const paintAsteroid = (o: Asteroid) => {
    const size = o.w / 2;
    const x = o.x + size;
    const y = groundY() - size;
    const spin = o.seed - distance / 90; // rolls along
    const light = pic.createRadialGradient(
      x - size * 0.45,
      y - size * 0.5,
      size * 0.1,
      x,
      y,
      size * 1.1,
    );
    ROCK.forEach((color, i) => light.addColorStop([0, 0.5, 1][i], color));
    pic.fillStyle = light;
    pic.beginPath();
    for (let i = 0; i < 9; i++) {
      const angle = spin + (i / 9) * Math.PI * 2;
      const reach = size * (0.84 + 0.22 * hash(i, Math.floor(o.seed * 10)));
      pic.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    pic.closePath();
    pic.fill();
    // Craters turn with the rock.
    pic.fillStyle = ROCK[2];
    for (const [turn, out, r] of [
      [0.4, 0.45, 0.24],
      [2.7, 0.5, 0.17],
      [4.6, 0.35, 0.2],
    ]) {
      pic.beginPath();
      pic.arc(
        x + Math.cos(spin + turn) * size * out,
        y + Math.sin(spin + turn) * size * out,
        size * r,
        0,
        Math.PI * 2,
      );
      pic.fill();
    }
  };

  const paintComet = (o: Comet) => {
    const x = o.x + o.h / 2;
    const y = groundY() - o.altitude - o.h / 2;
    const end = o.x + o.w * 2;
    const glow = pic.createLinearGradient(x, 0, end, 0);
    glow.addColorStop(0, `rgb(${COMET_TAIL})`);
    glow.addColorStop(1, `rgb(${COMET_TAIL} / 0%)`);
    pic.fillStyle = glow;
    pic.beginPath(); // the tail streams behind and flickers
    pic.moveTo(x, y - o.h * 0.5);
    pic.lineTo(end, y - 5 + Math.sin(phase * 2) * 2);
    pic.lineTo(x, y + o.h * 0.5);
    pic.fill();
    pic.fillStyle = COMET;
    pic.beginPath();
    pic.arc(x, y, o.h / 2, 0, Math.PI * 2);
    pic.fill();
  };

  const cellFont = `700 ${CELL_W / 0.6}px ${FONT}`;

  /** Reads the hidden picture back and prints one character per cell. */
  const printPicture = () => {
    const { data, width: stride } = pic.getImageData(0, 0, picture.width, picture.height);
    const columns = picture.width / SAMPLES;
    const rows = picture.height / SAMPLES;
    ctx.font = cellFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        for (let i = 0; i < SAMPLES * SAMPLES; i++) {
          const y = row * SAMPLES + Math.floor(i / SAMPLES);
          const at = (y * stride + column * SAMPLES + (i % SAMPLES)) * 4;
          const alpha = data[at + 3];
          r += data[at] * alpha;
          g += data[at + 1] * alpha;
          b += data[at + 2] * alpha;
          a += alpha;
        }
        const coverage = a / (SAMPLES * SAMPLES * 255);
        if (coverage < 0.12) continue;
        r /= a;
        g /= a;
        b /= a;
        const light = (Math.max(r, g, b) / 255) * coverage;
        const x = column * CELL_W;
        const y = row * CELL_H;
        ctx.fillStyle = `rgb(${r | 0} ${g | 0} ${b | 0})`;
        ctx.globalAlpha = coverage * 0.25;
        ctx.fillRect(x, y, CELL_W, CELL_H);
        ctx.globalAlpha = 1;
        ctx.fillText(RAMP[Math.round(light * (RAMP.length - 1))], x + CELL_W / 2, y + CELL_H / 2);
      }
    }
  };

  const drawBackdrop = (c: ReturnType<typeof colours>) => {
    ctx.font = `500 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.dust;
    // Far stars slide past slowly.
    for (let i = 0; i < width / 16; i++) {
      const drift = distance * (0.03 + hash(i, 3) * 0.05);
      const x = (((hash(i, 1) * width - drift) % width) + width) % width;
      ctx.fillText(hash(i, 4) > 0.8 ? '+' : '·', x, 8 + hash(i, 2) * (groundY() - 30));
    }
    // The dust lane: a solid edge with grains thinning out below it.
    const step = 6;
    const first = Math.floor(distance / step);
    for (let i = 0; i <= width / step + 1; i++) {
      const x = i * step - (distance % step);
      const grain = hash(first + i, 9);
      ctx.fillText(grain > 0.85 ? '=' : '-', x, groundY() + 4);
      if (grain < 0.3) ctx.fillText(grain < 0.12 ? ':' : '.', x, groundY() + 11);
    }
  };

  const drawEye = (c: ReturnType<typeof colours>) => {
    const [head, neck] = bodyPoints();
    const tilt = Math.atan2(head.y - neck.y, head.x - neck.x);
    const x = head.x + Math.cos(tilt) * 5 + Math.sin(tilt) * 2.5;
    const y = head.y + Math.sin(tilt) * 5 - Math.cos(tilt) * 2.5;
    ctx.fillStyle = c.eye;
    ctx.fillRect(
      Math.floor(x / CELL_W) * CELL_W,
      Math.floor(y / CELL_H) * CELL_H + 1,
      CELL_W,
      CELL_H - 2,
    );
  };

  const drawText = (c: ReturnType<typeof colours>) => {
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = c.text;
    ctx.fillText(`${labels.best} ${pad(best)}   ${pad(score)}`, width - 14, 12);

    if (state === 'running') return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mid = groundY() / 2 + 6;
    if (state === 'over') {
      ctx.font = `600 20px ${FONT}`;
      ctx.fillStyle = c.title;
      ctx.fillText(labels.over, width / 2, mid - 12);
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = c.text;
      ctx.fillText(labels.retry, width / 2, mid + 12);
    } else {
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = c.text;
      ctx.fillText(labels.start, width / 2, mid);
    }
  };

  const draw = () => {
    if (!width || !height) return;
    const c = colours();
    ctx.clearRect(0, 0, width, height);

    drawBackdrop(c);
    pic.clearRect(0, 0, picture.width / pic.getTransform().a, height + CELL_H);
    for (const o of obstacles) {
      if (o.kind === 'asteroid') paintAsteroid(o);
      else paintComet(o);
    }
    paintSerpent();
    printPicture();
    drawEye(c);
    drawText(c);
  };

  function loop(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    if (state !== 'running') return;
    draw();
    frame = requestAnimationFrame(loop);
  }

  // ── Sizing
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    picture.width = Math.max(1, Math.ceil(width / CELL_W)) * SAMPLES;
    picture.height = Math.max(1, Math.ceil(height / CELL_H)) * SAMPLES;
    pic.setTransform(SAMPLES / CELL_W, 0, 0, SAMPLES / CELL_H, 0, 0);
    player.x = Math.min(72, width * 0.2);
    if (state !== 'running') layBody();
    draw();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  visibility.observe(canvas);

  // ── Input: Space / ↑ / W anywhere while the game is on screen, or tap/click the canvas.
  const isJumpKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w';
  const onKeyDown = (e: KeyboardEvent) => {
    if (!isJumpKey(e) || !visible || isInteractive(e.target)) return;
    e.preventDefault();
    if (!e.repeat) press();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (isJumpKey(e)) release();
  };
  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    press();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', release);

  // Redraw once the real font is in.
  document.fonts?.load(cellFont).then(draw, draw);

  return {
    setLabels(next: RunnerLabels) {
      labels = next;
      if (state !== 'running') draw();
    },
    destroy() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', release);
    },
  };
}
