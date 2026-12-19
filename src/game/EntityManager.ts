import {
  INITIAL_ISLANDERS,
  MAX_ISLANDERS,
  WATER_LEVEL,
} from './constants';
import {
  createIslander,
  igniteIslander,
  resolveIslanderImpact,
  setIslanderState,
  shouldAutoRespawn,
} from './fsm';
import { AudioManager } from './AudioManager';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import {
  canCloudsMerge,
  getLandBounds,
  getTerrainHeight,
  getVolcanoCrater,
  isInVolcanoCrater,
  isOverLand,
  stepBodyPhysics,
} from './physics';
import {
  BeeSwarm,
  Cloud,
  Coconut,
  Crater,
  Ghost,
  Islander,
  LavaRock,
  LightningBolt,
  Meteor,
  PalmTree,
  Shark,
  TRex,
} from './types';

export interface SimCallbacks {
  addTrauma: (amount: number) => void;
  addHitstop: (duration: number) => void;
  onVolcanoSacrifice: () => void;
}

export class EntityManager {
  public islanders: Islander[] = [];
  public coconuts: Coconut[] = [];
  public clouds: Cloud[] = [];
  public sharks: Shark[] = [];
  public trexes: TRex[] = [];
  public bees: BeeSwarm[] = [];
  public meteors: Meteor[] = [];
  public lavaRocks: LavaRock[] = [];
  public craters: Crater[] = [];
  public bolts: LightningBolt[] = [];
  public ghosts: Ghost[] = [];

  private nextId = 100;
  private respawnCooldown = 0;

  constructor(
    private island: IslandManager,
    private particles: ParticleSystem,
    private audio: AudioManager,
    private callbacks: SimCallbacks
  ) {}

  public reset(worldWidth: number): void {
    this.islanders = [];
    this.coconuts = [];
    this.clouds = [];
    this.trexes = [];
    this.bees = [];
    this.meteors = [];
    this.lavaRocks = [];
    this.craters = [];
    this.bolts = [];
    this.ghosts = [];
    this.respawnCooldown = 0;

    const centerX = worldWidth / 2;
    this.spawnInitialIslanders(centerX);
    this.spawnInitialClouds(worldWidth);
    this.initSharks(worldWidth);
  }

  public recenter(delta: number, widthRatio: number): void {
    // Keep the floating clouds in view even when rotating from ultrawide.
    for (const cloud of this.clouds) cloud.x *= widthRatio;
    for (const group of [
      this.islanders, this.trexes, this.bees, this.sharks,
      this.coconuts, this.lavaRocks, this.meteors, this.craters, this.ghosts,
    ]) {
      for (const entity of group) entity.x += delta;
    }
    for (const bolt of this.bolts) {
      for (const point of bolt.points) point.x += delta;
    }
  }

  private spawnInitialIslanders(centerX: number): void {
    // Leave the fire and tiki exposed, with an open lane for the first walker.
    const offsets = this.island.currentIsland === 'sand'
      ? [-130, -69, 14, 55, 210]
      : [-165, -60, 5, 80, 135];
    for (let i = 0; i < INITIAL_ISLANDERS; i++) {
      const x = centerX + offsets[i % offsets.length];
      const y = getTerrainHeight(this.island.currentIsland, x, centerX) - 18;
      const guy = createIslander(x, y, false);
      if (i === 0) {
        guy.facing = -1;
        setIslanderState(guy, 'WALKING', 2.4);
      }
      if (i === 2) setIslanderState(guy, 'INTERACTING', 4.0, 'dancing');
      if (i === 3) setIslanderState(guy, 'INTERACTING', 4.0, 'praying');
      this.islanders.push(guy);
    }
  }

  private spawnInitialClouds(worldWidth: number): void {
    const positions = [
      { x: Math.max(238, worldWidth * 0.25), y: 120, vx: 12 },
      { x: worldWidth * 0.56, y: 95, vx: -10 },
      { x: worldWidth * 0.78, y: 138, vx: 9 },
    ];
    for (const p of positions) {
      this.clouds.push({
        id: this.nextId++,
        x: p.x,
        y: p.y,
        vx: p.vx,
        width: 118,
        height: 48,
        isStorm: false,
        chargeFlash: 0,
        grabbed: false,
        rainTimer: 0,
      });
    }
  }

  private initSharks(worldWidth: number): void {
    this.sharks = [
      {
        x: Math.max(80, worldWidth * 0.14),
        y: WATER_LEVEL + 26,
        vx: 55,
        vy: 0,
        facing: 1,
        state: 'patrol',
        targetId: null,
        chompTimer: 0,
        side: 'left',
      },
      {
        x: Math.min(worldWidth - 80, worldWidth * 0.86),
        y: WATER_LEVEL + 26,
        vx: -55,
        vy: 0,
        facing: -1,
        state: 'patrol',
        targetId: null,
        chompTimer: 0,
        side: 'right',
      },
    ];
  }

  public getLivingCount(): number {
    let count = 0;
    for (const i of this.islanders) {
      if (i.state !== 'DEAD') count++;
    }
    return count;
  }

  public spawnIslanderFromSky(centerX: number, offsetX?: number): Islander | null {
    if (this.getLivingCount() >= MAX_ISLANDERS) return null;
    const ox = offsetX ?? (Math.random() - 0.5) * 320;
    const guy = createIslander(centerX + ox, 45, true);
    guy.vx = (Math.random() - 0.5) * 35;
    guy.vy = 75;
    this.islanders.push(guy);
    this.audio.playPop();
    return guy;
  }

