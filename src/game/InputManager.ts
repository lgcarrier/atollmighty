import { AudioManager } from './AudioManager';
import { EntityManager } from './EntityManager';
import { applySquish, setIslanderState } from './fsm';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import { computeFlickVelocity, getTerrainHeight, isInVolcanoCrater } from './physics';
import { PowerManager } from './PowerManager';
import { Cloud, Coconut, Islander, PointerSample, TRex } from './types';

type GrabTarget =
  | { kind: 'islander'; entity: Islander }
  | { kind: 'cloud'; entity: Cloud; offsetX: number; offsetY: number }
  | { kind: 'coconut'; entity: Coconut }
  | { kind: 'trex'; entity: TRex }
  | { kind: 'sun'; mode: 'drag' | 'stretch' };

export class InputManager {
  public pointerX = 640;
  public pointerY = 360;
  public pointerDown = false;
  public grabTarget: GrabTarget | null = null;

  private samples: PointerSample[] = [];
  private downTime = 0;
  private downX = 0;
  private downY = 0;
  private lastClickTime = 0;
  private lastClickX = 0;
  private lastClickY = 0;
  private squishHoldTimer = 0;

  // Rapid mouse shake detection for Earthquake
  private shakeReversals = 0;
  private lastShakeDir = 0;
  private lastShakeTime = 0;

  constructor(
    private island: IslandManager,
    private entities: EntityManager,
    private powers: PowerManager,
    private particles: ParticleSystem,
    private audio: AudioManager
  ) {}

  public reset(centerX: number): void {
    this.releaseGrab(centerX, false);
    this.pointerDown = false;
    this.powers.stopContinuousPowers();
    this.samples = [];
    this.squishHoldTimer = 0;
  }

  public onPointerDown(worldX: number, worldY: number, centerX: number, nowSec: number): void {
    this.audio.unlock();
    this.pointerX = worldX;
    this.pointerY = worldY;
    this.pointerDown = true;
    this.downTime = nowSec;
    this.downX = worldX;
    this.downY = worldY;
    this.squishHoldTimer = 0;
    this.samples = [{ x: worldX, y: worldY, t: nowSec }];

    const isDoubleClick =
      nowSec - this.lastClickTime < 0.34 &&
      Math.hypot(worldX - this.lastClickX, worldY - this.lastClickY) < 42;
    this.lastClickTime = nowSec;
    this.lastClickX = worldX;
    this.lastClickY = worldY;

    // Non-hand powers delegate straight to PowerManager
    if (this.powers.activePower !== 'hand') {
      this.powers.onPointerDown(worldX, worldY, centerX);
      return;
    }

    // 1. Check Sun / Moon interaction (center = drag to horizon for night, rim = stretch for heatwave!)
    const sun = this.island.sun;
    const distSun = Math.hypot(worldX - sun.x, worldY - sun.y);
    if (distSun <= sun.radius + 18) {
      if (distSun >= sun.radius * 0.62 && sun.nightFactor < 0.35) {
        sun.stretching = true;
        this.grabTarget = { kind: 'sun', mode: 'stretch' };
      } else {
        sun.dragging = true;
        this.grabTarget = { kind: 'sun', mode: 'drag' };
      }
      this.audio.playPop();
      return;
    }

    // 2. Check Clouds (click storm cloud -> lightning! or drag white cloud to merge)
    for (let i = this.entities.clouds.length - 1; i >= 0; i--) {
      const c = this.entities.clouds[i];
      if (
        Math.abs(worldX - c.x) <= c.width * 0.56 &&
        Math.abs(worldY - c.y) <= c.height * 0.65
      ) {
        c.grabbed = true;
        this.grabTarget = {
          kind: 'cloud',
          entity: c,
          offsetX: c.x - worldX,
          offsetY: c.y - worldY,
        };
        this.audio.playPop();
        return;
      }
    }

    // 3. Check Islanders (grab or double-click squish!)
    let bestIslander: Islander | null = null;
    let bestDist = 42;
    for (const guy of this.entities.islanders) {
      if (guy.state === 'DEAD') continue;
      const d = Math.hypot(worldX - guy.x, worldY - (guy.y - 6));
      if (d < bestDist) {
        bestDist = d;
        bestIslander = guy;
      }
    }
    if (bestIslander) {
      if (isDoubleClick) {
        const res = applySquish(bestIslander);
        this.audio.playSquish();
        this.particles.emitStars(bestIslander.x, bestIslander.y - 10, 6);
        if (res === 'fatal') {
          this.entities.spawnGhost(bestIslander.x, bestIslander.y - 16);
          this.audio.playGhost();
        }
        return;
      }
      setIslanderState(bestIslander, 'GRABBED', 99);
      this.grabTarget = { kind: 'islander', entity: bestIslander };
      this.audio.playGrab();
      return;
    }

    // 4. Check T-Rex grab
    for (const rex of this.entities.trexes) {
      if (Math.hypot(worldX - rex.x, worldY - (rex.y - 18)) < 54) {
        rex.grabbed = true;
        rex.airborne = true;
        this.grabTarget = { kind: 'trex', entity: rex };
        this.audio.playRoar();
        return;
      }
    }

    // 5. Check Coconuts
    for (const coco of this.entities.coconuts) {
      if (Math.hypot(worldX - coco.x, worldY - coco.y) < 28) {
        coco.grabbed = true;
        this.grabTarget = { kind: 'coconut', entity: coco };
        this.audio.playPop();
        return;
      }
    }

    // 6. Check Palm Trees (click/tap shakes coconuts down!)
    for (const palm of this.island.palms) {
      const crown = this.island.getPalmCrownPosition(palm, centerX);
      const nearCrown = Math.hypot(worldX - crown.x, worldY - crown.y) < 62;
      const nearTrunk =
        Math.abs(worldX - (crown.baseX + crown.x) * 0.5) < 34 &&
        worldY >= crown.y &&
        worldY <= crown.baseY;
      if (nearCrown || nearTrunk) {
        this.entities.shakePalm(palm, centerX, 210);
        return;
      }
    }

    // 7. Clicking campfire toggles it!
    const cf = this.island.getCampfirePosition(centerX);
    if (Math.hypot(worldX - cf.x, worldY - (cf.y - 8)) < 36) {
      this.island.campfire.lit = !this.island.campfire.lit;
      this.audio.playPop();
      if (this.island.campfire.lit) {
        this.particles.emitFire(cf.x, cf.y - 10, 8);
      } else {
        this.particles.emitSmoke(cf.x, cf.y - 10, 6, false);
      }
    }
  }

