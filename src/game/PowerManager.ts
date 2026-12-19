import { WATER_LEVEL } from './constants';
import { AudioManager } from './AudioManager';
import { EntityManager, SimCallbacks } from './EntityManager';
import { igniteIslander, setIslanderState } from './fsm';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import { getTerrainHeight, isOverLand } from './physics';
import { LaserState, PowerType, TornadoState } from './types';

export class PowerManager {
  public activePower: PowerType = 'hand';
  public zeroGravity = false;
  public magnetActive = false;
  public magnetX = 640;
  public magnetY = 300;
  public tornado: TornadoState = {
    active: false,
    x: 640,
    y: 420,
    targetX: 640,
    targetY: 420,
    phase: 0,
    strength: 0,
  };
  public laser: LaserState = {
    active: false,
    originX: 640,
    originY: 420,
    targetX: 640,
    targetY: 480,
    pulse: 0,
  };

  constructor(
    private island: IslandManager,
    private entities: EntityManager,
    private particles: ParticleSystem,
    private audio: AudioManager,
    private callbacks: SimCallbacks
  ) {}

  public setPower(power: PowerType): void {
    this.activePower = power;
    this.stopContinuousPowers();
  }

  public stopContinuousPowers(): void {
    this.tornado.active = false;
    this.laser.active = false;
    this.magnetActive = false;
  }

  public toggleZeroGravity(): boolean {
    this.zeroGravity = !this.zeroGravity;
    this.audio.playPop();
    return this.zeroGravity;
  }

  public triggerEarthquake(centerX: number): void {
    this.callbacks.addTrauma(0.85);
    this.audio.playExplosion(1.1);
    for (const guy of this.entities.islanders) {
      if (guy.state === 'DEAD' || guy.state === 'SWIMMING' || guy.state === 'GRABBED') continue;
      guy.vx += (Math.random() - 0.5) * 260;
      guy.vy = -300 - Math.random() * 240;
      guy.angularVel = (Math.random() - 0.5) * 10;
      setIslanderState(guy, 'AIRBORNE', 2.4);
    }
    for (const palm of this.island.palms) {
      this.entities.shakePalm(palm, centerX, 260);
    }
    for (const rex of this.entities.trexes) {
      if (!rex.airborne) {
        rex.vy = -260;
        rex.airborne = true;
      }
    }
    if (this.island.currentIsland === 'volcano' && !this.island.volcano.erupting) {
      // Strong earthquake can spark lava rocks from the volcano!
      this.entities.spawnLavaRock(centerX);
      this.entities.spawnLavaRock(centerX);
    }
  }

  public strikeLightning(
    x: number,
    y: number,
    centerX: number,
    originX = x + (Math.random() - 0.5) * 50,
    originY = 0
  ): void {
    const groundY = getTerrainHeight(this.island.currentIsland, x, centerX);
    const overLand = isOverLand(this.island.currentIsland, x, centerX);
    const hitWater = !overLand && !this.island.oceanFrozen;
    const strikeY = hitWater ? WATER_LEVEL : Math.min(y + 15, groundY);

    // Keep sparks on the channel. A submerged target stops at the ice surface.
    const impactY = overLand || hitWater ? strikeY : Math.min(strikeY, WATER_LEVEL - 5);
    this.entities.spawnLightningBolt(
      originX, originY, x, impactY,
      overLand ? 'land' : hitWater ? 'water' : 'ice'
    );
    this.particles.emitSparks(x, impactY, 22, '#7dd3fc');
    this.audio.playThunder();
    this.callbacks.addTrauma(0.55);
    this.callbacks.addHitstop(0.045);

    // Electrify ocean if striking water!
    if (hitWater) {
      this.island.oceanStrikeX = x;
      this.island.oceanElectrifiedTimer = 1.4;
      this.particles.emitSplash(x, WATER_LEVEL, 1.3);
      for (const guy of this.entities.islanders) {
        if (guy.state === 'SWIMMING') {
          setIslanderState(guy, 'ELECTROCUTED', 1.35);
          this.audio.playZap();
        }
      }
      return;
    }

    // Electrocute nearby islanders
    for (const guy of this.entities.islanders) {
      if (guy.state === 'DEAD') continue;
      const d = Math.hypot(guy.x - x, guy.y - strikeY);
      if (d < 62) {
        if (guy.state === 'FROZEN') {
          guy.freezeTimer = 0;
          this.particles.emitSnowBurst(guy.x, guy.y, 12);
        }
        setIslanderState(guy, 'ELECTROCUTED', 1.35);
        this.audio.playZap();
      } else if (d < 190) {
        this.entities.triggerNearbyPanic(x, strikeY, 190);
      }
    }

    // Ignite palm trees
    for (const palm of this.island.palms) {
      const px = centerX + palm.x;
      if (Math.abs(px - x) < 58 && !palm.charred) {
        palm.burning = true;
        palm.burnTimer = 8;
        this.entities.shakePalm(palm, centerX, 220);
      }
    }

    // Light campfire
    const cf = this.island.getCampfirePosition(centerX);
    if (Math.abs(cf.x - x) < 65) {
      this.island.campfire.lit = true;
    }

    // Zap T-Rex!
    for (const rex of this.entities.trexes) {
      if (Math.hypot(rex.x - x, rex.y - strikeY) < 75) {
        rex.shockTimer = 1.2;
        rex.hp -= 55;
        rex.hitFlash = 0.25;
        this.audio.playZap();
      }
    }
  }

