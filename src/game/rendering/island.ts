import type { IslandManager } from '../IslandManager';
import type { PalmTree } from '../types';
import { getTerrainHeight, getVolcanoCrater } from '../physics';
import { WATER_LEVEL } from '../constants';
import type { Lighting } from './lighting';
import { Context, noise, gradient, line, oval, polygon, glow } from './paint';

export function paintCone(c: Context, centerX: number, light: Lighting) {
  const crater = getVolcanoCrater(centerX);
  c.save();
  c.translate(crater.x, crater.y);
  const base = WATER_LEVEL - 12 - crater.y;
  c.beginPath();
  c.moveTo(-240, base);
  c.quadraticCurveTo(-115, 360 - crater.y, -crater.radiusX, 0);
  c.lineTo(crater.radiusX, 0);
  c.quadraticCurveTo(115, 360 - crater.y, 240, base);
  c.closePath();
  c.strokeStyle = '#27172b';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#38293d';
  c.fill();
  c.clip();
  for (let i = 0; i < 13; i++) {
    const offset = i - 6,
      start = offset * 10,
      foot = offset * 42;
    const shade = ['#5c3d4b', '#79515a', '#413247', '#593c48', '#342a43', '#2d233d'][
      Math.floor(noise(i) * 6)
    ];
    polygon(c, shade, [
      start - 7,
      2,
      start + 8,
      3,
      offset * 21,
      108 + 14 * noise(i),
      foot + 40,
      293,
      foot - 40,
      290,
      offset * 24 - 5,
      159,
      offset * 18 - 7,
      106,
    ]);
    polygon(c, '#cc787132', [
      start - 6,
      8,
      start + 3,
      10,
      offset * 17 + 8,
      74,
      offset * 24 + 1,
      148,
    ]);
    polygon(c, '#17133741', [
      foot + 3,
      278,
      foot - 22,
      279,
      offset * 26 + 2,
      131,
      offset * 31,
      207,
    ]);
  }
  for (let i = 0; i < 85; i++) {
    const u = noise(i + 3) * 490 - 245,
      v = noise(i + 1) * 288;
    polygon(c, i % 3 ? '#f4b08123' : '#180f303b', [u, v, u + 3, v + 5, u + 6, v + 3, u + 5, v - 3]);
  }

  c.fillStyle = 'rgba(13,19,59,' + light.night * 0.32 + ')';
  c.fillRect(-240, 0, 480, base);
  c.restore();
}

export function drawMagma(c: Context, centerX: number, erupting: boolean, t: number) {
  const crater = getVolcanoCrater(centerX);
  c.save();
  c.translate(crater.x, crater.y);
  const heat = erupting ? 1 : 0.62 + Math.sin(4 * t) * 0.07;
  for (let side of [-1, 1]) {
    const seam = [
      [side * 18, 8],
      [side * 24, 26],
      [side * 26, 45],
      [side * 34, 59],
      [side * 32, 79],
      [side * 49, 96],
      [side * 46, 120],
      [side * 72, 151],
      [side * 80, 174],
    ];
    if (side < 0)
      seam.splice(
        4,
        5,
        [-28, 78],
        [-38, 92],
        [-32, 112],
        [-48, 147],
        [-63, 152],
        [-68, 175],
        [-98, 194]
      );
    c.save();
    c.globalAlpha = heat;
    c.lineJoin = 'round';
    line(c, seam, '#f236284e', 13);
    line(c, seam, '#ff521d', 5);
    line(c, seam.slice(0, 7), '#ffc141', 2.5);
    line(c, [seam[3], [side * 49, 65], [side * 55, 87], [side * 69, 92]], '#ff7036', 2.3);
    line(c, [seam[5], [side * 24, 114], [side * 17, 141]], '#ff7036', 2);
    c.restore();
  }
  oval(c, 0, 0, 64, 22, '#211935');
  oval(c, 0, -2, 62, 20, gradient(c, -21, 20, ['#eea074', '#8e4a47', '#432739']));
  glow(c, 0, 6, 156, '#ff4304', heat * 0.75);
  c.restore();
}

