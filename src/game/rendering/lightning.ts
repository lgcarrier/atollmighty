import type { LightningBolt } from '../types';
import { Context, glow, noise, oval, polygon } from './paint';

// Paths are relative to the first point so resizing can translate an active bolt.
function boltPaths(bolt: LightningBolt) {
  const points = bolt.points;
  const src = points[0],
    dst = points[points.length - 1];
  const seed = src.x + dst.y;
  const distance = Math.hypot(dst.x - src.x, dst.y - src.y);
  const channel = new Path2D();
  const forks = new Path2D();
  const nodes = [{ x: 0, y: 0 }];
  channel.moveTo(0, 0);
  for (let i = 1; i < points.length; i++) {
    const p = points[i],
      last = points[i - 1];
    const weight = i === points.length - 1 ? 0 : Math.sin((Math.PI * i) / (points.length - 1));
    const x = (last.x + p.x) * 0.5 - src.x + (noise(i * 4 + seed) - 0.5) * weight * 30;
    const y = (last.y + p.y) * 0.5 - src.y + 4 * (noise(i + seed) - 0.5);
    const nextX =
      p.x - src.x + (noise(seed + i * 11) - 0.5) * weight * Math.min(64, distance * 0.12);
    channel.lineTo(x, y);
    channel.lineTo(nextX, p.y - src.y);
    nodes.push({ x, y }, { x: nextX, y: p.y - src.y });
  }
  for (const k of [3, 6, 10, 13, 16]) {
    if (!nodes[k]) continue;
    const { x, y } = nodes[k];
    if (y > dst.y - src.y - 79) continue;
    const reach = (k % 2 ? 1 : -1) * Math.min(1, distance / 400) * (0.6 + 0.56 * noise(k + seed));
    forks.moveTo(x, y);
    forks.lineTo(x + reach * 25, y + 8);
    forks.lineTo(x + reach * 31, y + 31);
    forks.lineTo(x + reach * 54, y + 35);
    forks.lineTo(x + reach * 49, y + 45);
    forks.lineTo(x + reach * (58 + 25 * noise(k * 2 + seed)), y + 71);
  }
  return { channel, forks, nodes, seed };
}

const paths = new WeakMap<LightningBolt, ReturnType<typeof boltPaths>>();
const strokes = [
  [43, '#667fff21'],
  [22, '#39cdff46'],
  [11, '#1376de90'],
  [7, '#87fcff'],
  [3.8, '#ffffff'],
] as const;

export function drawLightning(c: Context, bolt: LightningBolt, reduced: boolean) {
  let cached = paths.get(bolt);
  if (!cached) {
    cached = boltPaths(bolt);
    paths.set(bolt, cached);
  }
  const { channel, forks, nodes, seed } = cached;
  const src = bolt.points[0],
    dst = nodes[nodes.length - 1];
  const water = bolt.surface === 'water';
  const fade = bolt.life / bolt.maxLife;
  c.save();
  c.translate(src.x, src.y);
  c.globalAlpha = fade;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (!reduced) {
    glow(c, 0, 0, 146, '#c7f9ff', 0.52);
    glow(c, dst.x, dst.y, 173, '#89ddff', water ? 0.31 : 0.67);
    glow(c, dst.x, dst.y, 117, '#74edff', water ? 0.61 : 0.89, 0.16);
  }
  for (const [width, color] of strokes) {
    if (reduced && width > 11) continue;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(channel);
    c.lineWidth = width * 0.3;
    c.stroke(forks);
  }
  if (!reduced) {
    for (const k of [3, 10, 15]) {
      if (nodes[k]) glow(c, nodes[k].x, nodes[k].y, 42, '#90fcff', 0.62);
    }
    glow(c, dst.x, dst.y, 49, '#fffef0', 0.87, 0.6);
  }
  c.translate(dst.x, dst.y);
  const scale = reduced ? 0.55 : 0.76 + fade * 0.24;
  c.scale(scale, scale);
  for (let i = 0; i < 14; i++) {
    const a = i * 0.22,
      r = 12 + noise(i * 2 + seed) * (water ? 40 : 23);
    polygon(c, i % 3 ? '#ffffff' : '#51d6ff', [
      0,
      -7,
      Math.cos(a) * r,
      -Math.sin(a) * r,
      Math.cos(a + 0.5) * 9,
      -Math.sin(a + 0.5) * 8,
    ]);
  }
  oval(c, 0, 0, 24, 6, '#ffffff');
  c.restore();
}
