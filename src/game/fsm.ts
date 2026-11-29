import {
  HAT_TYPES,
  IMPACT_LETHAL_SPEED,
  IMPACT_STUN_SPEED,
  SKIN_TONES,
  SKIRT_COLORS,
} from './constants';
import { InteractionActivity, Islander, IslanderState } from './types';

let nextIslanderId = 1;

export function resetIslanderIdCounter(): void {
  nextIslanderId = 1;
}

export function createIslander(x: number, y: number, parachute = false): Islander {
  const id = nextIslanderId++;
  return {
    id,
    x,
    y,
    vx: 0,
    vy: parachute ? 45 : 0,
    angle: 0,
    angularVel: 0,
    facing: Math.random() < 0.5 ? 1 : -1,
    state: parachute ? 'AIRBORNE' : 'IDLE',
    activity: null,
    stateTimer: 1.2 + Math.random() * 2.2,
    actionCooldown: 0,
    hp: 100,
    walkCycle: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 3,
    isBlinking: false,
    scale: 0.92 + Math.random() * 0.16,
    squashX: 1,
    squashY: 1,
    skinColor: SKIN_TONES[id % SKIN_TONES.length],
    skirtColor: SKIRT_COLORS[id % SKIRT_COLORS.length],
    hat: HAT_TYPES[id % HAT_TYPES.length],
    burnTimer: 0,
    freezeTimer: 0,
    shockTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    parachuteOpen: parachute,
    squishLevel: 0,
    drownTimer: 0,
    expression: 'happy',
  };
}

export function setIslanderState(
  islander: Islander,
  next: IslanderState,
  duration = 2.0,
  activity: InteractionActivity | null = null
): void {
  if (islander.state === 'DEAD') return;
  islander.state = next;
  islander.stateTimer = duration;
  islander.activity = activity;

  switch (next) {
    case 'IDLE':
      islander.expression = 'happy';
      islander.angle = 0;
      islander.angularVel = 0;
      break;
    case 'WALKING':
      islander.expression = 'happy';
      islander.angle = 0;
      islander.angularVel = 0;
      break;
    case 'INTERACTING':
      islander.expression = activity === 'sleeping' ? 'sleep' : 'happy';
      islander.angle = 0;
      islander.angularVel = 0;
      break;
    case 'PANICKING':
      islander.expression = 'scared';
      islander.angle = 0;
      break;
    case 'GRABBED':
      islander.expression = 'scared';
      islander.parachuteOpen = false;
      islander.squishLevel = 0;
      break;
    case 'AIRBORNE':
      islander.expression = islander.parachuteOpen ? 'happy' : 'scared';
      break;
    case 'SWIMMING':
      islander.expression = 'scared';
      islander.parachuteOpen = false;
      islander.burnTimer = 0; // water extinguishes fire!
      islander.angle = 0;
      islander.angularVel = 0;
      break;
    case 'BURNING':
      islander.expression = 'scared';
      islander.burnTimer = Math.max(islander.burnTimer, 5.5);
      islander.freezeTimer = 0;
      islander.angle = 0;
      break;
    case 'ELECTROCUTED':
      islander.expression = 'shock';
      islander.shockTimer = 1.35;
      islander.hitFlash = 0.2;
      islander.vx *= 0.2;
      islander.vy = -120;
      break;
    case 'FROZEN':
      islander.expression = 'frozen';
      islander.freezeTimer = 7.5;
      islander.burnTimer = 0;
      islander.angle = 0;
      islander.angularVel = 0;
      break;
    case 'SQUISHED':
      islander.expression = 'dizzy';
      islander.squishLevel = 1;
      islander.squashX = 1.65;
      islander.squashY = 0.32;
      islander.vx = 0;
      islander.vy = 0;
      islander.angle = 0;
      break;
    case 'DEAD':
      islander.expression = 'dead';
      islander.hp = 0;
      islander.burnTimer = 0;
      islander.freezeTimer = 0;
      islander.shockTimer = 0;
      break;
  }
}

