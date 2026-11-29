export type ParticleKind =
  | 'water'
  | 'fire'
  | 'smoke'
  | 'spark'
  | 'star'
  | 'ash'
  | 'lava'
  | 'snow'
  | 'confetti'
  | 'chomp'
  | 'ripple'
  | 'steam';

export interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  angle: number;
  angularVel: number;
  gravity: number;
  alpha: number;
}

const MAX_PARTICLES = 900;

export class ParticleSystem {
  public readonly pool: Particle[];
  private cursor = 0;

  constructor() {
    this.pool = new Array<Particle>(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool[i] = {
        active: false,
        kind: 'smoke',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        endSize: 0,
        life: 0,
        maxLife: 1,
        color: '#ffffff',
        angle: 0,
        angularVel: 0,
        gravity: 0,
        alpha: 1,
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool[i].active = false;
    }
  }

  public spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    endSize: number,
    maxLife: number,
    color: string,
    gravity = 0,
    angularVel = 0
  ): void {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.endSize = endSize;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.angle = Math.random() * Math.PI * 2;
    p.angularVel = angularVel;
    p.gravity = gravity;
    p.alpha = 1;
  }

  public emitSplash(x: number, y: number, intensity = 1): void {
    const count = Math.round(12 * intensity);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * (0.18 + Math.random() * 0.64);
      const speed = (140 + Math.random() * 240) * Math.min(1.8, intensity);
      this.spawn(
        'water',
        x + (Math.random() - 0.5) * 18,
        y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        4 + Math.random() * 5,
        1,
        0.55 + Math.random() * 0.35,
        Math.random() < 0.35 ? '#e0f7ff' : '#38bdf8',
        680
      );
    }
    this.spawn('ripple', x, y + 2, 0, 0, 10, 52 * intensity, 0.55, '#bae6fd', 0);
  }

  public emitFire(x: number, y: number, count = 4): void {
    const colors = ['#fef08a', '#fb923c', '#ef4444'];
    for (let i = 0; i < count; i++) {
      this.spawn(
        'fire',
        x + (Math.random() - 0.5) * 14,
        y + (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 45,
        -60 - Math.random() * 90,
        5 + Math.random() * 6,
        1,
        0.35 + Math.random() * 0.3,
        colors[Math.floor(Math.random() * colors.length)],
        -40
      );
    }
  }

  public emitSmoke(x: number, y: number, count = 5, dark = false): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        'smoke',
        x + (Math.random() - 0.5) * 20,
        y + (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 40,
        -35 - Math.random() * 55,
        8 + Math.random() * 10,
        24 + Math.random() * 14,
        0.8 + Math.random() * 0.7,
        dark ? '#332d2b' : '#cbd5e1',
        -15
      );
    }
  }

  public emitSparks(x: number, y: number, count = 14, color = '#7dd3fc'): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 280;
      this.spawn(
        'spark',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        3.5 + Math.random() * 2.5,
        0.5,
        0.25 + Math.random() * 0.25,
        Math.random() < 0.4 ? '#fef08a' : color,
        280
      );
    }
  }

  public emitStars(x: number, y: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
      const spd = 70 + Math.random() * 110;
      this.spawn(
        'star',
        x + (Math.random() - 0.5) * 14,
        y - 12,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 40,
        6 + Math.random() * 3,
        2,
        0.75 + Math.random() * 0.35,
        '#fde047',
        180,
        (Math.random() - 0.5) * 10
      );
    }
  }

  public emitExplosion(x: number, y: number, scale = 1): void {
    const n = Math.round(22 * scale);
    const colors = ['#fef08a', '#f97316', '#ef4444', '#7f1d1d'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (80 + Math.random() * 320) * scale;
      this.spawn(
        'lava',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 80,
        6 + Math.random() * 7 * scale,
        1.5,
        0.5 + Math.random() * 0.5,
        colors[Math.floor(Math.random() * colors.length)],
        420
      );
    }
    this.emitSmoke(x, y - 10, Math.round(10 * scale), true);
  }

  public emitChomp(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 180;
      this.spawn(
        'chomp',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 60,
        5 + Math.random() * 4,
        1,
        0.45 + Math.random() * 0.3,
        i % 3 === 0 ? '#ffffff' : '#ef4444',
        450
      );
    }
  }

  public emitSnowBurst(x: number, y: number, count = 16): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * 160;
      this.spawn(
        'snow',
        x + (Math.random() - 0.5) * 40,
        y + (Math.random() - 0.5) * 40,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 20,
        4 + Math.random() * 4,
        1,
        0.7 + Math.random() * 0.6,
        i % 2 === 0 ? '#e0f2fe' : '#67e8f9',
        90,
        (Math.random() - 0.5) * 6
      );
    }
  }

  public emitSteam(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        'steam',
        x + (Math.random() - 0.5) * 18,
        y,
        (Math.random() - 0.5) * 45,
        -50 - Math.random() * 60,
        6 + Math.random() * 6,
        18,
        0.65 + Math.random() * 0.35,
        '#f1f5f9',
        -20
      );
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.angularVel * dt;
      p.alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    }
  }
}
