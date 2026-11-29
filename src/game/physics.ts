import {
  FLICK_MAX_SPEED,
  GRAVITY,
  ISLAND_HALF_WIDTH,
  VOLCANO_HALF_WIDTH,
  WATER_LEVEL,
  ZERO_GRAVITY,
} from './constants';
import { Cloud, IslandType, PointerSample, Vec2 } from './types';

/**
 * Returns the vertical Y coordinate (canvas Y grows downward) of the terrain surface
 * at world X for the given island type centered at centerX.
 */
export function getTerrainHeight(island: IslandType, x: number, centerX: number): number {
  const dx = x - centerX;
  if (island === 'sand') {
    const hw = ISLAND_HALF_WIDTH;
    const norm = Math.abs(dx) / hw;
    if (norm >= 1.18) {
      return WATER_LEVEL + 130; // ocean seabed
    }
    if (norm >= 1.0) {
      const t = (norm - 1.0) / 0.18;
      return WATER_LEVEL + t * t * 130;
    }
    // Smooth sandy dome: highest in center, gently sloping to beach edge
    const arch = Math.cos((norm * Math.PI) / 2);
    const undulation = Math.sin(dx * 0.022) * 4;
    return WATER_LEVEL - 56 * Math.pow(arch, 0.72) + undulation;
  }

  // Volcano island: wider rocky base with raised ledges and steep flanks
  const hw = VOLCANO_HALF_WIDTH;
  const norm = Math.abs(dx) / hw;
  if (norm >= 1.15) {
    return WATER_LEVEL + 135;
  }
  if (norm >= 1.0) {
    const t = (norm - 1.0) / 0.15;
    return WATER_LEVEL + t * t * 135;
  }
  const arch = Math.cos((norm * Math.PI) / 2);
  const rocky = Math.sin(dx * 0.045) * 5 + Math.cos(dx * 0.09) * 2.5;
  return WATER_LEVEL - 62 * Math.pow(arch, 0.65) + rocky;
}

/**
 * Returns true if world X lies above dry land (surface above WATER_LEVEL - 4).
 */
export function isOverLand(island: IslandType, x: number, centerX: number): boolean {
  return getTerrainHeight(island, x, centerX) < WATER_LEVEL - 4;
}

/**
 * Returns the horizontal playable walking bounds on dry land.
 */
export function getLandBounds(island: IslandType, centerX: number): { minX: number; maxX: number } {
  const hw = island === 'sand' ? ISLAND_HALF_WIDTH - 24 : VOLCANO_HALF_WIDTH - 28;
  return { minX: centerX - hw, maxX: centerX + hw };
}

/**
 * Returns the volcano crater rim center & hit radius in world space.
 */
export function getVolcanoCrater(centerX: number): { x: number; y: number; radiusX: number; radiusY: number } {
  return {
    x: centerX,
    y: 232,
    radiusX: 54,
    radiusY: 36,
  };
}

/**
 * Checks whether a point (e.g. an airborne or dragged islander) is inside the volcano crater sacrifice zone.
 */
export function isInVolcanoCrater(
  island: IslandType,
  x: number,
  y: number,
  centerX: number
): boolean {
  if (island !== 'volcano') return false;
  const crater = getVolcanoCrater(centerX);
  const nx = (x - crater.x) / crater.radiusX;
  const ny = (y - crater.y) / crater.radiusY;
  return nx * nx + ny * ny <= 1.0;
}

/**
 * Computes a smoothed, clamped flick velocity vector from recent pointer samples.
 */
export function computeFlickVelocity(samples: PointerSample[]): Vec2 {
  if (samples.length < 2) return { x: 0, y: 0 };
  const last = samples[samples.length - 1];
  // Look back ~60-110ms for responsive yet smooth flick calculation
  let first = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    first = samples[i];
    if (last.t - first.t >= 0.055) break;
  }
  const dt = Math.max(0.016, last.t - first.t);
  let vx = ((last.x - first.x) / dt) * 0.92;
  let vy = ((last.y - first.y) / dt) * 0.92;
  const speed = Math.hypot(vx, vy);
  if (speed > FLICK_MAX_SPEED) {
    const ratio = FLICK_MAX_SPEED / speed;
    vx *= ratio;
    vy *= ratio;
  }
  return { x: vx, y: vy };
}