export interface ImpactOutcome {
  died: boolean;
  stunned: boolean;
  extinguished: boolean;
}

/**
 * Evaluates landing / collision impact on an islander (pure, deterministic helper).
 */
export function resolveIslanderImpact(
  islander: Islander,
  impactSpeed: number,
  hitWater: boolean
): ImpactOutcome {
  if (islander.state === 'DEAD') {
    return { died: false, stunned: false, extinguished: false };
  }

  if (hitWater) {
    const wasBurning = islander.state === 'BURNING' || islander.burnTimer > 0;
    islander.burnTimer = 0;
    if (islander.state !== 'FROZEN') {
      setIslanderState(islander, 'SWIMMING', 6.0);
    }
    return { died: false, stunned: false, extinguished: wasBurning };
  }

  if (islander.parachuteOpen) {
    islander.parachuteOpen = false;
    islander.squashX = 1.24;
    islander.squashY = 0.78;
    setIslanderState(islander, 'IDLE', 1.6);
    return { died: false, stunned: false, extinguished: false };
  }

  if (islander.state === 'FROZEN') {
    if (impactSpeed > IMPACT_LETHAL_SPEED * 0.85) {
      setIslanderState(islander, 'DEAD', 0.4);
      return { died: true, stunned: false, extinguished: false };
    }
    return { died: false, stunned: false, extinguished: false };
  }

  if (impactSpeed >= IMPACT_LETHAL_SPEED) {
    islander.hp = 0;
    islander.hitFlash = 0.12;
    setIslanderState(islander, 'DEAD', 0.4);
    return { died: true, stunned: false, extinguished: false };
  }

  if (impactSpeed >= IMPACT_STUN_SPEED) {
    islander.hp = Math.max(15, islander.hp - 45);
    islander.stunTimer = 2.0;
    islander.hitFlash = 0.08;
    islander.squashX = 1.35;
    islander.squashY = 0.65;
    islander.expression = 'dizzy';
    if (islander.state === 'AIRBORNE') {
      setIslanderState(islander, 'IDLE', 2.0);
      islander.expression = 'dizzy';
    }
    return { died: false, stunned: true, extinguished: false };
  }

  // Gentle landing
  islander.squashX = 1.2;
  islander.squashY = 0.82;
  if (islander.state === 'AIRBORNE') {
    if (islander.burnTimer > 0) {
      setIslanderState(islander, 'BURNING', islander.burnTimer);
    } else {
      setIslanderState(islander, 'IDLE', 1.2 + Math.random() * 1.4);
    }
  }
  return { died: false, stunned: false, extinguished: false };
}

/**
 * Applies squish (double-click or prolonged ground press). Second squish while already squished is fatal!
 */
export function applySquish(islander: Islander): 'squished' | 'fatal' {
  if (islander.state === 'SQUISHED') {
    setIslanderState(islander, 'DEAD', 0.35);
    return 'fatal';
  }
  setIslanderState(islander, 'SQUISHED', 3.4);
  return 'squished';
}

/**
 * Applies fire ignition; melts frozen islanders first before igniting.
 */
export function igniteIslander(islander: Islander): 'melted' | 'ignited' | 'none' {
  if (islander.state === 'DEAD' || islander.state === 'SWIMMING') return 'none';
  if (islander.state === 'FROZEN') {
    islander.freezeTimer = 0;
    setIslanderState(islander, 'PANICKING', 2.6);
    return 'melted';
  }
  if (islander.state !== 'BURNING') {
    setIslanderState(islander, 'BURNING', 5.5);
    return 'ignited';
  }
  islander.burnTimer = Math.max(islander.burnTimer, 5.0);
  return 'none';
}

/**
 * Determines whether auto-respawn should trigger based on active living population.
 */
export function shouldAutoRespawn(islanders: Islander[], respawnCooldown: number): boolean {
  const alive = islanders.filter((i) => i.state !== 'DEAD').length;
  return alive === 0 && respawnCooldown <= 0;
}
