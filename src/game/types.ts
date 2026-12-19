export type GameMode = 'title' | 'playing' | 'paused';

export type IslandType = 'sand' | 'volcano';

export type PowerType =
  | 'hand'
  | 'lightning'
  | 'tornado'
  | 'meteor'
  | 'gravity'
  | 'laser'
  | 'blizzard'
  | 'trex'
  | 'bees';

export type IslanderState =
  | 'IDLE'
  | 'WALKING'
  | 'INTERACTING'
  | 'PANICKING'
  | 'GRABBED'
  | 'AIRBORNE'
  | 'SWIMMING'
  | 'BURNING'
  | 'ELECTROCUTED'
  | 'FROZEN'
  | 'SQUISHED'
  | 'DEAD';

export type InteractionActivity = 'fishing' | 'eating' | 'dancing' | 'praying' | 'sleeping';

export type HatType = 'none' | 'leaf' | 'feather' | 'flower' | 'bandana' | 'crown';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Islander {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  facing: 1 | -1;
  state: IslanderState;
  activity: InteractionActivity | null;
  stateTimer: number;
  actionCooldown: number;
  hp: number;
  walkCycle: number;
  blinkTimer: number;
  isBlinking: boolean;
  scale: number;
  squashX: number;
  squashY: number;
  skinColor: string;
  skirtColor: string;
  hat: HatType;
  burnTimer: number;
  freezeTimer: number;
  shockTimer: number;
  stunTimer: number;
  hitFlash: number;
  parachuteOpen: boolean;
  squishLevel: number; // 0 = normal, 1 = fully squished
  drownTimer: number;
  expression: 'happy' | 'neutral' | 'scared' | 'dizzy' | 'dead' | 'sleep' | 'shock' | 'frozen';
}

export interface PalmTree {
  id: number;
  x: number; // offset from island center
  height: number;
  lean: number; // -1 to 1 lean direction
  swayPhase: number;
  swayVel: number;
  swayOffset: number;
  coconuts: number;
  regrowTimer: number;
  burning: boolean;
  burnTimer: number;
  charred: boolean;
}

export interface Coconut {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  radius: number;
  grabbed: boolean;
  settled: boolean;
  life: number;
  inWater: boolean;
}

export interface Cloud {
  id: number;
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  isStorm: boolean;
  chargeFlash: number;
  grabbed: boolean;
  rainTimer: number;
}

export interface Shark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: 'patrol' | 'chase' | 'leap' | 'retreat';
  targetId: number | null;
  chompTimer: number;
  side: 'left' | 'right';
}

export interface TRex {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  walkCycle: number;
  chompTimer: number;
  life: number;
  hp: number;
  grabbed: boolean;
  airborne: boolean;
  hitFlash: number;
  shockTimer: number;
  burnTimer: number;
}

export interface BeeSwarm {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number | null;
  life: number;
  buzzPhase: number;
}

export interface Meteor {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  active: boolean;
}

export interface LavaRock {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  life: number;
}

export interface Crater {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface LightningBolt {
  points: Vec2[];
  life: number;
  maxLife: number;
  surface: 'land' | 'water' | 'ice';
}

export interface Ghost {
  id: number;
  x: number;
  y: number;
  baseX: number;
  vy: number;
  phase: number;
  life: number;
  maxLife: number;
}

export interface Star {
  x: number; // 0..1 normalized
  y: number; // 0..0.6 normalized
  size: number;
  phase: number;
}

export interface VolcanoState {
  erupting: boolean;
  eruptionTimer: number;
  rockSpawnTimer: number;
  rumbleIntensity: number;
  sacrificeCount: number;
}

export interface CampfireState {
  offsetX: number;
  lit: boolean;
  burnTimer: number;
}

export interface SunState {
  /** 0 = high noon, 1 = deep night */
  nightFactor: number;
  targetNightFactor: number;
  x: number;
  y: number;
  radius: number;
  baseRadius: number;
  dragging: boolean;
  stretching: boolean;
  heatwave: boolean;
  heatwaveTimer: number;
}

export interface TornadoState {
  active: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  phase: number;
  strength: number;
}

export interface LaserState {
  active: boolean;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  pulse: number;
}

export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

export interface HudSnapshot {
  mode: GameMode;
  population: number;
  island: IslandType;
  power: PowerType;
  isNight: boolean;
  zeroGravity: boolean;
  muted: boolean;
  frozenOcean: boolean;
  heatwave: boolean;
  erupting: boolean;
  sacrifices: number;
}
