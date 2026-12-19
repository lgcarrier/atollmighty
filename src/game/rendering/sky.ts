import type { Star } from '../types';
import type { Lighting } from './lighting';
import { clamp, Context, noise, gradient, line, oval, polygon, glow } from './paint';
import type { Viewport } from './viewport';

export function paintSky(c: Context, view: Viewport, light: Lighting) {
  const { worldWidth, left, right, top } = view;
  const { night, sun, color, volcano } = light;
  let colors = [
    color(volcano ? '#483d6b' : '#1286cd', '#100f3e', '#563782'),
    color(volcano ? '#d26f60' : '#56d4ef', '#293670', '#f8726e'),
    color(volcano ? '#ffdc91' : '#fff6cb', '#257798', '#ffdf80'),
  ];
  if (sun.heatwave) colors = ['#be3046', '#ff7d32', '#fff7ab'];
  c.fillStyle = gradient(c, Math.min(-20, top), 554, colors);
  c.fillRect(left, top, right - left, 580 - top);
  const haze = color('#fffbd0', '#7bb2ff', '#ffdc85');
  glow(c, sun.x, sun.y, 330, haze, 0.37 - 0.15 * night);
  glow(c, sun.x, sun.y, 113, haze, 0.52 - 0.3 * night);
  const rays = gradient(c, 140, 540, ['#fff9cc00', '#fff9cc', '#fff9cc00']);
  c.save();
  c.globalAlpha = 0.095 * (1 - night);
  for (const [i, a] of [
    [0.1, 0.2],
    [0.43, 0.15],
    [0.66, 0.06],
    [1.03, 0.26],
    [-0.57, 0.23],
    [-0.22, 0.13],
  ]) {
    polygon(c, rays, [sun.x, sun.y - 9, sun.x + i * 560, 570, sun.x + (i + a) * 560, 570]);
  }
  c.restore();
  // Non-interactive cloud banks carry no dark linework.
  for (let i = 0; i < 16; i++) {
    const x = left + noise(i + 12) * (right - left),
      y = 360 + noise(i + 32) * 160;
    const s = 42 + noise(i) * 108,
      tint = color('#fffde8', '#8678c8', '#ffda97');
    c.save();
    c.globalAlpha = 0.14 + 0.22 * noise(i + 1);
    c.beginPath();
    c.moveTo(x - s, y);
    for (let k = 0; k < 5; k++) {
      const ox = x - s + s * 0.4 * k,
        h = s * (0.11 + noise(k + 9 * i) * 0.35);
      c.quadraticCurveTo(ox + s * 0.17, y - h, ox + s * 0.4, y - (k === 4 ? 0 : 7));
    }
    c.fillStyle = gradient(c, y - 36, y, [tint, tint + '16']);
    c.fill();
    c.restore();
  }
  // Wind-swept streaks above the headlands.
  const streak = color('#fffdf3', '#b5a6ff', '#ffe794');
  for (let i = 0; i < 33; i++)
    oval(
      c,
      noise(i + 28) * worldWidth,
      240 + 280 * noise(i + 13),
      8 + 58 * noise(i),
      0.6 + 2 * noise(i + 1),
      streak,
      0.2 - 0.13 * night
    );
  for (let side = 0; side < 2; side++) {
    c.save();
    c.translate(side ? right : left, 552);
    c.scale(side ? -1 : 1, 1);
    const peak = side ? 102 : 79;
    const tone = color(volcano ? '#ae6571' : '#5cbacc', '#345985', '#cb6c74');
    c.fillStyle = gradient(c, -peak, 0, [tone, color('#b6e2d1', '#427799', '#ffb072')]);
    c.beginPath();
    c.moveTo(0, -47);
    c.quadraticCurveTo(55, -43, 85, -13);
    c.lineTo(118, -35);
    c.lineTo(139, -38);
    c.lineTo(171, -peak);
    c.quadraticCurveTo(181, -peak - 8, 208, -peak + 19);
    c.lineTo(223, -peak + 24);
    c.quadraticCurveTo(247, -33, 315, -27);
    c.lineTo(385, 0);
    c.lineTo(0, 0);
    c.fill();
    polygon(c, tone + '99', [
      171,
      -peak,
      158,
      -30,
      198,
      -52,
      218,
      -34,
      265,
      -22,
      234,
      -50,
      211,
      -peak + 20,
    ]);
    polygon(
      c,
      color(volcano ? '#8e5264' : '#34899b', '#183762', '#945270'),
      [0, 0, 0, -46, 40, -41, 71, -24, 90, -23, 106, -13, 143, -19, 173, -9, 203, -12, 243, 0]
    );
    // Two tiny palm silhouettes on the headland.
    for (const [x, y, a] of [
      [58, -29, 1],
      [43, -35, 0.68],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(a, a);
      const col = color(volcano ? '#8e5264' : '#34899b', '#183762', '#945270');
      line(
        c,
        [
          [0, 0],
          [1, -23],
          [7, -43],
        ],
        col,
        3.1
      );
      for (let k = 0; k < 7; k++) {
        c.save();
        c.translate(7, -42);
        c.rotate(-3.6 + k * 0.71);
        polygon(c, col, [0, 0, 9, -4, 16, -2, 24, 3, 16, 1, 10, 1]);
        c.restore();
      }
      c.restore();
    }
    c.restore();
  }
}

export function drawStarsAndGulls(
  c: Context,
  worldWidth: number,
  light: Lighting,
  stars: Star[],
  t: number
) {
  const { night, color } = light;
  if (night > 0.24)
    for (const s of stars) {
      const x = s.x * worldWidth,
        y = s.y * 650,
        alpha = clamp((night - 0.24) * 1.5) * (0.78 + 0.22 * Math.sin(t * 2 + s.phase));
      const size = s.size * 0.65;
      oval(c, x, y, size, size, '#fff4c0', alpha);
      if (s.size > 2.97) {
        glow(c, x, y, 16, '#9ddfff', 0.5 * alpha);
        oval(c, x, y, 0.8, 6, '#fffede', alpha);
        oval(c, x, y, 5, 0.65, '#fffede', alpha);
      }
    }
  for (const [a, y, s] of [
    [0.75, 313, 1],
    [0.77, 329, 0.65],
    [0.795, 304, 0.82],
  ]) {
    const x = worldWidth * a + 5 * Math.sin(t * 0.35 + y);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.strokeStyle = color('#347690', '#6186a2', '#934255');
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-9, -4);
    c.quadraticCurveTo(-2, -5, 0, 0);
    c.quadraticCurveTo(2, -6, 10, -6);
    c.stroke();
    c.restore();
  }
}
