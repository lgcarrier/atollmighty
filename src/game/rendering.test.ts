import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioManager } from './AudioManager';
import { EntityManager } from './EntityManager';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import { PowerManager } from './PowerManager';
import { WATER_LEVEL } from './constants';
import { getTerrainHeight, getVolcanoCrater } from './physics';
import { lighting } from './rendering/lighting';
import { toWorld, viewport } from './rendering/viewport';
import { waterBounds, waterMode } from './rendering/water';
import { waveHeight } from './rendering/ocean';

function scene() {
  const island = new IslandManager();
  const particles = new ParticleSystem();
  const audio = new AudioManager();
  audio.setMuted(true);
  const callbacks = { addTrauma() {}, addHitstop() {}, onVolcanoSacrifice() {} };
  const entities = new EntityManager(island, particles, audio, callbacks);
  const powers = new PowerManager(island, entities, particles, audio, callbacks);
  entities.reset(1280);
  return { island, particles, entities, powers };
}

test('water defaults to enhanced graphics and honors an explicit opt-out', () => {
  assert.equal(waterMode(''), 'webgpu');
  assert.equal(waterMode('', true), 'webgpu');
  assert.equal(waterMode('', false), 'canvas');
  assert.equal(waterMode('?water=invalid'), 'webgpu');
  assert.equal(waterMode('?water=invalid', false), 'canvas');
});

test('explicit water diagnostics override the saved preference', () => {
  assert.equal(waterMode('?water=canvas', true), 'canvas');
  assert.equal(waterMode('?water=webgl2', true), 'webgl2');
  assert.equal(waterMode('?water=canvas'), 'canvas');
  assert.equal(waterMode('?autostart=1&water=webgpu', false), 'webgpu');
  assert.equal(waterMode('?water=webgl2'), 'webgl2');
});

test('the water strip tracks the viewport through shake, rotation and fractional DPR', () => {
  for (const [w, h] of [
    [1280, 720],
    [390, 844],
    [844, 390],
    [568, 320],
    [2560, 900],
  ]) {
    for (const dpr of [1, 1.25, 2]) {
      const v = viewport(w, h, dpr);
      const buffer = Math.round(h * dpr);
      const bounds = waterBounds(v, buffer);
      assert.equal(bounds.top + bounds.height, buffer);
      assert.ok(bounds.height > 0 && bounds.height < buffer);
      if (w === 1280) assert.equal(bounds.height, 204 * dpr);
      for (const shake of [-16, 0, 16]) {
        const oy = dpr * (v.offsetY + shake * v.scale);
        const scale = dpr * v.scale;
        const y = waveHeight(v.worldWidth / 2, 9.5);
        const pixel = y * scale + oy - bounds.top;
        assert.ok(pixel > 4 * scale && pixel < bounds.height);
        const world = pixel / scale + (bounds.top - oy) / scale;
        assert.ok(Math.abs(world - y) < 1e-6);
      }
    }
  }
});

test('the crater stays centered, picking round-trips and scenery covers full shake', () => {
  for (const [w, h] of [
    [1280, 720],
    [390, 844],
    [844, 390],
    [568, 320],
    [2560, 900],
  ]) {
    for (const dpr of [1, 2]) {
      const v = viewport(w, h, dpr);
      const { worldWidth, scale, offsetX, offsetY } = v;
      assert.ok(worldWidth >= 759.999 && worldWidth <= 1680);
      const crater = getVolcanoCrater(worldWidth / 2);
      const x = crater.x * scale + offsetX,
        y = crater.y * scale + offsetY;
      assert.ok(Math.abs(x - w / 2) < 1e-6);
      const picked = toWorld(v, w / 2, y);
      assert.ok(Math.hypot(picked.x - crater.x, picked.y - crater.y) < 1e-6);
      assert.ok((v.left + 16) * scale + offsetX <= 0 && (v.right - 16) * scale + offsetX >= w);
      assert.ok((v.top + 16) * scale + offsetY <= 0 && (v.bottom - 16) * scale + offsetY >= h);
      if (h < 450) assert.ok(offsetY + 84 * scale >= 53.99);
    }
  }
});

