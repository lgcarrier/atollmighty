import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCloudsMerge,
  computeFlickVelocity,
  getTerrainHeight,
  isInVolcanoCrater,
  isOverLand,
  stepBodyPhysics,
} from './physics';
import {
  applySquish,
  createIslander,
  igniteIslander,
  resetIslanderIdCounter,
  resolveIslanderImpact,
  setIslanderState,
  shouldAutoRespawn,
} from './fsm';
import { IMPACT_LETHAL_SPEED, IMPACT_STUN_SPEED, WATER_LEVEL } from './constants';
import { Cloud } from './types';

test('terrain height puts island center above water and flanks underwater', () => {
  const centerX = 640;
  assert.ok(getTerrainHeight('sand', centerX, centerX) < WATER_LEVEL - 40);
  assert.equal(isOverLand('sand', centerX, centerX), true);
  assert.equal(isOverLand('sand', 80, centerX), false);
  assert.equal(isOverLand('volcano', centerX, centerX), true);
  assert.equal(isOverLand('volcano', 1220, centerX), false);
});

test('volcano crater hit detection triggers only on volcano island inside rim', () => {
  const centerX = 640;
  assert.equal(isInVolcanoCrater('volcano', centerX, 232, centerX), true);
  assert.equal(isInVolcanoCrater('volcano', centerX + 180, 450, centerX), false);
  assert.equal(isInVolcanoCrater('sand', centerX, 232, centerX), false);
});

test('cloud merge detects overlapping white clouds and ignores two storm clouds', () => {
  const c1: Cloud = {
    id: 1, x: 300, y: 140, vx: 10, width: 120, height: 52, isStorm: false, chargeFlash: 0, grabbed: true, rainTimer: 0,
  };
  const c2: Cloud = {
    id: 2, x: 340, y: 150, vx: -10, width: 120, height: 52, isStorm: false, chargeFlash: 0, grabbed: false, rainTimer: 0,
  };
  const far: Cloud = { ...c2, id: 3, x: 700 };
  assert.equal(canCloudsMerge(c1, c2), true);
  assert.equal(canCloudsMerge(c1, far), false);

  const s1: Cloud = { ...c1, isStorm: true };
  const s2: Cloud = { ...c2, isStorm: true };
  assert.equal(canCloudsMerge(s1, s2), false);
});

test('flick velocity scales with pointer delta and clamps extreme throws', () => {
  const v = computeFlickVelocity([
    { x: 100, y: 400, t: 0.0 },
    { x: 200, y: 300, t: 0.1 },
  ]);
  assert.ok(v.x > 700 && v.y < -700);

  const clamped = computeFlickVelocity([
    { x: 0, y: 0, t: 0.0 },
    { x: 5000, y: -5000, t: 0.02 },
  ]);
  assert.ok(Math.hypot(clamped.x, clamped.y) <= 1451);
});

test('body physics bounces off land, floats in water, and slides on frozen ocean', () => {
  const landY = getTerrainHeight('sand', 640, 640);
  const landed = stepBodyPhysics({
    x: 640,
    y: landY - 10,
    vx: 40,
    vy: 260,
    radius: 16,
    dt: 0.03,
    island: 'sand',
    centerX: 640,
    worldWidth: 1280,
    zeroGravity: false,
    oceanFrozen: false,
  });
  assert.equal(landed.hitGround, true);
  assert.ok(landed.vy < 0);

  const water = stepBodyPhysics({
    x: 100,
    y: WATER_LEVEL + 8,
    vx: 20,
    vy: 140,
    radius: 16,
    dt: 0.03,
    island: 'sand',
    centerX: 640,
    worldWidth: 1280,
    zeroGravity: false,
    oceanFrozen: false,
  });
  assert.equal(water.hitWater, true);

  const ice = stepBodyPhysics({
    x: 100,
    y: WATER_LEVEL - 10,
    vx: 200,
    vy: 60,
    radius: 16,
    dt: 0.03,
    island: 'sand',
    centerX: 640,
    worldWidth: 1280,
    zeroGravity: false,
    oceanFrozen: true,
  });
  assert.equal(ice.hitIce, true);
  assert.equal(ice.hitWater, false);
});

test('islander FSM handles burning extinguish, frozen melt, squish fatal, impact lethality, and auto-respawn', () => {
  resetIslanderIdCounter();
  const guy = createIslander(640, 480);

  // Ignite then drop in water -> extinguished & swimming
  assert.equal(igniteIslander(guy), 'ignited');
  assert.equal(guy.state, 'BURNING');
  const splash = resolveIslanderImpact(guy, 200, true);
  assert.equal(splash.extinguished, true);
  assert.equal(guy.state, 'SWIMMING');

  // Freeze then fire -> melts first
  setIslanderState(guy, 'FROZEN', 6);
  assert.equal(igniteIslander(guy), 'melted');
  assert.equal(guy.state, 'PANICKING');

  // Stun impact vs lethal impact
  setIslanderState(guy, 'AIRBORNE', 2);
  const stun = resolveIslanderImpact(guy, IMPACT_STUN_SPEED + 20, false);
  assert.equal(stun.stunned, true);
  assert.equal(stun.died, false);

  // Double squish is fatal
  assert.equal(applySquish(guy), 'squished');
  assert.equal(guy.state, 'SQUISHED');
  assert.equal(applySquish(guy), 'fatal');
  assert.equal(guy.state, 'DEAD');

  // Auto-respawn triggers when 0 living
  assert.equal(shouldAutoRespawn([guy], 0), true);
  assert.equal(shouldAutoRespawn([guy], 1.2), false);

  // Lethal velocity kills directly
  const guy2 = createIslander(640, 200);
  setIslanderState(guy2, 'AIRBORNE', 2);
  const lethal = resolveIslanderImpact(guy2, IMPACT_LETHAL_SPEED + 40, false);
  assert.equal(lethal.died, true);
  assert.equal(guy2.state, 'DEAD');
});