export function paintShore(c: Context, centerX: number, island: IslandManager, light: Lighting) {
  const { color, volcano, fire, shadowLength } = light;
  const span = volcano ? 356 : 331,
    ground = (x: number) => getTerrainHeight(island.currentIsland, x, centerX);
  c.save();
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(centerX - span, 626);
  for (let x = centerX - span; x <= centerX + span; x += 3) c.lineTo(x, ground(x));
  c.lineTo(centerX + span, 626);
  c.closePath();
  c.fillStyle = gradient(
    c,
    487,
    568,
    volcano
      ? ['#95685b', '#684859', '#3a3246', '#271e3a']
      : [
          color('#fff7ba', '#d2cfb9', '#fff3b2'),
          color('#ffd265', '#877aa1', '#ffb567'),
          color('#e69342', '#535789', '#dc5e49'),
          color('#b55a32', '#255278', '#aa425b'),
        ]
  );
  c.fill();
  c.strokeStyle = '#392237';
  c.lineWidth = 3.7;
  c.stroke();
  c.clip();
  const curve = (func: (x: number) => number, fill: string, weight: number) => {
    c.lineWidth = weight;
    c.strokeStyle = fill;
    c.beginPath();
    for (let x = centerX - span; x <= centerX + span; x += 2) c.lineTo(x, func(x));
    c.stroke();
  };
  curve((x) => ground(x) + 4, volcano ? '#cb9075' : color('#fff7cb', '#a7d9ee', '#fff6ce'), 6);
  curve(
    (x) => 539 + Math.sin(x * 0.043) * 3 + Math.sin(x * 0.083) * 1.1,
    volcano ? '#231f375e' : '#8e304f36',
    17
  );
  curve((x) => 531 + Math.sin(x * 0.043) * 3 + Math.sin(x * 0.083) * 1.1, '#fff7bd88', 2);
  for (let i = 0; i < 175; i++) {
    const x = centerX + (noise(i) - 0.5) * 580,
      y = ground(x) + 4 + noise(2 * i + 1) * 49,
      r = 1 + noise(i + 3) * 2.1;
    if (y > 554) continue;
    oval(c, x, y, r, r * 0.5, volcano ? '#170f26' : '#9b413a', 0.38);
    oval(c, x - 1, y - 0.75, r * 0.93, r * 0.35, volcano ? '#ffe999' : '#fffeda', 0.74);
  }
  for (const palm of island.palms) {
    const x = centerX + palm.x,
      y = ground(x);
    polygon(c, '#56223c45', [
      x - 9,
      y - 4,
      x + 10,
      y - 1,
      x + 91 * shadowLength,
      y + 18,
      x + 78 * shadowLength,
      y + 17,
    ]);
    if (!palm.charred) oval(c, x + 70 * shadowLength, y + 14, 39, 6, '#59273a', 0.22);
    oval(c, x, y + 2, 22, 5, '#3b1b2d', 0.36);
  }
  for (const x of [fire.x, centerX + island.tikiOffsetX])
    oval(c, x + 6, ground(x) + 3, 32, 5, '#351432', 0.31);
  c.restore();
  for (const offset of volcano
    ? [-261, -145, 44, 138, 253]
    : [-237, -194, -119, 45, 131, 208, 250]) {
    const x = centerX + offset,
      y = ground(x);
    for (let i = -2; i <= 2; i++) {
      const h = (8 + 9 * noise(i + offset)) * (volcano ? 0.6 : 1);
      if (volcano) {
        oval(c, x + i * 4, y, 5, h * 0.38, '#31233d');
        oval(c, x + i * 4, y - 2, 4, h * 0.22, '#ae6a5b');
        continue;
      }
      c.beginPath();
      c.moveTo(x, y + 2);
      c.quadraticCurveTo(x + i * 3 - 4, y - h * 0.66, x + i * 7, y - h);
      c.quadraticCurveTo(x + i * 3 + 6, y - 5, x + 4, y + 1);
      c.fillStyle =
        i % 2 ? color('#54b62d', '#258283', '#5c9624') : color('#a2d816', '#75b097', '#e4ac2b');
      c.strokeStyle = '#263221';
      c.lineWidth = 1.6;
      c.stroke();
      c.fill();
    }
  }
}

