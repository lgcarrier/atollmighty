import { WATER_LEVEL } from '../constants';
import type { IslandManager } from '../IslandManager';
import type { Shark } from '../types';
import type { Lighting } from './lighting';
import { clamp, Context, glow, line, noise, oval, polygon } from './paint';
import type { Viewport } from './viewport';

export function waveHeight(x: number, t: number) {
  return WATER_LEVEL + Math.sin(x * 0.024 - t * 2.8) * 4.1 + Math.sin(x * 0.067 + t * 1.35) * 1.3;
}

export function drawBackOcean(c: Context, view: Viewport, light: Lighting) {
  const { left, right } = view;
  c.fillStyle = light.color('#048fa0', '#143053', '#b25868');
  c.fillRect(left, WATER_LEVEL - 8, right - left, view.bottom - WATER_LEVEL + 8);
  c.fillStyle = light.color('#e4ffdf', '#71dadd', '#fff498');
  c.fillRect(left, WATER_LEVEL - 9, right - left, 2);
}

function fillSea(c: Context, view: Viewport, light: Lighting, ice: boolean) {
  const { color } = light;
  const { left, right, bottom } = view;
  const top = WATER_LEVEL - 7;
  const depth = Math.max(209, bottom - top);
  const g = c.createLinearGradient(0, top, 0, top + depth);
  g.addColorStop(
    0,
    ice ? color('#dcfbff', '#94ddec', '#ffd9bc') : color('#23ead2', '#3e9db5', '#fdb684') + '7b'
  );
  g.addColorStop(49 / depth, ice ? '#4cb5cf' : color('#019cae', '#176395', '#906797') + 'ba');
  g.addColorStop(94 / depth, ice ? '#2877af' : color('#00659f', '#133161', '#424284'));
  g.addColorStop(1, ice ? '#173660' : color('#103475', '#101137', '#262061'));
  c.lineTo(right, bottom);
  c.lineTo(left, bottom);
  c.closePath();
  c.fillStyle = g;
  c.fill();
}

export function paintIce(c: Context, view: Viewport, light: Lighting) {
  const { left, right, worldWidth } = view;
  const crest: number[][] = [];
  for (let x = left; x <= right + 8; x += 8) {
    crest.push([x, WATER_LEVEL - 5 + 1.5 * Math.sin(x * 0.048) + 0.6 * Math.sin(x * 0.11)]);
  }
  c.beginPath();
  for (const [x, y] of crest) c.lineTo(x, y);
  fillSea(c, view, light, true);
  c.save();
  c.clip();
  glow(c, worldWidth / 2, WATER_LEVEL - 5, 317, '#193b78', 0.6, 0.083);
  for (let i = 0; i < 26; i++) {
    const x = left + noise(i + 3) * (right - left),
      y = WATER_LEVEL - 5 + 64 * noise(i + 90);
    if (Math.abs(x - worldWidth / 2) < 250 && y > WATER_LEVEL + 24) continue;
    const span = 25 + 64 * noise(i + 5),
      angle = (noise(i + 1) - 0.5) * 0.83;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(i % 2 ? 1 : -1, 1);
    const h = 4 + noise(i + 11) * 17,
      q = span * (0.19 + 0.33 * noise(i + 65));
    polygon(c, '#ecfdff35', [
      0,
      0,
      q,
      -4,
      span * 0.7,
      -h,
      span * 0.82,
      -h,
      span * 0.75,
      -h + 3,
      q,
      1,
    ]);
    line(
      c,
      [
        [0, 0],
        [q, -4],
        [span * 0.7, -h],
        [span, -h + noise(i + 2) * 5],
      ],
      '#d9fcff99',
      1.45
    );
    if (i % 3)
      line(
        c,
        [
          [q, -4],
          [q + 6, 6],
          [q + 16, 10],
          [q + 32, 8],
        ],
        '#ebfaff91',
        0.85
      );
    c.restore();
  }
  c.restore();
  line(c, crest, '#b8feff', 5);
  line(
    c,
    crest.map(([x, y]) => [x, y + 7]),
    '#467da5',
    2
  );
}