  public triggerBlizzard(x: number, y: number): void {
    this.island.freezeOcean(14);
    this.particles.emitSnowBurst(x, y, 28);
    this.audio.playFreeze();
    for (const guy of this.entities.islanders) {
      if (guy.state === 'DEAD') continue;
      if (Math.hypot(guy.x - x, guy.y - y) < 220 || guy.state === 'SWIMMING') {
        setIslanderState(guy, 'FROZEN', 8.5);
        this.particles.emitSnowBurst(guy.x, guy.y, 10);
      }
    }
  }

  public onPointerDown(x: number, y: number, centerX: number): void {
    switch (this.activePower) {
      case 'lightning':
        this.strikeLightning(x, y, centerX);
        break;
      case 'tornado':
        this.tornado.active = true;
        this.tornado.x = x;
        this.tornado.y = y;
        this.tornado.targetX = x;
        this.tornado.targetY = y;
        break;
      case 'meteor':
        this.entities.spawnMeteor(x, y);
        this.audio.playPop();
        break;
      case 'gravity':
        this.magnetActive = true;
        this.magnetX = x;
        this.magnetY = y;
        break;
      case 'laser': {
        const tiki = this.island.getTikiPosition(centerX);
        this.laser.active = true;
        this.laser.originX = tiki.x;
        this.laser.originY = tiki.y - 54;
        this.laser.targetX = x;
        this.laser.targetY = y;
        break;
      }
      case 'blizzard':
        this.triggerBlizzard(x, y);
        break;
      case 'trex':
        this.entities.spawnTRex(centerX);
        break;
      case 'bees':
        this.entities.spawnBees(x, y);
        break;
      default:
        break;
    }
  }

  public onPointerMove(x: number, y: number, centerX: number): void {
    if (this.tornado.active) {
      this.tornado.targetX = x;
      this.tornado.targetY = y;
    }
    if (this.magnetActive) {
      this.magnetX = x;
      this.magnetY = y;
    }
    if (this.laser.active) {
      const tiki = this.island.getTikiPosition(centerX);
      this.laser.originX = tiki.x;
      this.laser.originY = tiki.y - 54;
      this.laser.targetX = x;
      this.laser.targetY = y;
    }
  }

  public onPointerUp(wasQuickClick: boolean): void {
    if (this.activePower === 'gravity' && wasQuickClick) {
      this.toggleZeroGravity();
    }
    this.stopContinuousPowers();
  }