  public onPointerMove(worldX: number, worldY: number, centerX: number, nowSec: number): void {
    const dx = worldX - this.pointerX;
    this.pointerX = worldX;
    this.pointerY = worldY;

    // Detect vigorous left-right shake while holding empty sky/ground in Hand mode -> Earthquake!
    if (this.pointerDown && !this.grabTarget && this.powers.activePower === 'hand') {
      const dir = dx > 16 ? 1 : dx < -16 ? -1 : 0;
      if (dir !== 0 && dir !== this.lastShakeDir) {
        if (nowSec - this.lastShakeTime < 0.25) {
          this.shakeReversals += 1;
          if (this.shakeReversals >= 5) {
            this.shakeReversals = 0;
            this.powers.triggerEarthquake(centerX);
          }
        } else {
          this.shakeReversals = 1;
        }
        this.lastShakeDir = dir;
        this.lastShakeTime = nowSec;
      }
    }

    if (!this.pointerDown) return;

    this.samples.push({ x: worldX, y: worldY, t: nowSec });
    if (this.samples.length > 8) this.samples.shift();

    if (this.powers.activePower !== 'hand') {
      this.powers.onPointerMove(worldX, worldY, centerX);
      return;
    }

    if (!this.grabTarget) return;

    switch (this.grabTarget.kind) {
      case 'sun': {
        const sun = this.island.sun;
        if (this.grabTarget.mode === 'stretch') {
          const dist = Math.hypot(worldX - sun.x, worldY - sun.y);
          sun.radius = Math.max(sun.baseRadius, Math.min(82, dist));
          if (sun.radius >= 64 && !sun.heatwave) {
            this.island.triggerHeatwave();
            this.audio.playExplosion(0.8);
          }
        } else {
          this.island.setSunY(worldY);
        }
        break;
      }
      case 'cloud': {
        this.grabTarget.entity.x = worldX + this.grabTarget.offsetX;
        this.grabTarget.entity.y = Math.max(52, Math.min(270, worldY + this.grabTarget.offsetY));
        break;
      }
      case 'coconut': {
        this.grabTarget.entity.x = worldX;
        this.grabTarget.entity.y = worldY;
        break;
      }
      case 'trex': {
        this.grabTarget.entity.x = worldX;
        this.grabTarget.entity.y = worldY;
        break;
      }
      case 'islander':
        break;
    }
  }