// Group the ripples into eight paths with staggered motion. The shapes
// themselves are stable until the viewport changes.
export function ripplePaths(view: Viewport) {
  const groups = Array.from({ length: 8 }, () => new Path2D());
  for (let i = 0; i < 180; i++) {
    const x = view.left + noise(i * 7) * (view.right - view.left);
    const y =
      WATER_LEVEL + 8 + Math.pow(noise(i + 26), 1.8) * Math.min(315, view.bottom - WATER_LEVEL);
    const radius = 3 + 25 * noise(i + 78);
    const path = groups[(i % 4) + (y > WATER_LEVEL + 50 ? 4 : 0)];
    path.moveTo(x + radius, y);
    path.ellipse(x, y, radius, 1.5 * noise(i + 9) + 0.4, 0, 0, Math.PI * 2);
  }
  return groups;
}

function reflections(
  c: Context,
  view: Viewport,
  light: Lighting,
  sharks: Shark[],
  t: number,
  ripples: Path2D[]
) {
  const { color, sun } = light;
  for (let i = 0; i < ripples.length; i++) {
    c.save();
    c.translate(Math.sin(t * 0.9 + i) * 9, 0);
    c.fillStyle = i % 4 ? '#ddfff9' : '#083962';
    c.globalAlpha = (i < 4 ? 0.22 : 0.04) * (0.7 + 0.3 * Math.sin(t * 2 + 2 * i));
    c.fill(ripples[i]);
    c.restore();
  }
  const shine = color('#fffad2', '#b9fbff', '#fff485');
  glow(c, sun.x, WATER_LEVEL + 2, 98, shine, 0.25, 0.44);
  for (let k = 0; k < 48; k++) {
    const y = WATER_LEVEL + 4 + 2.19 * k,
      x = sun.x + (noise(k) - 0.5) * (72 + k * 1.6) + 6 * Math.sin(k + t * 1.4);
    const nearShark = sharks.some(
      (shark) => Math.abs(shark.x - x) < 59 && Math.abs(shark.y - y) < 18
    );
    oval(
      c,
      x,
      y,
      3 + (1 + Math.sin(t * 1.8 + k * 8)) * 19,
      1.5,
      shine,
      (nearShark ? 0.16 : 0.84) * (1 - k / 48)
    );
  }
  for (let k = 0; k < 23; k++) {
    const x = 60 + noise(k + 32) * (view.worldWidth - 120),
      y = WATER_LEVEL + 6 + 64 * noise(k * 2);
    const alpha = Math.pow(0.5 + 0.5 * Math.sin(k * 18 + t * 2.1), 4);
    if (alpha < 0.05) continue;
    oval(c, x, y, 5, 0.95, '#fffada', alpha);
    oval(c, x, y, 0.95, 5, '#fffada', alpha);
  }
}

export function drawWaves(
  c: Context,
  view: Viewport,
  light: Lighting,
  island: IslandManager,
  sharks: Shark[],
  ripples: Path2D[]
) {
  const { left, right, worldWidth } = view;
  const t = island.waveTime;
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  for (let x = left; x <= right + 8; x += 8) c.lineTo(x, waveHeight(x, t));
  c.strokeStyle = light.color('#d3fff9', '#8dcefb', '#ffe2b0');
  c.lineWidth = 3.2;
  c.stroke();
  fillSea(c, view, light, false);
  c.save();
  c.clip();
  reflections(c, view, light, sharks, t, ripples);
  c.restore();

  const foam = light.color('#fffce5', '#a9dff5', '#fff5d9');
  for (const side of [-1, 1])
    for (let i = 0; i < 16; i++) {
      const x = worldWidth * 0.5 + side * ((light.volcano ? 277 : 253) + noise(i) * 66);
      oval(
        c,
        x,
        waveHeight(x, t) + Math.sin(t * 2 + i) * 1.3,
        1 + noise(i + 6) * 8,
        1.7 + noise(i + 4) * 1.6,
        foam,
        0.95
      );
    }

  c.restore();
}

// Both renderers share the full-width warning and the real hazard timer.
export function drawCharge(c: Context, view: Viewport, island: IslandManager, reduced: boolean) {
  if (island.oceanElectrifiedTimer <= 0) return;
  const { left, right } = view;
  const t = island.waveTime;
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const tick = reduced ? 0 : Math.floor(t * 19);
  c.strokeStyle = '#fef594';
  c.lineWidth = 2.5;
  for (let x = left; x < right; x += 48) {
    c.globalAlpha = 0.45 + 0.55 * clamp(1 - Math.abs(x - island.oceanStrikeX) / 235);
    c.beginPath();
    for (let px = x; px <= x + 48; px += 8) {
      c.lineTo(px, waveHeight(px, t) + (noise(px + tick) - 0.5) * 9);
    }
    c.stroke();
  }
  c.restore();
}