/**
 * Checks if two white clouds are close enough to merge into a dark storm cloud.
 */
export function canCloudsMerge(a: Cloud, b: Cloud): boolean {
  if (a.id === b.id) return false;
  if (a.isStorm && b.isStorm) return false;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const thresholdX = (a.width + b.width) * 0.34;
  const thresholdY = (a.height + b.height) * 0.55;
  return Math.abs(dx) < thresholdX && Math.abs(dy) < thresholdY;
}

export interface BodyStepInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  dt: number;
  island: IslandType;
  centerX: number;
  worldWidth: number;
  zeroGravity: boolean;
  oceanFrozen: boolean;
  restitution?: number;
  friction?: number;
}

export interface BodyStepResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hitGround: boolean;
  hitWater: boolean;
  hitIce: boolean;
  hitWall: boolean;
  impactSpeed: number;
}

/**
 * Pure rigid-body integration step against island terrain, ocean/ice surface, and screen boundaries.
 */
export function stepBodyPhysics(input: BodyStepInput): BodyStepResult {
  const {
    dt,
    island,
    centerX,
    worldWidth,
    zeroGravity,
    oceanFrozen,
    radius,
    restitution = 0.42,
    friction = 0.82,
  } = input;

  let { x, y, vx, vy } = input;
  let hitGround = false;
  let hitWater = false;
  let hitIce = false;
  let hitWall = false;
  let impactSpeed = 0;

  const g = zeroGravity ? ZERO_GRAVITY : GRAVITY;
  vy += g * dt;

  // Air drag
  const drag = zeroGravity ? 0.992 : 0.996;
  vx *= Math.pow(drag, dt * 60);
  vy *= Math.pow(drag, dt * 60);

  x += vx * dt;
  y += vy * dt;

  // Screen side boundaries (bounce off walls)
  const pad = radius + 6;
  if (x < pad) {
    x = pad;
    impactSpeed = Math.max(impactSpeed, Math.abs(vx));
    vx = Math.abs(vx) * 0.65;
    hitWall = true;
  } else if (x > worldWidth - pad) {
    x = worldWidth - pad;
    impactSpeed = Math.max(impactSpeed, Math.abs(vx));
    vx = -Math.abs(vx) * 0.65;
    hitWall = true;
  }

  // Ceiling clamp in zero gravity
  if (y < 28) {
    y = 28;
    if (vy < 0) {
      impactSpeed = Math.max(impactSpeed, Math.abs(vy));
      vy = Math.abs(vy) * 0.45;
      hitWall = true;
    }
  }

  const groundY = getTerrainHeight(island, x, centerX);
  const overLand = groundY < WATER_LEVEL - 2;

  if (overLand) {
    if (y + radius >= groundY) {
      impactSpeed = Math.max(impactSpeed, Math.hypot(vx * 0.35, vy));
      y = groundY - radius;
      if (vy > 110) {
        vy = -vy * restitution;
        vx *= friction;
      } else {
        vy = 0;
        vx *= friction;
      }
      hitGround = true;
    }
  } else if (oceanFrozen) {
    // Frozen ocean acts as a slippery ice floor
    const iceY = WATER_LEVEL - 2;
    if (y + radius >= iceY) {
      impactSpeed = Math.max(impactSpeed, Math.hypot(vx * 0.25, vy));
      y = iceY - radius;
      if (vy > 110) {
        vy = -vy * 0.45;
      } else {
        vy = 0;
      }
      vx *= 0.985; // slippery!
      hitIce = true;
      hitGround = true;
    }
  } else {
    // Open ocean: buoyancy and splash
    if (y + radius >= WATER_LEVEL) {
      if (vy > 95) {
        impactSpeed = Math.max(impactSpeed, Math.abs(vy));
      }
      hitWater = true;
      // Buoyancy force pushing back toward WATER_LEVEL
      const depth = y + radius - WATER_LEVEL;
      vy += (-depth * 26 - vy * 5.2) * dt;
      vx *= Math.pow(0.92, dt * 60);
      if (y > WATER_LEVEL + 65) {
        y = WATER_LEVEL + 65;
        vy = Math.min(vy, 0);
      }
    }
  }

  return { x, y, vx, vy, hitGround, hitWater, hitIce, hitWall, impactSpeed };
}