// Both palms share the same local paths. Only their transform and colors
// change during play. The fold follows the blade edge without a clip mask.
export function palmFronds() {
  return Array.from({ length: 9 }, (_, k) => {
    const row = Math.floor(k / 2);
    const angle = [0.15, -0.33, -0.86, -1.26, 0.49][row];
    const len = [79, 86, 75, 66, 61][row] + Math.cos(k * 3.4) * 6;
    const tip = [29, 18, 7, 3, 18][row];
    const blade = new Path2D();
    blade.moveTo(-2, 1);
    blade.bezierCurveTo(len * 0.15, -25, len * 0.66, -34, len, tip);
    const fold = new Path2D(blade);
    fold.quadraticCurveTo(len * 0.57, -26, 0, 0);
    const vein = new Path2D();
    vein.moveTo(0, 0);
    vein.quadraticCurveTo(len * 0.57, -26, len, tip);
    blade.quadraticCurveTo(len * 0.85, tip * 0.43, len * 0.78, tip * 0.4);
    blade.lineTo(len * 0.72, -3);
    blade.lineTo(len * 0.72, tip * 0.38);
    blade.quadraticCurveTo(len * 0.57, tip * 0.31, len * 0.49, 2);
    blade.lineTo(len * 0.4, -5);
    blade.lineTo(len * 0.42, 2);
    blade.quadraticCurveTo(len * 0.16, 9, -2, 1);
    return { angle, blade, fold, vein };
  });
}

export function drawPalm(
  c: Context,
  palm: PalmTree,
  centerX: number,
  island: IslandManager,
  light: Lighting,
  fronds: ReturnType<typeof palmFronds>
) {
  const pos = island.getPalmCrownPosition(palm, centerX);
  const { color } = light;
  const highlights = [
    color('#28c84c', '#16877a', '#b3ba12'),
    color('#7cdb29', '#1b9f93', '#b3ba12'),
  ];
  const base = palm.burning ? '#ad382e' : color('#098453', '#07526b', '#3d693a');
  const rib = color('#c4f453', '#76debd', '#ffe962');
  const bark = color('#ffc069', '#bc818d', '#ffb052');
  c.save();
  c.translate(pos.baseX, pos.baseY);
  const x = pos.x - pos.baseX,
    y = pos.y - pos.baseY;
  const bend = (u: number) => x * u + palm.lean * 44 * u * (1 - u);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(x / 2 + palm.lean * 22, y / 2, x, y);
  c.strokeStyle = '#2b1a27';
  c.lineWidth = 18;
  c.stroke();
  c.strokeStyle = palm.charred ? '#251b26' : color('#8b4128', '#432d4f', '#893530');
  c.lineWidth = 14;
  c.stroke();
  if (palm.charred) {
    c.restore();
    return;
  }
  c.beginPath();
  c.moveTo(-3, 0);
  c.quadraticCurveTo(x / 2 + palm.lean * 22 - 3, y / 2, x - 3, y);
  c.strokeStyle = color('#d8803c', '#975560', '#d76944');
  c.lineWidth = 7;
  c.stroke();
  for (const highlight of [false, true]) {
    c.beginPath();
    for (let i = 1; i < 12; i++) {
      const a = bend(i / 12),
        b = (y * i) / 12;
      if (highlight) {
        c.moveTo(a - 6, b + 4);
        c.lineTo(a - 2, b + 5);
        c.lineTo(a + 2, b + 4);
      } else {
        c.moveTo(a - 7, b + 2);
        c.lineTo(a, b + 3);
        c.lineTo(a + 6, b);
      }
    }
    c.strokeStyle = highlight ? bark : '#51253a';
    c.lineWidth = highlight ? 2 : 2.5;
    c.stroke();
  }
  c.translate(x, y);
  for (let k = 0; k < fronds.length; k++) {
    const { angle, blade, fold, vein } = fronds[k];
    c.save();
    c.scale(k % 2 ? 1 : -1, 1);
    c.rotate(angle + Math.sin(palm.swayPhase + 0.45 * k) * 0.025);
    c.fillStyle = base;
    c.fill(blade);
    c.fillStyle = palm.burning ? '#ffb20b' : highlights[k % 3 ? 1 : 0];
    c.fill(fold);
    c.strokeStyle = rib;
    c.lineWidth = 1.4;
    c.stroke(vein);
    c.strokeStyle = '#152831';
    c.lineWidth = 2.1;
    c.stroke(blade);
    c.restore();
  }
  for (let i = 0; i < palm.coconuts; i++) {
    const dx = [-10, 9, 0][i],
      dy = [7, 6, 14][i];
    oval(c, dx, dy, 9, 9, '#2f1520');
    oval(c, dx, dy, 7, 7, color('#853d24', '#572c3c', '#7a3024'));
    oval(c, dx - 2, dy - 3, 3, 2, '#e39742');
  }
  c.restore();
}
