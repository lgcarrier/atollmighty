import { toWorld, viewport } from './rendering/viewport';
import { WaterLayer, type WaterState } from './rendering/water';
import { AudioManager } from './AudioManager';
import { EntityManager } from './EntityManager';
import { InputManager } from './InputManager';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import { PowerManager } from './PowerManager';
import { Renderer } from './Renderer';
import { GameMode, HudSnapshot, IslandType, PowerType } from './types';

export class Engine {
  public readonly island: IslandManager;
  public readonly particles: ParticleSystem;
  public readonly audio: AudioManager;
  public readonly entities: EntityManager;
  public readonly powers: PowerManager;
  public readonly input: InputManager;
  public readonly renderer: Renderer;
  private readonly water: WaterLayer;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private needsRedraw = true;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private destroyed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private mode: GameMode = 'title';

  // Camera feel: hitstop & trauma*trauma screen shake
  private hitstopTimer = 0;
  private trauma = 0;

  // Responsive virtual world coordinate mapping
  private view = viewport(1280, 720, 1);

  private get worldWidth(): number {
    return this.view.worldWidth;
  }

  // Last emitted HUD hash to avoid 60Hz React re-renders
  private lastHudKey = '';
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    initialMode: GameMode,
    onHudChange: (snapshot: HudSnapshot) => void,
    onWaterChange: (state: WaterState) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.mode = initialMode;
    this.onHudChange = onHudChange;

    this.island = new IslandManager();
    this.particles = new ParticleSystem();
    this.audio = new AudioManager();

    const callbacks = {
      addTrauma: (amount: number) => {
        this.trauma = Math.min(1, this.trauma + amount);
      },
      addHitstop: (duration: number) => {
        this.hitstopTimer = Math.max(this.hitstopTimer, duration);
      },
      onVolcanoSacrifice: () => {
        this.emitHudSnapshot(true);
      },
    };

    this.entities = new EntityManager(this.island, this.particles, this.audio, callbacks);
    this.powers = new PowerManager(
      this.island,
      this.entities,
      this.particles,
      this.audio,
      callbacks
    );
    this.input = new InputManager(
      this.island,
      this.entities,
      this.powers,
      this.particles,
      this.audio
    );
    this.renderer = new Renderer(
      this.island,
      this.entities,
      this.powers,
      this.input,
      this.particles
    );