  public onPointerUp(centerX: number, nowSec: number): void {
    const quickClick =
      nowSec - this.downTime < 0.24 &&
      Math.hypot(this.pointerX - this.downX, this.pointerY - this.downY) < 18;
    this.pointerDown = false;

    if (this.powers.activePower !== 'hand') {
      this.powers.onPointerUp(quickClick);
      return;
    }

    this.releaseGrab(centerX, quickClick);
  }

  private releaseGrab(centerX: number, quickClick: boolean): void {
    if (!this.grabTarget) return;
    const flick = computeFlickVelocity(this.samples);

    switch (this.grabTarget.kind) {
      case 'sun': {
        this.island.sun.dragging = false;
        this.island.sun.stretching = false;
        if (quickClick) {
          this.island.toggleDayNight();
        }
        break;
      }
      case 'cloud': {
        const c = this.grabTarget.entity;
        c.grabbed = false;
        // Clicking a dark storm cloud strikes lightning directly underneath!
        if (quickClick && c.isStorm) {
          c.chargeFlash = 0.35;
          this.powers.strikeLightning(c.x, 520, centerX, c.x, c.y + c.height * 0.4);
        }
        break;
      }
      case 'coconut': {
        const coco = this.grabTarget.entity;
        coco.grabbed = false;
        coco.vx = flick.x;
        coco.vy = flick.y;
        break;
      }
      case 'trex': {
        const rex = this.grabTarget.entity;
        rex.grabbed = false;
        rex.airborne = true;
        rex.vx = flick.x * 0.7;
        rex.vy = flick.y * 0.7;
        break;
      }
      case 'islander': {
        const guy = this.grabTarget.entity;
        if (guy.state !== 'DEAD') {
          guy.vx = flick.x;
          guy.vy = flick.y;
          guy.angularVel = Math.max(-14, Math.min(14, flick.x * 0.015));
          setIslanderState(guy, 'AIRBORNE', 3.0);
          if (Math.hypot(flick.x, flick.y) > 420) {
            this.audio.playScream();
          }
          // Immediate drop over volcano crater sacrifices!
          if (isInVolcanoCrater(this.island.currentIsland, guy.x, guy.y, centerX)) {
            guy.vy = 220;
          }
        }
        break;
      }
    }

    this.grabTarget = null;
    this.samples = [];
  }

  public update(dt: number, centerX: number): void {
    if (!this.grabTarget || this.grabTarget.kind !== 'islander') return;
    const guy = this.grabTarget.entity;
    if (guy.state === 'DEAD') {
      this.grabTarget = null;
      return;
    }

    // Smooth inertia follow toward cursor
    const lerp = Math.min(1, dt * 22);
    guy.x += (this.pointerX - guy.x) * lerp;
    guy.y += (this.pointerY - guy.y) * lerp;
    guy.vx = 0;
    guy.vy = 0;

    // Holding an islander pressed against the ground squishes them!
    const groundY = getTerrainHeight(this.island.currentIsland, guy.x, centerX);
    if (groundY < 546 && this.pointerY >= groundY - 12) {
      guy.y = groundY - 10;
      guy.squashX = 1.45;
      guy.squashY = 0.55;
      this.squishHoldTimer += dt;
      if (this.squishHoldTimer >= 0.55) {
        this.squishHoldTimer = 0;
        const res = applySquish(guy);
        this.audio.playSquish();
        this.particles.emitStars(guy.x, guy.y - 8, 6);
        if (res === 'fatal') {
          this.entities.spawnGhost(guy.x, guy.y - 16);
          this.audio.playGhost();
        }
        this.grabTarget = null;
      }
    } else {
      this.squishHoldTimer = 0;
    }
  }
}