  public killIslander(islander: Islander, withGhost = true): void {
    if (islander.state === 'DEAD') return;
    setIslanderState(islander, 'DEAD', 0.5);
    if (withGhost) {
      this.spawnGhost(islander.x, islander.y - 16);
      this.audio.playGhost();
    }
    // Nearby islanders panic!
    this.triggerNearbyPanic(islander.x, islander.y, 190);
    // Remove dead body cleanly after brief visual beat (or immediately if eaten/sacrificed)
    if (!withGhost) {
      this.islanders = this.islanders.filter((i) => i.id !== islander.id);
    }
  }

  public spawnGhost(x: number, y: number): void {
    this.ghosts.push({
      id: this.nextId++,
      x,
      y,
      baseX: x,
      vy: -58,
      phase: Math.random() * Math.PI * 2,
      life: 3.4,
      maxLife: 3.4,
    });
  }

  public triggerNearbyPanic(x: number, y: number, radius: number): void {
    for (const guy of this.islanders) {
      if (
        guy.state === 'IDLE' ||
        guy.state === 'WALKING' ||
        guy.state === 'INTERACTING'
      ) {
        const d = Math.hypot(guy.x - x, guy.y - y);
        if (d <= radius) {
          setIslanderState(guy, 'PANICKING', 3.2 + Math.random() * 1.5);
          guy.facing = guy.x >= x ? 1 : -1;
        }
      }
    }
  }

  public shakePalm(palm: PalmTree, centerX: number, impulse = 185): boolean {
    palm.swayVel += (Math.random() < 0.5 ? 1 : -1) * impulse;
    if (palm.coconuts > 0 && !palm.charred) {
      palm.coconuts -= 1;
      const crown = this.island.getPalmCrownPosition(palm, centerX);
      this.coconuts.push({
        id: this.nextId++,
        x: crown.x + (Math.random() - 0.5) * 18,
        y: crown.y + 12,
        vx: (Math.random() - 0.5) * 90,
        vy: 30,
        angle: Math.random() * Math.PI * 2,
        angularVel: (Math.random() - 0.5) * 8,
        radius: 10,
        grabbed: false,
        settled: false,
        life: 24,
        inWater: false,
      });
      this.audio.playPop();
      return true;
    }
    return false;
  }

