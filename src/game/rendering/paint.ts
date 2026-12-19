export type Context = CanvasRenderingContext2D;

export const clamp = (value: number) => Math.min(1, Math.max(0, value));

// Stable decorative detail, independent of simulation randomness and frame rate.
export function noise(index: number): number {
  const value = Math.sin(91.487 * index + 17.34) * 19285.54;
  return value - Math.floor(value);
}

export function gradient(c: Context, start: number, end: number, colors: string[]) {
  const g = c.createLinearGradient(0, start, 0, end);
  colors.forEach((color, index) => g.addColorStop(index / (colors.length - 1), color));
  return g;
}

export function glow(
  c: Context,
  x: number,
  y: number,
  radius: number,
  color: string,
  opacity: number,
  aspect = 1
) {
  if (opacity <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(1, aspect);
  c.globalAlpha *= clamp(opacity);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color + '78');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(-radius, -radius, radius * 2, radius * 2);
  c.restore();
}

export function oval(
  c: Context,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string | CanvasGradient,
  opacity = 1,
  rotation = 0
) {
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * opacity;
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = alpha;
}

export function polygon(c: Context, color: string | CanvasGradient, coords: number[]) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  c.closePath();
  c.fill();
}

export function line(c: Context, points: number[][], color: string, size: number) {
  c.strokeStyle = color;
  c.lineWidth = size;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.stroke();
}

// One bounded backing surface per layer. Resize drops the old scale, while
// palette changes reuse the buffer. Animation always draws on the main canvas.
export class Layer {
  private buffer?: Context;
  private key?: string;

  draw(
    c: Context,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    scale: number,
    paint: (ctx: Context) => void
  ) {
    if (!this.buffer) {
      const canvas = document.createElement('canvas');
      const density = Math.min(scale, 2, 4096 / Math.max(width, height));
      canvas.width = Math.ceil(width * density);
      canvas.height = Math.ceil(height * density);
      this.buffer = canvas.getContext('2d')!;
    }
    const ctx = this.buffer;
    const { canvas } = ctx;
    if (key !== this.key) {
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(canvas.width / width, canvas.height / height);
      ctx.translate(-x, -y);
      paint(ctx);
      ctx.restore();
      this.key = key;
    }
    c.drawImage(canvas, x, y, width, height);
  }

  dispose() {
    if (this.buffer) this.buffer.canvas.width = 0;
    this.buffer = undefined;
    this.key = undefined;
  }
}