test('one-pixel sun sweep is continuous and reversible across day, sunset and night', () => {
  const island = new IslandManager();
  const sample = (y: number) => {
    island.setSunY(y);
    return lighting(island, 640).color('#1286cd', '#100f3e', '#563782');
  };
  const colors = Array.from({ length: 211 }, (_, i) => sample(i + 120));
  assert.equal(colors[0], '#1286cd');
  assert.equal(colors[105], '#563782');
  assert.equal(colors[210], '#100f3e');
  for (let i = 210; i > 0; i--) {
    assert.equal(sample(i + 120), colors[i]);
    for (const start of [1, 3, 5]) {
      const channel = (hex: string) => parseInt(hex.slice(start, start + 2), 16);
      assert.ok(Math.abs(channel(colors[i]) - channel(colors[i - 1])) <= 4);
    }
  }
});

test('firelight follows blizzard, relighting, heat and island changes', () => {
  const { island, powers } = scene();
  const day = lighting(island, 640);
  assert.ok(day.flame > 0);
  powers.triggerBlizzard(640, 480);
  assert.equal(lighting(island, 640).flame, 0);
  powers.strikeLightning(day.fire.x, day.fire.y, 640);
  assert.ok(lighting(island, 640).flame > 0);
  island.triggerHeatwave();
  assert.equal(island.oceanFrozen, false);
  assert.notEqual(lighting(island, 640).key, day.key);
  island.toggleDayNight();
  island.loadIsland('volcano');
  assert.notEqual(lighting(island, 640).key, day.key);
  assert.notEqual(lighting(island, 640).fire.x, day.fire.x);
});

test('storm hits land at the ground, then an active bolt and its target move together on resize', () => {
  const { entities, powers } = scene();
  const guy = entities.islanders[2];
  const x = guy.x;
  const y = getTerrainHeight('sand', x, 640);
  powers.strikeLightning(x, 520, 640, x - 12, 165);
  const bolt = entities.bolts[0];
  assert.equal(bolt.surface, 'land');
  assert.equal(guy.state, 'ELECTROCUTED');
  assert.deepEqual(bolt.points.at(-1), { x, y });
  entities.recenter(-260, 760 / 1280);
  assert.deepEqual(bolt.points[0], { x: x - 12 - 260, y: 165 });
  assert.deepEqual(bolt.points.at(-1), { x: guy.x, y });
  assert.equal(getTerrainHeight('sand', guy.x, 380), y);
  assert.ok(entities.clouds.every((cloud) => cloud.x >= 0 && cloud.x <= 760));
});

test('sea stays charged after the flash expires and a new strike renews the warning', () => {
  const { island, entities, powers } = scene();
  powers.strikeLightning(995, 485, 640);
  const bolt = entities.bolts[0];
  assert.equal(bolt.surface, 'water');
  assert.equal(bolt.life, 0.24);
  assert.deepEqual(bolt.points.at(-1), { x: 995, y: WATER_LEVEL });
  for (let frame = 0; frame < 15; frame++) {
    island.update(1 / 60, 1280);
    entities.update(1 / 60, 1280, false);
  }
  assert.equal(entities.bolts.length, 0);
  assert.ok(island.oceanElectrifiedTimer > 1);
  powers.strikeLightning(70, 485, 640);
  assert.equal(island.oceanStrikeX, 70);
  assert.equal(island.oceanElectrifiedTimer, 1.4);
  island.update(1.39, 1280);
  assert.ok(island.oceanElectrifiedTimer > 0);
  island.update(0.02, 1280);
  assert.equal(island.oceanElectrifiedTimer, 0);
});

test('ice stops a submerged bolt and sparks at the same point without charging the sea', () => {
  const { island, particles, entities, powers } = scene();
  island.freezeOcean(1);
  powers.strikeLightning(1020, 580, 640);
  const bolt = entities.bolts[0];
  assert.equal(bolt.surface, 'ice');
  assert.equal(island.oceanElectrifiedTimer, 0);
  const end = bolt.points.at(-1)!;
  assert.ok(end.y <= WATER_LEVEL);
  const sparks = particles.pool.filter((p) => p.active && p.kind === 'spark');
  assert.ok(sparks.length > 0 && sparks.every((p) => p.x === end.x && p.y === end.y));
  island.update(1, 1280);
  assert.equal(island.oceanFrozen, false);
  powers.strikeLightning(1020, 580, 640);
  assert.equal(entities.bolts[1].surface, 'water');
});
