import { getTerrainHeight } from './physics';
import {
  CampfireState,
  IslandType,
  PalmTree,
  Star,
  SunState,
  VolcanoState,
} from './types';

export class IslandManager {
  public currentIsland: IslandType = 'sand';
  public palms: PalmTree[] = [];
  public campfire: CampfireState = { offsetX: -12, lit: true, burnTimer: 999 };
  public tikiOffsetX = 95;
  public volcano: VolcanoState = {
    erupting: false,
    eruptionTimer: 0,
    rockSpawnTimer: 0,
    rumbleIntensity: 0,
    sacrificeCount: 0,
  };
  public sun: SunState = {
    nightFactor: 0,
    targetNightFactor: 0,
    x: 200,
    y: 138,
    radius: 40,
    baseRadius: 40,
    dragging: false,
    stretching: false,
    heatwave: false,
    heatwaveTimer: 0,
  };
  public oceanFrozen = false;
  public freezeTimer = 0;
  public oceanElectrifiedTimer = 0;
  public oceanStrikeX = 0;
  public waveTime = 0;
  public stars: Star[] = [];

  constructor() {
    this.initStars();
    this.loadIsland('sand');
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 65; i++) {
      this.stars.push({
        x: Math.random(),
        y: 0.04 + Math.random() * 0.52,
        size: 1.2 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public loadIsland(island: IslandType): void {
    this.currentIsland = island;
    this.oceanFrozen = false;
    this.freezeTimer = 0;
    this.oceanElectrifiedTimer = 0;
    this.oceanStrikeX = 0;
    this.volcano = {
      erupting: false,
      eruptionTimer: 0,
      rockSpawnTimer: 0,
      rumbleIntensity: 0,
      sacrificeCount: 0,
    };

    if (island === 'sand') {
      this.palms = [
        {
          id: 1,
          x: -165,
          height: 155,
          lean: -0.26,
          swayPhase: 0,
          swayVel: 0,
          swayOffset: 0,
          coconuts: 3,
          regrowTimer: 0,
          burning: false,
          burnTimer: 0,
          charred: false,
        },
        {
          id: 2,
          x: 162,
          height: 145,
          lean: 0.24,
          swayPhase: 1.7,
          swayVel: 0,
          swayOffset: 0,
          coconuts: 3,
          regrowTimer: 0,
          burning: false,
          burnTimer: 0,
          charred: false,
        },
      ];
      this.campfire = { offsetX: -20, lit: true, burnTimer: 999 };
      this.tikiOffsetX = 96;
    } else {
      // Volcano island: 1 scorched palm on the left rocky shelf, Tiki on right shelf
      this.palms = [
        {
          id: 3,
          x: -205,
          height: 132,
          lean: -0.22,
          swayPhase: 0.6,
          swayVel: 0,
          swayOffset: 0,
          coconuts: 2,
          regrowTimer: 0,
          burning: false,
          burnTimer: 0,
          charred: false,
        },
      ];
      this.campfire = { offsetX: -115, lit: true, burnTimer: 999 };
      this.tikiOffsetX = 185;
    }
  }

  public getTikiPosition(centerX: number): { x: number; y: number } {
    const x = centerX + this.tikiOffsetX;
    const y = getTerrainHeight(this.currentIsland, x, centerX);
    return { x, y };
  }

  public getCampfirePosition(centerX: number): { x: number; y: number } {
    const x = centerX + this.campfire.offsetX;
    const y = getTerrainHeight(this.currentIsland, x, centerX);
    return { x, y };
  }

  public getPalmCrownPosition(palm: PalmTree, centerX: number): { x: number; y: number; baseX: number; baseY: number } {
    const baseX = centerX + palm.x;
    const baseY = getTerrainHeight(this.currentIsland, baseX, centerX);
    const sway = Math.sin(palm.swayPhase) * 8 + palm.swayOffset;
    const topX = baseX + palm.lean * palm.height * 0.45 + sway;
    const topY = baseY - palm.height;
    return { x: topX, y: topY, baseX, baseY };
  }

  public toggleDayNight(): boolean {
    const nextIsNight = this.sun.targetNightFactor < 0.5;
    this.sun.targetNightFactor = nextIsNight ? 1 : 0;
    if (nextIsNight) {
      this.sun.heatwave = false;
      this.sun.heatwaveTimer = 0;
      this.sun.radius = this.sun.baseRadius;
    }
    return nextIsNight;
  }

  public setSunY(y: number): void {
    // Dragging sun down toward horizon transitions to night!
    const clampedY = Math.max(76, Math.min(390, y));
    this.sun.y = clampedY;
    const factor = Math.max(0, Math.min(1, (clampedY - 120) / 210));
    this.sun.nightFactor = factor;
    this.sun.targetNightFactor = factor > 0.55 ? 1 : 0;
    if (factor > 0.45) {
      this.sun.heatwave = false;
      this.sun.radius = this.sun.baseRadius;
    }
  }

  public triggerHeatwave(): void {
    this.sun.heatwave = true;
    this.sun.heatwaveTimer = 8.0;
    this.sun.radius = 68;
    this.sun.targetNightFactor = 0;
    this.oceanFrozen = false;
    this.freezeTimer = 0;
    this.campfire.lit = true;
  }

  public freezeOcean(duration = 12): void {
    this.oceanFrozen = true;
    this.freezeTimer = Math.max(this.freezeTimer, duration);
    this.sun.heatwave = false;
    this.sun.heatwaveTimer = 0;
    this.campfire.lit = false;
    for (const palm of this.palms) {
      palm.burning = false;
      palm.burnTimer = 0;
    }
  }

  public triggerVolcanoEruption(): void {
    this.volcano.erupting = true;
    this.volcano.eruptionTimer = 8.5;
    this.volcano.rockSpawnTimer = 0.05;
    this.volcano.rumbleIntensity = 1.0;
    this.volcano.sacrificeCount += 1;
    this.oceanFrozen = false;
  }

  public update(dt: number, worldWidth: number): void {
    this.waveTime += dt;

    // Position sun X nicely inside upper-left sky unless being dragged
    if (!this.sun.dragging && !this.sun.stretching) {
      const targetX = Math.max(130, worldWidth * 0.16);
      this.sun.x += (targetX - this.sun.x) * Math.min(1, dt * 6);
      this.sun.nightFactor += (this.sun.targetNightFactor - this.sun.nightFactor) * Math.min(1, dt * 3.5);
      // Day sun sits cleanly below top-left HUD at y=138, night moon glides at y=138
      const desiredY = this.sun.nightFactor > 0.5 ? 138 : 138 + this.sun.nightFactor * 165;
      this.sun.y += (desiredY - this.sun.y) * Math.min(1, dt * 4);
    }

    if (this.sun.heatwave) {
      this.sun.heatwaveTimer -= dt;
      if (this.sun.heatwaveTimer <= 0) {
        this.sun.heatwave = false;
      }
    }
    const desiredRadius = this.sun.stretching
      ? this.sun.radius
      : this.sun.heatwave
        ? 68
        : this.sun.baseRadius;
    this.sun.radius += (desiredRadius - this.sun.radius) * Math.min(1, dt * 6);

    // Freeze timer
    if (this.oceanFrozen) {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) {
        this.oceanFrozen = false;
      }
    }

    if (this.oceanElectrifiedTimer > 0) {
      this.oceanElectrifiedTimer = Math.max(0, this.oceanElectrifiedTimer - dt);
    }

    // Palm tree sway & coconut regrow & fire
    for (const palm of this.palms) {
      palm.swayPhase += dt * 1.45;
      // Spring damping for shake offset
      const springForce = -palm.swayOffset * 42 - palm.swayVel * 5.5;
      palm.swayVel += springForce * dt;
      palm.swayOffset += palm.swayVel * dt;

      if (palm.coconuts < 3 && !palm.charred) {
        palm.regrowTimer += dt;
        if (palm.regrowTimer >= 9.0) {
          palm.coconuts += 1;
          palm.regrowTimer = 0;
        }
      }

      if (palm.burning) {
        palm.burnTimer -= dt;
        if (palm.burnTimer <= 0) {
          palm.burning = false;
          palm.charred = true;
          palm.coconuts = 0;
        }
      }
    }

    // Volcano eruption countdown
    if (this.volcano.erupting) {
      this.volcano.eruptionTimer -= dt;
      this.volcano.rumbleIntensity = Math.min(1, this.volcano.eruptionTimer / 2.5);
      if (this.volcano.eruptionTimer <= 0) {
        this.volcano.erupting = false;
        this.volcano.rumbleIntensity = 0;
      }
    }
  }
}