    this.water = new WaterLayer(
      canvas,
      () => {
        this.needsRedraw = true;
      },
      onWaterChange
    );
    this.updateCanvasMetrics();
    this.entities.reset(this.worldWidth);
    this.bindEvents();
    this.syncBodyState();
    this.emitHudSnapshot(true);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.renderer.dispose();
    this.water.dispose();
    this.unbindEvents();
    this.resizeObserver?.disconnect();
  }

  public setEnhancedWater(enabled: boolean): void {
    this.water.select(enabled ? 'webgpu' : 'canvas');
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    this.needsRedraw = true;
    this.input.reset(this.worldWidth / 2);
    this.powers.stopContinuousPowers();
    this.syncBodyState();
    this.emitHudSnapshot(true);
  }

  public setIsland(island: IslandType): void {
    if (this.island.currentIsland === island) return;
    this.island.loadIsland(island);
    this.hitstopTimer = this.trauma = 0;
    this.needsRedraw = true;
    this.particles.clear();
    this.input.reset(this.worldWidth / 2);
    this.powers.stopContinuousPowers();
    this.entities.reset(this.worldWidth);
    this.audio.playPop();
    this.emitHudSnapshot(true);
  }

  public resetIsland(): void {
    this.island.loadIsland(this.island.currentIsland);
    this.island.sun.heatwave = false;
    this.island.sun.radius = this.island.sun.baseRadius;
    this.powers.zeroGravity = false;
    this.hitstopTimer = this.trauma = 0;
    this.needsRedraw = true;
    this.particles.clear();
    this.input.reset(this.worldWidth / 2);
    this.powers.stopContinuousPowers();
    this.entities.reset(this.worldWidth);
    this.audio.playPop();
    this.emitHudSnapshot(true);
  }

  public setPower(power: PowerType): void {
    this.powers.setPower(power);
    this.input.reset(this.worldWidth / 2);
    this.audio.playPop();
    this.emitHudSnapshot(true);
  }

  public spawnIslander(): void {
    this.audio.unlock();
    this.entities.spawnIslanderFromSky(this.worldWidth / 2);
    this.emitHudSnapshot(true);
  }

  public toggleDayNight(): void {
    this.audio.unlock();
    this.island.toggleDayNight();
    this.audio.playPop();
    this.emitHudSnapshot(true);
  }

  public triggerEarthquake(): void {
    this.audio.unlock();
    this.powers.triggerEarthquake(this.worldWidth / 2);
    this.emitHudSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHudSnapshot(true);
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.mode;
    }
  }

  private updateCanvasMetrics(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth || window.innerWidth);
    const height = Math.max(1, parent?.clientHeight || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const next = viewport(width, height, dpr);
    if (next.worldWidth !== this.worldWidth) {
      // Rotation changes the logical center, even though the island did not move.
      const delta = (next.worldWidth - this.worldWidth) / 2;
      this.input.reset(this.worldWidth / 2);
      this.entities.recenter(delta, next.worldWidth / this.worldWidth);
      this.island.oceanStrikeX += delta;
      for (const p of this.particles.pool) if (p.active) p.x += delta;
    }
    this.view = next;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.renderer.dispose();
    this.needsRedraw = true;
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return toWorld(this.view, clientX - rect.left, clientY - rect.top);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const pt = this.screenToWorld(e.clientX, e.clientY);
    this.input.onPointerDown(pt.x, pt.y, this.worldWidth / 2, this.elapsedSec);
    this.emitHudSnapshot(false);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    const pt = this.screenToWorld(e.clientX, e.clientY);
    this.input.onPointerMove(pt.x, pt.y, this.worldWidth / 2, this.elapsedSec);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    if (this.canvas.hasPointerCapture?.(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }
    this.input.onPointerUp(this.worldWidth / 2, this.elapsedSec);
    this.emitHudSnapshot(false);
  };

  private handleBlurOrHide = (): void => {
    this.input.reset(this.worldWidth / 2);
    this.powers.stopContinuousPowers();
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlurOrHide);
    document.addEventListener('visibilitychange', this.handleBlurOrHide);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateCanvasMetrics();
      });
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlurOrHide);
    document.removeEventListener('visibilitychange', this.handleBlurOrHide);
  }

  private loop = (nowMs: number): void => {
    if (this.destroyed) return;
    this.rafId = null;
    if (this.view.dpr !== Math.min(2, window.devicePixelRatio || 1)) {
      this.updateCanvasMetrics();
    }
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.mode !== 'paused') {
      this.elapsedSec += dt;

      // Trauma decays in real time even during hitstop
      this.trauma = Math.max(0, this.trauma - dt * 1.45);

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        const centerX = this.worldWidth / 2;
        this.island.update(dt, this.worldWidth);
        this.input.update(dt, centerX);
        this.powers.update(dt, centerX, nowMs);
        this.entities.update(dt, this.worldWidth, this.powers.zeroGravity);
        this.particles.update(dt);
      }

      this.emitHudSnapshot(false);
    }

    if (this.mode !== 'paused' || this.needsRedraw) {
      const { scale, dpr, offsetX, offsetY } = this.view;
      const reduced = this.reducedMotion.matches;
      const amplitude = reduced ? 0 : this.trauma * this.trauma * 16;
      // Time-based shake stays fixed during pause and consumes no gameplay RNG.
      const shakeX = Math.sin(this.elapsedSec * 131) * amplitude;
      const shakeY = Math.cos(this.elapsedSec * 173) * amplitude;
      this.ctx.setTransform(
        dpr * scale,
        0,
        0,
        dpr * scale,
        dpr * (offsetX + shakeX * scale),
        dpr * (offsetY + shakeY * scale)
      );
      this.needsRedraw = false;
      this.renderer.render(this.ctx, this.view, reduced, this.water);
    }
    // An extra timeout after a busy frame can skip the next refresh altogether.
    this.rafId = requestAnimationFrame(this.loop);
  };

  private emitHudSnapshot(force: boolean): void {
    const snap: HudSnapshot = {
      mode: this.mode,
      population: this.entities.getLivingCount(),
      island: this.island.currentIsland,
      power: this.powers.activePower,
      isNight: this.island.sun.targetNightFactor >= 0.5,
      zeroGravity: this.powers.zeroGravity,
      muted: this.audio.isMuted(),
      frozenOcean: this.island.oceanFrozen,
      heatwave: this.island.sun.heatwave,
      erupting: this.island.volcano.erupting,
      sacrifices: this.island.volcano.sacrificeCount,
    };
    const key = `${snap.mode}|${snap.population}|${snap.island}|${snap.power}|${snap.isNight}|${snap.zeroGravity}|${snap.muted}|${snap.frozenOcean}|${snap.heatwave}|${snap.erupting}|${snap.sacrifices}`;
    if (force || key !== this.lastHudKey) {
      this.lastHudKey = key;
      this.onHudChange(snap);
    }
  }
}
