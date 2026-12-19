// Deterministic production-build screenshots. Run separately from the real-clock benchmark.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';

const out = process.env.FRAME_DIR || 'coverage/water';
await mkdir(out, { recursive: true });

function controlledClock() {
  let id = 0;
  let tick = 0;
  let seed = 1147;
  const queue = new Map();
  window.resetSeed = () => {
    seed = 1147;
  };
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  performance.now = () => (tick * 1000) / 60;
  window.requestAnimationFrame = (callback) => {
    queue.set(++id, callback);
    return id;
  };
  window.cancelAnimationFrame = (handle) => queue.delete(handle);
  window.advance = (count) => {
    for (let i = 0; i < count; i++) {
      const current = [...queue.values()];
      queue.clear();
      tick++;
      for (const callback of current) callback(performance.now());
    }
  };
}

async function capture(browser, url, backend) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  const frames = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource:'))
      errors.push(msg.text());
  });
  const step = (n) => page.evaluate((n) => window.advance(n), n);
  const key = (k) => page.keyboard.press(k);
  const button = async (name) => {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await wait(60);
  };
  async function shot(name) {
    await wait(140);
    const meta = await page.evaluate(() => {
      const base = document.querySelector('canvas');
      const water = document.querySelector('[data-layer="water"]');
      return {
        mode: base.dataset.water,
        tick: Math.round(performance.now() * 0.06),
        buffer: [base.width, base.height],
        water: water && !water.hidden ? [water.width, water.height] : null,
        population: document.querySelector('[data-testid="population-count"]')?.textContent,
      };
    });
    assert.equal(meta.mode, backend);
    assert.equal(Boolean(meta.water), backend !== 'canvas' && name !== 'ice');
    await page.screenshot({ path: join(out, backend + '-' + name + '.png') });
    frames.push({ name, ...meta });
  }

  await page.addInitScript(controlledClock);
  await page.goto(url + '?autostart=1&water=' + backend);
  await page.waitForFunction(
    () => document.querySelector('canvas')?.dataset.waterStatus,
    undefined,
    { polling: 50 }
  );
  await key('m');
  await page.evaluate(() => document.fonts.ready);
  let warm = 0;
  while (
    (await page.getByTestId('game-canvas').getAttribute('data-water-status')) === 'loading' &&
    warm < 59
  ) {
    await wait(75);
    await step(1);
    warm++;
  }
  await step(59 - warm);
  assert.equal(await page.getByTestId('game-canvas').getAttribute('data-water'), backend);
  // Start the reflection upload cadence on a known tick, independent of
  // how many warmup frames the adapter and shader compilation needed.
  await button('Île du Volcan');
  await step(1);
  await button('Île de Sable');
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.resetSeed());
  await key('r');
  await step(90);
  await shot('day');
  await button('Réduire la barre de pouvoirs');
  await shot('shore');
  await page.mouse.move(205, 138);
  await page.mouse.down();
  await page.mouse.move(205, 225);
  await step(3);
  await shot('dusk');
  await page.mouse.move(205, 330);
  await page.mouse.up();
  await step(105);
  await shot('night');
  await key('2');
  await page.mouse.click(995, 485);
  await step(1);
  await shot('bolt');
  await step(23);
  await shot('charged');
  await key('7');
  await page.mouse.click(640, 477);
  await step(30);
  await shot('ice');

  // Thaw via laser. Once warm again, the same water layer must resume.
  await key('6');
  await page.mouse.move(1120, 562);
  await page.mouse.down();
  await step(135);
  await page.mouse.up();
  await step(14);
  await shot('thaw');
  await key('1');
  await button('Passer au Jour');
  await step(130);
  await button('Île du Volcan');
  await step(30);
  await page.mouse.move(645, 465);
  await page.mouse.down();
  await page.mouse.move(640, 232);
  await step(16);
  await page.mouse.up();
  await step(96);
  assert.match(await page.getByTestId('active-power-hint').textContent(), /Éruption/);
  await shot('eruption');
  await key('r');
  await button('Ouvrir la barre de pouvoirs');
  for (const [name, width, height] of [
    ['portrait', 390, 844],
    ['landscape', 844, 390],
    ['wide', 2560, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await wait(100);
    await step(55);
    await shot(name);
  }
  await key('p');
  await wait(200);
  await step(2);
  await wait(150);
  const paused = await page.screenshot();
  await step(40);
  assert.ok(paused.equals(await page.screenshot()), 'Composited frame moved on pause');
  await key('p');
  await step(3);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(backend, frames.length, 'frames, pause and thaw passed');
  return frames;
}

async function checkSetting(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  const modules = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('request', (request) => {
    if (request.url().includes('/gpu-water-')) modules.push(request.url());
  });
  const toggle = page.getByRole('switch', { name: 'Graphismes améliorés' });
  const button = (name) => page.getByRole('button', { name, exact: true }).click();
  const ready = (mode) =>
    page.waitForSelector('[data-water="' + mode + '"][data-water-status="ready"]');
  const population = page.getByTestId('population-count');
  await page.goto(url);
  await ready('webgpu');
  assert.equal(await toggle.isChecked(), true);
  assert.ok(modules.length > 0);
  await toggle.click();
  await ready('canvas');
  modules.length = 0;
  await page.reload();
  await ready('canvas');
  assert.equal(await toggle.isChecked(), false);
  assert.deepEqual(modules, []);

  // Delay an adapter, change the selection while it is pending and
  // release the stale request only after the new one is active.
  await page.evaluate(() => {
    const gpu = navigator.gpu;
    const request = gpu.requestAdapter.bind(gpu);
    gpu.requestAdapter = async (...args) => {
      delete gpu.requestAdapter;
      await new Promise((resolve) => {
        window.releaseAdapter = resolve;
      });
      return request(...args);
    };
  });
  await toggle.press('Space');
  await page.waitForFunction(() => window.releaseAdapter !== undefined);
  await toggle.click();
  await ready('canvas');
  await toggle.press('Enter');
  await ready('webgpu');
  await page.evaluate(() => window.releaseAdapter());
  await wait(400);
  assert.equal(await page.locator('canvas').count(), 3);
  assert.match(await toggle.innerText(), /WebGPU/);
  await page.reload();
  await ready('webgpu');
  assert.equal(await toggle.isChecked(), true);
  await button('Jouer');
  await page.keyboard.press('m');
  await button('Île du Volcan');
  await button('Ajouter un insulaire');
  await button('Mettre en pause');
  await toggle.click();
  await ready('canvas');
  assert.equal(await page.locator('canvas').count(), 1);
  await toggle.click();
  await ready('webgpu');
  assert.match(await page.getByRole('dialog').innerText(), /Volcan/);
  await button('Reprendre');
  assert.equal(await population.textContent(), '6');

  // A setting changed during frozen pause must settle without drawing
  // liquid water on top of the ice, and reactivate when the ice melts.
  await page.keyboard.press('7');
  await page.mouse.click(640, 470);
  const strip = page.locator('[data-layer="water"]');
  await strip.waitFor({ state: 'hidden' });
  await page.keyboard.press('p');
  await toggle.click();
  await ready('canvas');
  await toggle.click();
  await ready('webgpu');
  assert.equal(await strip.isVisible(), false);
  await button('Reprendre');
  await page.keyboard.press('6');
  await page.mouse.move(1120, 560);
  await page.mouse.down();
  await strip.waitFor({ state: 'visible' });
  await page.mouse.up();

  // Inject a validation event on the live WebGPU device, then lose the
  // replacement WebGL context. Neither transition should reset the game.
  await strip.evaluate((canvas) => {
    const device = canvas.getContext('webgpu').getConfiguration().device;
    device.dispatchEvent(
      new GPUUncapturedErrorEvent('uncapturederror', {
        error: new GPUValidationError('Test recovery'),
      })
    );
  });
  await ready('webgl2');
  await page.keyboard.press('p');
  assert.match(await toggle.innerText(), /WebGL 2/);
  await strip.evaluate((canvas) => {
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await page.waitForSelector('[data-water="canvas"][data-water-status="fallback"]');
  assert.match(await toggle.innerText(), /secours · Canvas 2D/);
  assert.equal(await toggle.isChecked(), true);
  assert.equal(await page.locator('canvas').count(), 1);
  await button('Écran Titre');
  await toggle.click();
  await page.reload();
  await ready('canvas');
  assert.equal(await toggle.isChecked(), false);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Live setting, persistence, frozen pause and error recovery passed');
}

// Exercise a missing API, total GPU unavailability and a context lost in play.
// Use real frame scheduling so renderer initialization can finish normally.
async function checkFallback(browser, url, blockWebGL) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript((blockWebGL) => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
    Object.defineProperty(navigator, 'gpu', { value: undefined });
    if (blockWebGL) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === '2d' ? get.call(this, type, ...args) : null;
      };
    }
  }, blockWebGL);
  await page.goto(url);
  assert.equal(await page.getByRole('switch').isChecked(), true);
  await page.getByRole('button', { name: 'Jouer' }).click();
  const canvas = page.getByTestId('game-canvas');
  if (!blockWebGL) {
    await page.waitForSelector('[data-water="webgl2"][data-water-status="ready"]');
    await page.locator('[data-layer="water"]').evaluate((strip) => {
      strip.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
    });
  }
  await page.waitForSelector('[data-water="canvas"][data-water-status="fallback"]');
  assert.equal(await page.locator('canvas').count(), 1);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Ajouter un insulaire' }).click();
  const population = page.getByTestId('population-count');
  await population.filter({ hasText: /^6$/ }).waitFor();
  await page.keyboard.press('r');
  await population.filter({ hasText: /^5$/ }).waitFor();
  assert.equal(await canvas.getAttribute('data-water'), 'canvas');
  assert.deepEqual(errors, []);
  await page.close();
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4199 } });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  const url = server.resolvedUrls.local[0];
  const frames = {};
  const sceneState = (shots) =>
    shots.map(({ name, tick, buffer, population }) => ({
      name,
      tick,
      buffer,
      population,
    }));
  for (const backend of ['canvas', 'webgpu', 'webgl2']) {
    frames[backend] = await capture(browser, url, backend);
    assert.deepEqual(sceneState(frames[backend]), sceneState(frames.canvas));
  }
  await checkSetting(browser, url);
  await checkFallback(browser, url, false);
  await checkFallback(browser, url, true);
  console.log('WebGL 2 fallback, context loss and Canvas recovery passed');
  await writeFile(
    join(out, 'shots.json'),
    JSON.stringify({ browser: browser.version(), seed: 1147, frames }, null, 2)
  );
} finally {
  await browser?.close();
  await server.close();
}