  public spawnLightningBolt(
    x1: number, y1: number, x2: number, y2: number,
    surface: LightningBolt['surface']
  ): void {
    const steps = 10;
    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jitter = (1 - Math.abs(t - 0.5) * 1.4) * 34;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 12,
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ points: pts, life: 0.24, maxLife: 0.24, surface });
  }

  public spawnTRex(centerX: number): void {
    // Limit to 2 active T-Rexes for clarity
    if (this.trexes.length >= 2) {
      this.trexes.shift();
    }
    const spawnX = centerX + (Math.random() < 0.5 ? -150 : 150);
    const groundY = getTerrainHeight(this.island.currentIsland, spawnX, centerX);
    this.trexes.push({
      id: this.nextId++,
      x: spawnX,
      y: groundY - 120,
      vx: 0,
      vy: 40,
      facing: spawnX < centerX ? 1 : -1,
      walkCycle: 0,
      chompTimer: 0,
      life: 22,
      hp: 100,
      grabbed: false,
      airborne: true,
      hitFlash: 0,
      shockTimer: 0,
      burnTimer: 0,
    });
    this.audio.playRoar();
    this.callbacks.addTrauma(0.35);
    this.triggerNearbyPanic(centerX, groundY, 400);
  }

  public spawnBees(x: number, y: number): void {
    if (this.bees.length >= 3) {
      this.bees.shift();
    }
    this.bees.push({
      id: this.nextId++,
      x,
      y,
      vx: 0,
      vy: 0,
      targetId: null,
      life: 16,
      buzzPhase: 0,
    });
    this.audio.playPop();
  }

  public spawnMeteor(targetX: number, targetY: number): void {
    const startX = targetX - 360 - Math.random() * 140;
    const startY = -60;
    const dx = targetX - startX;
    const dy = targetY - startY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = 780;
    this.meteors.push({
      id: this.nextId++,
      x: startX,
      y: startY,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 22,
      angle: Math.atan2(dy, dx),
      active: true,
    });
  }

  public spawnLavaRock(centerX: number): void {
    const crater = getVolcanoCrater(centerX);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.15;
    const speed = 380 + Math.random() * 340;
    this.lavaRocks.push({
      id: this.nextId++,
      x: crater.x + (Math.random() - 0.5) * 44,
      y: crater.y - 6,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 10 + Math.random() * 7,
      angle: Math.random() * Math.PI * 2,
      life: 6.0,
    });
  }

  public update(dt: number, worldWidth: number, zeroGravity: boolean): void {
    const centerX = worldWidth / 2;

    // 1. Auto-respawn if population reaches 0
    if (shouldAutoRespawn(this.islanders, this.respawnCooldown)) {
      this.respawnCooldown = 2.4;
      for (let i = 0; i < 3; i++) {
        this.spawnIslanderFromSky(centerX, (i - 1) * 90);
      }
    } else if (this.respawnCooldown > 0) {
      this.respawnCooldown = Math.max(0, this.respawnCooldown - dt);
    }

    // 2. Heatwave continuous ignition & melt
    if (this.island.sun.heatwave) {
      if (Math.random() < dt * 1.8) {
        for (const palm of this.island.palms) {
          if (!palm.burning && !palm.charred && Math.random() < 0.35) {
            palm.burning = true;
            palm.burnTimer = 7;
          }
        }
      }
      for (const guy of this.islanders) {
        if (guy.state === 'FROZEN') {
          guy.freezeTimer -= dt * 3.5;
        } else if (
          guy.state !== 'BURNING' &&
          guy.state !== 'SWIMMING' &&
          guy.state !== 'DEAD' &&
          Math.random() < dt * 0.45
        ) {
          igniteIslander(guy);
        }
      }
    }

    // 3. Volcano eruption rock emitter
    if (this.island.currentIsland === 'volcano' && this.island.volcano.erupting) {
      this.island.volcano.rockSpawnTimer -= dt;
      if (this.island.volcano.rockSpawnTimer <= 0) {
        this.island.volcano.rockSpawnTimer = 0.28 + Math.random() * 0.25;
        this.spawnLavaRock(centerX);
        const crater = getVolcanoCrater(centerX);
        this.particles.emitSmoke(crater.x, crater.y - 12, 3, true);
        this.particles.emitFire(crater.x, crater.y - 6, 4);
      }
      if (Math.random() < dt * 5) {
        this.callbacks.addTrauma(0.16);
      }
    } else if (this.island.currentIsland === 'volcano' && Math.random() < dt * 3.2) {
      const crater = getVolcanoCrater(centerX);
      this.particles.emitSmoke(crater.x, crater.y - 10, 1, false);
    }

    // 4. Palm tree fire particles & campfire particles
    for (const palm of this.island.palms) {
      if (palm.burning && Math.random() < dt * 18) {
        const crown = this.island.getPalmCrownPosition(palm, centerX);
        this.particles.emitFire(crown.x, crown.y, 1);
        this.particles.emitSmoke(crown.x, crown.y - 12, 1, true);
      }
    }
    if (this.island.campfire.lit && Math.random() < dt * 14) {
      const cf = this.island.getCampfirePosition(centerX);
      this.particles.emitFire(cf.x, cf.y - 8, 1);
    }

    this.updateIslanders(dt, worldWidth, centerX, zeroGravity);
    this.updateClouds(dt, worldWidth);
    this.updateCoconuts(dt, worldWidth, centerX, zeroGravity);
    this.updateSharks(dt, worldWidth, centerX);
    this.updateTRexes(dt, worldWidth, centerX, zeroGravity);
    this.updateBees(dt, centerX);
    this.updateMeteors(dt, centerX);
    this.updateLavaRocks(dt, worldWidth, centerX);
    this.updateFX(dt);
  }

  private updateIslanders(
    dt: number,
    worldWidth: number,
    centerX: number,
    zeroGravity: boolean
  ): void {
    const bounds = getLandBounds(this.island.currentIsland, centerX);
    const isNight = this.island.sun.nightFactor > 0.62;
    const campfire = this.island.getCampfirePosition(centerX);
    const tiki = this.island.getTikiPosition(centerX);

    for (let idx = this.islanders.length - 1; idx >= 0; idx--) {
      const guy = this.islanders[idx];

      // Spring squash back toward 1 (unless squished)
      const targetSX = guy.state === 'SQUISHED' ? 1.65 : 1;
      const targetSY = guy.state === 'SQUISHED' ? 0.32 : 1;
      guy.squashX += (targetSX - guy.squashX) * Math.min(1, dt * 12);
      guy.squashY += (targetSY - guy.squashY) * Math.min(1, dt * 12);

      if (guy.hitFlash > 0) guy.hitFlash = Math.max(0, guy.hitFlash - dt);
      if (guy.stunTimer > 0) {
        guy.stunTimer = Math.max(0, guy.stunTimer - dt);
        if (Math.random() < dt * 4) {
          this.particles.emitStars(guy.x, guy.y - 24, 1);
        }
      }

      // Blinking eyes
      guy.blinkTimer -= dt;
      if (guy.blinkTimer <= 0) {
        guy.isBlinking = !guy.isBlinking;
        guy.blinkTimer = guy.isBlinking ? 0.13 : 2.2 + Math.random() * 2.8;
      }

      // Dead cleanup
      if (guy.state === 'DEAD') {
        guy.stateTimer -= dt;
        if (guy.stateTimer <= 0) {
          this.islanders.splice(idx, 1);
        }
        continue;
      }

      // Volcano crater sacrifice check!
      if (
        (guy.state === 'AIRBORNE' || guy.state === 'GRABBED') &&
        isInVolcanoCrater(this.island.currentIsland, guy.x, guy.y, centerX) &&
        guy.state !== 'GRABBED'
      ) {
        this.particles.emitExplosion(guy.x, guy.y, 1.3);
        this.audio.playScream();
        this.audio.playExplosion(1.3);
        this.island.triggerVolcanoEruption();
        this.callbacks.addTrauma(0.8);
        this.callbacks.addHitstop(0.06);
        this.callbacks.onVolcanoSacrifice();
        this.spawnGhost(guy.x, guy.y - 16);
        this.islanders.splice(idx, 1);
        continue;
      }

      // Grabbed state is positioned by InputManager
      if (guy.state === 'GRABBED') {
        guy.walkCycle += dt * 18;
        guy.angle = Math.sin(guy.walkCycle) * 0.25;
        continue;
      }

      // Zero gravity lifts grounded islanders gently into AIRBORNE
      if (
        zeroGravity &&
        (guy.state === 'IDLE' ||
          guy.state === 'WALKING' ||
          guy.state === 'INTERACTING' ||
          guy.state === 'PANICKING')
      ) {
        guy.vy = -45 - Math.random() * 40;
        guy.angularVel = (Math.random() - 0.5) * 2.5;
        setIslanderState(guy, 'AIRBORNE', 4);
      }

      // State-specific behaviors
      switch (guy.state) {
        case 'ELECTROCUTED': {
          guy.shockTimer -= dt;
          if (Math.random() < dt * 20) {
            this.particles.emitSparks(guy.x, guy.y - 10, 1);
          }
          if (guy.shockTimer <= 0) {
            this.particles.emitSmoke(guy.x, guy.y - 14, 5, true);
            this.killIslander(guy, true);
          }
          break;
        }

        case 'FROZEN': {
          guy.freezeTimer -= dt;
          const step = stepBodyPhysics({
            x: guy.x,
            y: guy.y,
            vx: guy.vx,
            vy: guy.vy,
            radius: 19,
            dt,
            island: this.island.currentIsland,
            centerX,
            worldWidth,
            zeroGravity,
            oceanFrozen: this.island.oceanFrozen,
            restitution: 0.35,
            friction: 0.96,
          });
          guy.x = step.x;
          guy.y = step.y;
          guy.vx = step.vx;
          guy.vy = step.vy;
          if (step.hitGround && step.impactSpeed > 180) {
            const outcome = resolveIslanderImpact(guy, step.impactSpeed, false);
            if (outcome.died) {
              this.particles.emitSnowBurst(guy.x, guy.y, 18);
              this.audio.playFreeze();
              this.killIslander(guy, true);
            }
          }
          if (guy.freezeTimer <= 0) {
            this.particles.emitSteam(guy.x, guy.y, 5);
            setIslanderState(guy, 'IDLE', 1.5);
          }
          break;
        }

        case 'SQUISHED': {
          guy.stateTimer -= dt;
          const gy = getTerrainHeight(this.island.currentIsland, guy.x, centerX);
          if (gy < WATER_LEVEL) guy.y = gy - 7;
          if (guy.stateTimer <= 0) {
            guy.squishLevel = 0;
            this.audio.playPop();
            setIslanderState(guy, 'IDLE', 1.5);
          }
          break;
        }

        case 'AIRBORNE': {
          if (guy.parachuteOpen) {
            guy.vy = Math.min(guy.vy + 200 * dt, 92);
            guy.vx = Math.sin(guy.walkCycle * 1.4) * 28;
            guy.walkCycle += dt * 3;
            guy.angle = Math.sin(guy.walkCycle * 1.4) * 0.14;
            guy.x += guy.vx * dt;
            guy.y += guy.vy * dt;
            const gy = getTerrainHeight(this.island.currentIsland, guy.x, centerX);
            if (guy.y + 18 >= gy && gy < WATER_LEVEL) {
              guy.y = gy - 18;
              resolveIslanderImpact(guy, 50, false);
            } else if (guy.y + 18 >= WATER_LEVEL) {
              guy.parachuteOpen = false;
              this.particles.emitSplash(guy.x, WATER_LEVEL, 0.8);
              this.audio.playSplash(0.8);
              resolveIslanderImpact(guy, 50, true);
            }
            break;
          }

          guy.angle += guy.angularVel * dt;
          guy.walkCycle += dt * 16;
          const step = stepBodyPhysics({
            x: guy.x,
            y: guy.y,
            vx: guy.vx,
            vy: guy.vy,
            radius: 17,
            dt,
            island: this.island.currentIsland,
            centerX,
            worldWidth,
            zeroGravity,
            oceanFrozen: this.island.oceanFrozen,
          });
          guy.x = step.x;
          guy.y = step.y;
          guy.vx = step.vx;
          guy.vy = step.vy;

          if (step.hitWall && step.impactSpeed > 260) {
            this.audio.playBoing(0.8);
            this.particles.emitStars(guy.x, guy.y, 3);
            guy.angularVel = -guy.angularVel * 0.8;
          }

          if (step.hitWater) {
            const intensity = Math.min(1.6, Math.max(0.6, step.impactSpeed / 360));
            this.particles.emitSplash(guy.x, WATER_LEVEL, intensity);
            this.audio.playSplash(intensity);
            const outcome = resolveIslanderImpact(guy, step.impactSpeed, true);
            if (outcome.extinguished) {
              this.particles.emitSteam(guy.x, WATER_LEVEL - 8, 8);
            }
          } else if (step.hitGround) {
            if (step.impactSpeed > 180) {
              this.audio.playBoing(Math.min(1.5, step.impactSpeed / 400));
            }
            const outcome = resolveIslanderImpact(guy, step.impactSpeed, false);
            if (outcome.died) {
              this.callbacks.addTrauma(0.32);
              this.callbacks.addHitstop(0.04);
              this.particles.emitStars(guy.x, guy.y - 12, 8);
              this.audio.playSquish();
              this.killIslander(guy, true);
            } else if (outcome.stunned) {
              this.callbacks.addTrauma(0.16);
              this.particles.emitStars(guy.x, guy.y - 18, 6);
            }
          }
          break;
        }

        case 'SWIMMING': {
          // If ocean froze while swimming -> freeze islander!
          if (this.island.oceanFrozen) {
            setIslanderState(guy, 'FROZEN', 7.5);
            this.particles.emitSnowBurst(guy.x, guy.y, 10);
            break;
          }
          // If ocean is electrified -> electrocute!
          if (this.island.oceanElectrifiedTimer > 0) {
            setIslanderState(guy, 'ELECTROCUTED', 1.35);
            this.audio.playZap();
            break;
          }

          guy.walkCycle += dt * 10;
          guy.drownTimer += dt;
          // Swim weakly toward island center
          const dirToLand = guy.x < centerX ? 1 : -1;
          guy.facing = dirToLand;
          guy.vx += dirToLand * 42 * dt;
          guy.vx *= 0.94;
          guy.x = Math.max(24, Math.min(worldWidth - 24, guy.x + guy.vx * dt));
          guy.y = WATER_LEVEL - 4 + Math.sin(guy.walkCycle * 0.7) * 4;

          if (Math.random() < dt * 3) {
            this.particles.spawn(
              'water',
              guy.x + (Math.random() - 0.5) * 14,
              WATER_LEVEL,
              (Math.random() - 0.5) * 40,
              -45 - Math.random() * 35,
              3,
              1,
              0.4,
              '#bae6fd',
              320
            );
          }

          // Climb back onto beach if close enough to shore
          if (isOverLand(this.island.currentIsland, guy.x, centerX)) {
            guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;
            guy.drownTimer = 0;
            setIslanderState(guy, 'PANICKING', 1.6);
          }
          break;
        }

        case 'BURNING': {
          guy.burnTimer -= dt;
          const speed = 155;
          guy.x += guy.facing * speed * dt;
          guy.walkCycle += dt * 16;

          if (Math.random() < dt * 22) {
            this.particles.emitFire(guy.x, guy.y - 16, 1);
            this.particles.emitSmoke(guy.x, guy.y - 26, 1, true);
          }

          // Spread fire to nearby islanders!
          for (const other of this.islanders) {
            if (other.id !== guy.id && other.state !== 'BURNING' && other.state !== 'DEAD') {
              if (Math.hypot(other.x - guy.x, other.y - guy.y) < 30) {
                igniteIslander(other);
              }
            }
          }

          // Spread fire to palms
          for (const palm of this.island.palms) {
            const px = centerX + palm.x;
            if (!palm.burning && !palm.charred && Math.abs(guy.x - px) < 22) {
              palm.burning = true;
              palm.burnTimer = 7;
            }
          }

          // Running off cliff into water extinguishes fire!
          if (!isOverLand(this.island.currentIsland, guy.x, centerX)) {
            if (this.island.oceanFrozen) {
              guy.facing = guy.x < centerX ? 1 : -1;
            } else {
              guy.vy = -120;
              setIslanderState(guy, 'AIRBORNE', 2);
              break;
            }
          } else {
            guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;
            if (Math.random() < dt * 1.4) guy.facing = guy.facing === 1 ? -1 : 1;
          }

          if (guy.burnTimer <= 0) {
            this.particles.emitSmoke(guy.x, guy.y - 12, 8, true);
            this.killIslander(guy, true);
          }
          break;
        }

        case 'PANICKING': {
          guy.stateTimer -= dt;
          const speed = 135;
          guy.x += guy.facing * speed * dt;
          guy.walkCycle += dt * 14;
          if (guy.x < bounds.minX - 10) {
            if (Math.random() < 0.25 && !this.island.oceanFrozen) {
              // Occasionally panic right into the water!
              guy.vy = -130;
              guy.vx = -90;
              setIslanderState(guy, 'AIRBORNE', 2);
              break;
            }
            guy.x = bounds.minX - 10;
            guy.facing = 1;
          } else if (guy.x > bounds.maxX + 10) {
            if (Math.random() < 0.25 && !this.island.oceanFrozen) {
              guy.vy = -130;
              guy.vx = 90;
              setIslanderState(guy, 'AIRBORNE', 2);
              break;
            }
            guy.x = bounds.maxX + 10;
            guy.facing = -1;
          }
          guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;
          if (guy.stateTimer <= 0) {
            setIslanderState(guy, 'IDLE', 1.4 + Math.random() * 1.5);
          }
          break;
        }

        case 'WALKING': {
          guy.stateTimer -= dt;
          const speed = 46;
          guy.x += guy.facing * speed * dt;
          guy.walkCycle += dt * 7.5;
          if (guy.x <= bounds.minX) {
            guy.x = bounds.minX;
            guy.facing = 1;
            // Chance to fish at shoreline
            if (Math.random() < 0.35 && !isNight) {
              guy.facing = -1;
              setIslanderState(guy, 'INTERACTING', 4.5, 'fishing');
              break;
            }
          } else if (guy.x >= bounds.maxX) {
            guy.x = bounds.maxX;
            guy.facing = -1;
            if (Math.random() < 0.35 && !isNight) {
              guy.facing = 1;
              setIslanderState(guy, 'INTERACTING', 4.5, 'fishing');
              break;
            }
          }
          guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;

          // Check nearby settled coconut to eat!
          for (let c = this.coconuts.length - 1; c >= 0; c--) {
            const coco = this.coconuts[c];
            if (coco.settled && !coco.grabbed && Math.abs(coco.x - guy.x) < 22) {
              this.coconuts.splice(c, 1);
              setIslanderState(guy, 'INTERACTING', 3.2, 'eating');
              break;
            }
          }

          if (guy.state === 'WALKING' && guy.stateTimer <= 0) {
            this.chooseNextCalmBehavior(guy, isNight, campfire.x, tiki.x);
          }
          break;
        }

        case 'INTERACTING': {
          guy.stateTimer -= dt;
          guy.walkCycle += dt * (guy.activity === 'dancing' ? 9 : 2.5);
          guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;
          if (guy.activity === 'sleeping' && !isNight) {
            setIslanderState(guy, 'IDLE', 1.2);
          } else if (guy.stateTimer <= 0) {
            setIslanderState(guy, 'IDLE', 1.2 + Math.random() * 1.6);
          }
          break;
        }

        case 'IDLE':
        default: {
          guy.stateTimer -= dt;
          guy.y = getTerrainHeight(this.island.currentIsland, guy.x, centerX) - 18;
          if (guy.stunTimer <= 0 && guy.expression === 'dizzy') {
            guy.expression = 'happy';
          }
          if (guy.stateTimer <= 0 && guy.stunTimer <= 0) {
            this.chooseNextCalmBehavior(guy, isNight, campfire.x, tiki.x);
          }
          break;
        }
      }
    }
  }

  private chooseNextCalmBehavior(
    guy: Islander,
    isNight: boolean,
    campfireX: number,
    tikiX: number
  ): void {
    if (isNight && Math.random() < 0.55) {
      setIslanderState(guy, 'INTERACTING', 5.0 + Math.random() * 4, 'sleeping');
      return;
    }
    const r = Math.random();
    if (r < 0.55) {
      guy.facing = Math.random() < 0.5 ? 1 : -1;
      setIslanderState(guy, 'WALKING', 2.0 + Math.random() * 3.0);
    } else if (r < 0.75 && this.island.campfire.lit && Math.abs(guy.x - campfireX) < 110) {
      guy.facing = guy.x < campfireX ? 1 : -1;
      setIslanderState(guy, 'INTERACTING', 4.0, 'dancing');
    } else if (r < 0.9 && Math.abs(guy.x - tikiX) < 120) {
      guy.facing = guy.x < tikiX ? 1 : -1;
      setIslanderState(guy, 'INTERACTING', 3.6, 'praying');
    } else {
      setIslanderState(guy, 'IDLE', 1.6 + Math.random() * 2.2);
    }
  }

  private updateClouds(dt: number, worldWidth: number): void {
    // Keep at least 2 clouds available so user can always merge clouds
    if (this.clouds.length < 2) {
      this.clouds.push({
        id: this.nextId++,
        x: -70,
        y: 95 + Math.random() * 65,
        vx: 14 + Math.random() * 8,
        width: 118,
        height: 48,
        isStorm: false,
        chargeFlash: 0,
        grabbed: false,
        rainTimer: 0,
      });
    }

    for (const c of this.clouds) {
      if (c.chargeFlash > 0) c.chargeFlash = Math.max(0, c.chargeFlash - dt);
      if (!c.grabbed) {
        c.x += c.vx * dt;
        if (c.x > worldWidth + 90) c.x = -85;
        if (c.x < -90) c.x = worldWidth + 85;
      }
      if (c.isStorm) {
        c.rainTimer += dt;
        if (c.rainTimer > 0.14) {
          c.rainTimer = 0;
          this.particles.spawn(
            'water',
            c.x + (Math.random() - 0.5) * c.width * 0.75,
            c.y + c.height * 0.4,
            -20,
            260,
            2.2,
            1.5,
            0.55,
            '#93c5fd',
            180
          );
        }
      }
    }

    // Check cloud merges (two white clouds -> dark storm cloud!)
    for (let i = 0; i < this.clouds.length; i++) {
      for (let j = i + 1; j < this.clouds.length; j++) {
        const a = this.clouds[i];
        const b = this.clouds[j];
        if ((a.grabbed || b.grabbed) && canCloudsMerge(a, b)) {
          const target = a.grabbed ? a : b;
          const otherIdx = a.grabbed ? j : i;
          target.isStorm = true;
          target.width = 148;
          target.height = 60;
          target.chargeFlash = 0.5;
          this.clouds.splice(otherIdx, 1);
          this.particles.emitSparks(target.x, target.y, 14, '#fde047');
          this.audio.playThunder();
          this.callbacks.addTrauma(0.18);
          return;
        }
      }
    }
  }

  private updateCoconuts(
    dt: number,
    worldWidth: number,
    centerX: number,
    zeroGravity: boolean
  ): void {
    for (let i = this.coconuts.length - 1; i >= 0; i--) {
      const c = this.coconuts[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.coconuts.splice(i, 1);
        continue;
      }
      if (c.grabbed) continue;

      const step = stepBodyPhysics({
        x: c.x,
        y: c.y,
        vx: c.vx,
        vy: c.vy,
        radius: c.radius,
        dt,
        island: this.island.currentIsland,
        centerX,
        worldWidth,
        zeroGravity,
        oceanFrozen: this.island.oceanFrozen,
        restitution: 0.48,
        friction: 0.85,
      });

      c.x = step.x;
      c.y = step.y;
      c.vx = step.vx;
      c.vy = step.vy;
      c.angle += c.vx * dt * 0.06;
      c.inWater = step.hitWater;
      c.settled = step.hitGround && Math.abs(c.vy) < 20 && Math.abs(c.vx) < 25;

      if (step.hitWater && step.impactSpeed > 120) {
        this.particles.emitSplash(c.x, WATER_LEVEL, 0.5);
        this.audio.playSplash(0.45);
      }

      // Bonk islanders if moving fast!
      const speed = Math.hypot(c.vx, c.vy);
      if (speed > 170) {
        for (const guy of this.islanders) {
          if (guy.state === 'DEAD' || guy.state === 'GRABBED') continue;
          if (Math.hypot(guy.x - c.x, guy.y - 8 - c.y) < 24) {
            guy.stunTimer = 2.4;
            guy.expression = 'dizzy';
            guy.squashX = 1.3;
            guy.squashY = 0.72;
            c.vy = -190;
            c.vx = (c.x < guy.x ? -1 : 1) * 120;
            this.particles.emitStars(guy.x, guy.y - 24, 6);
            this.audio.playBonk();
            break;
          }
        }
      }
    }
  }

  private updateSharks(dt: number, worldWidth: number, centerX: number): void {
    const landBounds = getLandBounds(this.island.currentIsland, centerX);
    for (const shark of this.sharks) {
      if (shark.chompTimer > 0) shark.chompTimer = Math.max(0, shark.chompTimer - dt);

      const minX = shark.side === 'left' ? 36 : landBounds.maxX + 68;
      const maxX = shark.side === 'left' ? landBounds.minX - 68 : worldWidth - 36;
      if (maxX <= minX + 20) continue;

      // Frozen ocean forces shark beneath ice
      if (this.island.oceanFrozen) {
        shark.y += (WATER_LEVEL + 48 - shark.y) * Math.min(1, dt * 4);
        shark.x += shark.facing * 42 * dt;
        if (shark.x < minX) {
          shark.x = minX;
          shark.facing = 1;
        } else if (shark.x > maxX) {
          shark.x = maxX;
          shark.facing = -1;
        }
        continue;
      }

      // Look for swimming islander on this shark's side
      let target: Islander | null = null;
      let bestDist = Infinity;
      for (const guy of this.islanders) {
        if (guy.state === 'SWIMMING') {
          const onSide =
            (shark.side === 'left' && guy.x < centerX) ||
            (shark.side === 'right' && guy.x >= centerX);
          if (!onSide) continue;
          const d = Math.abs(guy.x - shark.x);
          if (d < bestDist) {
            bestDist = d;
            target = guy;
          }
        }
      }

      if (target) {
        shark.state = 'chase';
        const dir = target.x >= shark.x ? 1 : -1;
        shark.facing = dir;
        shark.x += dir * 215 * dt;
        shark.y += (WATER_LEVEL + 6 - shark.y) * Math.min(1, dt * 7);

        if (Math.abs(target.x - shark.x) < 28) {
          // CHOMP!
          shark.chompTimer = 0.65;
          this.particles.emitSplash(target.x, WATER_LEVEL, 1.5);
          this.particles.emitChomp(target.x, WATER_LEVEL - 8);
          this.audio.playChomp();
          this.audio.playSplash(1.3);
          this.callbacks.addTrauma(0.32);
          this.callbacks.addHitstop(0.04);
          this.spawnGhost(target.x, WATER_LEVEL - 24);
          this.killIslander(target, false);
        }
      } else {
        shark.state = 'patrol';
        shark.y += (WATER_LEVEL + 22 - shark.y) * Math.min(1, dt * 4);
        shark.x += shark.facing * 58 * dt;
        if (shark.x <= minX) {
          shark.x = minX;
          shark.facing = 1;
        } else if (shark.x >= maxX) {
          shark.x = maxX;
          shark.facing = -1;
        }
      }
    }
  }

  private updateTRexes(
    dt: number,
    worldWidth: number,
    centerX: number,
    zeroGravity: boolean
  ): void {
    const bounds = getLandBounds(this.island.currentIsland, centerX);
    for (let i = this.trexes.length - 1; i >= 0; i--) {
      const rex = this.trexes[i];
      rex.life -= dt;
      if (rex.hitFlash > 0) rex.hitFlash = Math.max(0, rex.hitFlash - dt);
      if (rex.chompTimer > 0) rex.chompTimer = Math.max(0, rex.chompTimer - dt);
      if (rex.shockTimer > 0) {
        rex.shockTimer -= dt;
        if (Math.random() < dt * 20) this.particles.emitSparks(rex.x, rex.y - 36, 2);
        continue;
      }
      if (rex.burnTimer > 0) {
        rex.burnTimer -= dt;
        if (Math.random() < dt * 16) this.particles.emitFire(rex.x, rex.y - 38, 1);
      }

      if (rex.life <= 0 || rex.hp <= 0) {
        this.particles.emitSmoke(rex.x, rex.y - 32, 10, false);
        this.trexes.splice(i, 1);
        continue;
      }

      if (rex.grabbed) {
        rex.walkCycle += dt * 14;
        continue;
      }

      if (rex.airborne || zeroGravity) {
        const step = stepBodyPhysics({
          x: rex.x,
          y: rex.y,
          vx: rex.vx,
          vy: rex.vy,
          radius: 34,
          dt,
          island: this.island.currentIsland,
          centerX,
          worldWidth,
          zeroGravity,
          oceanFrozen: this.island.oceanFrozen,
          restitution: 0.3,
        });
        rex.x = step.x;
        rex.y = step.y;
        rex.vx = step.vx;
        rex.vy = step.vy;
        if (step.hitWater) {
          this.particles.emitSplash(rex.x, WATER_LEVEL, 1.8);
          this.audio.playSplash(1.6);
          this.trexes.splice(i, 1);
          continue;
        }
        if (step.hitGround && Math.abs(rex.vy) < 40) {
          rex.airborne = false;
          this.callbacks.addTrauma(0.25);
        }
        continue;
      }

      // Hunt nearest living islander on land
      let prey: Islander | null = null;
      let bestDist = Infinity;
      for (const guy of this.islanders) {
        if (guy.state === 'DEAD' || guy.state === 'SWIMMING' || guy.state === 'GRABBED') continue;
        const d = Math.abs(guy.x - rex.x);
        if (d < bestDist) {
          bestDist = d;
          prey = guy;
        }
      }

      const speed = 108;
      if (prey) {
        rex.facing = prey.x >= rex.x ? 1 : -1;
        rex.x += rex.facing * speed * dt;
        rex.walkCycle += dt * 8.5;
        if (bestDist < 140) {
          this.triggerNearbyPanic(rex.x, rex.y, 160);
        }
        if (bestDist < 36 && Math.abs(prey.y - rex.y) < 55) {
          rex.chompTimer = 0.55;
          this.particles.emitChomp(prey.x, prey.y - 10);
          this.audio.playChomp();
          this.callbacks.addTrauma(0.28);
          this.callbacks.addHitstop(0.04);
          this.spawnGhost(prey.x, prey.y - 26);
          this.killIslander(prey, false);
        }
      } else {
        rex.x += rex.facing * 52 * dt;
        rex.walkCycle += dt * 5;
      }

      if (rex.x < bounds.minX + 14) {
        rex.x = bounds.minX + 14;
        rex.facing = 1;
      } else if (rex.x > bounds.maxX - 14) {
        rex.x = bounds.maxX - 14;
        rex.facing = -1;
      }
      rex.y = getTerrainHeight(this.island.currentIsland, rex.x, centerX) - 34;
    }
  }

  private updateBees(dt: number, centerX: number): void {
    for (let i = this.bees.length - 1; i >= 0; i--) {
      const swarm = this.bees[i];
      swarm.life -= dt;
      swarm.buzzPhase += dt * 18;
      if (swarm.life <= 0) {
        this.bees.splice(i, 1);
        continue;
      }

      let target: Islander | null = null;
      let bestDist = Infinity;
      for (const guy of this.islanders) {
        if (guy.state === 'DEAD' || guy.state === 'SWIMMING') continue;
        const d = Math.hypot(guy.x - swarm.x, guy.y - swarm.y);
        if (d < bestDist) {
          bestDist = d;
          target = guy;
        }
      }

      if (target) {
        const tx = target.x;
        const ty = target.y - 24;
        const dx = tx - swarm.x;
        const dy = ty - swarm.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        swarm.vx += (dx / d) * 420 * dt;
        swarm.vy += (dy / d) * 420 * dt;
        swarm.vx *= 0.92;
        swarm.vy *= 0.92;
        swarm.x += swarm.vx * dt;
        swarm.y += swarm.vy * dt;

        if (d < 46) {
          // Make the victim panic & sprint toward the water!
          if (target.state !== 'PANICKING' && target.state !== 'GRABBED' && target.state !== 'AIRBORNE') {
            setIslanderState(target, 'PANICKING', 3.0);
            target.facing = target.x < centerX ? -1 : 1; // run toward ocean!
          }
          if (Math.random() < dt * 2.5) {
            this.particles.emitStars(target.x, target.y - 20, 1);
            this.audio.playScream();
          }
        }
      } else {
        // Hover idly
        swarm.x += Math.cos(swarm.buzzPhase * 0.2) * 50 * dt;
        swarm.y += Math.sin(swarm.buzzPhase * 0.3) * 30 * dt;
      }
    }
  }

  private updateMeteors(dt: number, centerX: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      this.particles.emitFire(m.x, m.y, 2);
      this.particles.emitSmoke(m.x - m.vx * 0.02, m.y - m.vy * 0.02, 1, true);

      const groundY = getTerrainHeight(this.island.currentIsland, m.x, centerX);
      const hitLand = groundY < WATER_LEVEL && m.y + m.radius >= groundY;
      const hitWater = groundY >= WATER_LEVEL && m.y + m.radius >= WATER_LEVEL;

      if (hitLand || hitWater) {
        const impactY = hitLand ? groundY : WATER_LEVEL;
        this.particles.emitExplosion(m.x, impactY, 1.5);
        if (hitWater) {
          this.particles.emitSplash(m.x, WATER_LEVEL, 2.0);
          this.particles.emitSteam(m.x, WATER_LEVEL - 10, 14);
          this.island.oceanFrozen = false;
        } else {
          this.craters.push({
            x: m.x,
            y: impactY,
            radius: 42,
            life: 10,
            maxLife: 10,
          });
        }
        this.audio.playExplosion(1.4);
        this.callbacks.addTrauma(0.75);
        this.callbacks.addHitstop(0.06);

        // Shockwave on islanders, palms, campfire, T-Rex
        this.applyBlastShockwave(m.x, impactY, 155, 620, centerX, true);
        this.meteors.splice(i, 1);
      }
    }
  }

  private updateLavaRocks(dt: number, worldWidth: number, centerX: number): void {
    for (let i = this.lavaRocks.length - 1; i >= 0; i--) {
      const r = this.lavaRocks[i];
      r.life -= dt;
      r.vy += 900 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.angle += dt * 6;
      if (Math.random() < dt * 25) {
        this.particles.emitFire(r.x, r.y, 1);
      }

      const groundY = getTerrainHeight(this.island.currentIsland, r.x, centerX);
      const hitLand = groundY < WATER_LEVEL && r.y + r.radius >= groundY;
      const hitWater = groundY >= WATER_LEVEL && r.y + r.radius >= WATER_LEVEL;
      if (hitLand || hitWater || r.x < -40 || r.x > worldWidth + 40 || r.life <= 0) {
        if (hitLand) {
          this.particles.emitExplosion(r.x, groundY, 0.75);
          this.audio.playExplosion(0.6);
          this.applyBlastShockwave(r.x, groundY, 75, 360, centerX, true);
        } else if (hitWater) {
          this.particles.emitSplash(r.x, WATER_LEVEL, 0.9);
          this.particles.emitSteam(r.x, WATER_LEVEL - 6, 6);
          this.audio.playSplash(0.7);
        }
        this.lavaRocks.splice(i, 1);
      }
    }
  }

  public applyBlastShockwave(
    x: number,
    y: number,
    radius: number,
    force: number,
    centerX: number,
    ignite: boolean
  ): void {
    for (const guy of this.islanders) {
      if (guy.state === 'DEAD') continue;
      const dx = guy.x - x;
      const dy = guy.y - y;
      const d = Math.hypot(dx, dy);
      if (d < radius) {
        const falloff = 1 - d / radius;
        const dir = dx >= 0 ? 1 : -1;
        guy.vx = dir * (160 + force * falloff * 0.75);
        guy.vy = -260 - force * falloff * 0.85;
        guy.angularVel = dir * 10;
        if (d < radius * 0.35 && force > 500) {
          this.killIslander(guy, true);
        } else {
          setIslanderState(guy, 'AIRBORNE', 2.4);
          if (ignite && Math.random() < 0.75) {
            guy.burnTimer = 5.0;
          }
        }
      }
    }

    for (const palm of this.island.palms) {
      const px = centerX + palm.x;
      if (Math.abs(px - x) < radius) {
        this.shakePalm(palm, centerX, 240);
        if (ignite && !palm.charred) {
          palm.burning = true;
          palm.burnTimer = 7;
        }
      }
    }

    const cf = this.island.getCampfirePosition(centerX);
    if (ignite && Math.abs(cf.x - x) < radius) {
      this.island.campfire.lit = true;
    }

    for (const rex of this.trexes) {
      const d = Math.hypot(rex.x - x, rex.y - y);
      if (d < radius) {
        rex.hp -= 45;
        rex.hitFlash = 0.15;
        if (ignite) rex.burnTimer = 4;
      }
    }
  }

  private updateFX(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }
    for (let i = this.craters.length - 1; i >= 0; i--) {
      this.craters[i].life -= dt;
      if (this.craters[i].life <= 0) this.craters.splice(i, 1);
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= dt;
      g.phase += dt * 4;
      g.y += g.vy * dt;
      g.x = g.baseX + Math.sin(g.phase) * 16;
      if (g.life <= 0) this.ghosts.splice(i, 1);
    }
  }
}