  public update(dt: number, centerX: number, nowMs: number): void {
    // Tornado suction physics
    if (this.tornado.active) {
      this.tornado.phase += dt * 15;
      this.tornado.strength = Math.min(1, this.tornado.strength + dt * 5);
      this.tornado.x += (this.tornado.targetX - this.tornado.x) * Math.min(1, dt * 10);
      this.tornado.y += (this.tornado.targetY - this.tornado.y) * Math.min(1, dt * 10);
      this.audio.playTornadoPulse(nowMs);

      if (Math.random() < dt * 28) {
        this.particles.spawn(
          'smoke',
          this.tornado.x + (Math.random() - 0.5) * 65,
          this.tornado.y + (Math.random() - 0.5) * 90,
          (Math.random() - 0.5) * 140,
          -120 - Math.random() * 140,
          7,
          16,
          0.45,
          '#e2e8f0',
          -60
        );
      }

      for (const guy of this.entities.islanders) {
        if (guy.state === 'DEAD') continue;
        const dx = this.tornado.x - guy.x;
        const dy = this.tornado.y - 65 - guy.y;
        const d = Math.hypot(dx, dy);
        if (d < 210) {
          if (guy.state !== 'AIRBORNE') {
            setIslanderState(guy, 'AIRBORNE', 3.0);
          }
          const pull = (1 - d / 210) * 1450;
          // Tangential swirl + upward lift!
          guy.vx += ((dx / Math.max(12, d)) * pull + Math.cos(this.tornado.phase + guy.id) * 420) * dt;
          guy.vy += ((dy / Math.max(12, d)) * pull - 520) * dt;
          guy.angularVel = 14;
        }
      }

      for (const coco of this.entities.coconuts) {
        const dx = this.tornado.x - coco.x;
        const dy = this.tornado.y - 50 - coco.y;
        const d = Math.hypot(dx, dy);
        if (d < 210) {
          coco.vx += (dx / Math.max(12, d)) * 900 * dt;
          coco.vy += ((dy / Math.max(12, d)) * 900 - 400) * dt;
        }
      }

      for (const palm of this.island.palms) {
        if (Math.abs(centerX + palm.x - this.tornado.x) < 95 && Math.random() < dt * 2.5) {
          this.entities.shakePalm(palm, centerX, 200);
        }
      }
    } else {
      this.tornado.strength = Math.max(0, this.tornado.strength - dt * 5);
    }

    // Magnet attraction physics
    if (this.magnetActive) {
      for (const guy of this.entities.islanders) {
        if (guy.state === 'DEAD') continue;
        const dx = this.magnetX - guy.x;
        const dy = this.magnetY - guy.y;
        const d = Math.max(18, Math.hypot(dx, dy));
        if (guy.state !== 'AIRBORNE') {
          setIslanderState(guy, 'AIRBORNE', 3.0);
        }
        guy.vx += (dx / d) * 1550 * dt;
        guy.vy += (dy / d) * 1550 * dt;
        guy.vx *= 0.94;
        guy.vy *= 0.94;
      }
      for (const coco of this.entities.coconuts) {
        const dx = this.magnetX - coco.x;
        const dy = this.magnetY - coco.y;
        const d = Math.max(18, Math.hypot(dx, dy));
        coco.vx += (dx / d) * 1400 * dt;
        coco.vy += (dy / d) * 1400 * dt;
      }
    }

    // Laser beam continuous burn
    if (this.laser.active) {
      this.laser.pulse += dt * 25;
      this.audio.playLaserPulse(nowMs);
      const tx = this.laser.targetX;
      const ty = this.laser.targetY;
      this.particles.emitFire(tx, ty, 2);
      this.particles.emitSparks(tx, ty, 2, '#f97316');

      if (this.island.oceanFrozen && ty > WATER_LEVEL - 28 && !isOverLand(this.island.currentIsland, tx, centerX)) {
        this.island.freezeTimer -= dt * 6;
        this.particles.emitSteam(tx, WATER_LEVEL - 4, 2);
      }

      for (const guy of this.entities.islanders) {
        if (guy.state === 'DEAD') continue;
        if (Math.hypot(guy.x - tx, guy.y - ty) < 38) {
          const res = igniteIslander(guy);
          if (res === 'ignited') this.audio.playScream();
        }
      }

      for (const palm of this.island.palms) {
        const crown = this.island.getPalmCrownPosition(palm, centerX);
        if (Math.hypot(crown.x - tx, crown.y - ty) < 62 && !palm.burning && !palm.charred) {
          palm.burning = true;
          palm.burnTimer = 7;
        }
      }

      const cf = this.island.getCampfirePosition(centerX);
      if (Math.hypot(cf.x - tx, cf.y - ty) < 42) {
        this.island.campfire.lit = true;
      }

      for (const rex of this.entities.trexes) {
        if (Math.hypot(rex.x - tx, rex.y - ty) < 55) {
          rex.burnTimer = 4;
          rex.hp -= 35 * dt;
          rex.hitFlash = 0.1;
        }
      }
    }
  }
}
