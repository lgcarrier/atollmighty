import { chromium } from 'playwright';
import { preview } from 'vite';
import { writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';

// Time real game draws. No canvas readback, screenshots or mocked clocks.
function instrument() {
  let seed = 1147;
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  window.resetSeed = () => (seed = 1147);
  const request = window.requestAnimationFrame.bind(window);
  const transform = CanvasRenderingContext2D.prototype.setTransform;
  window.draws = [];
  let canvas;
  CanvasRenderingContext2D.prototype.setTransform = function (...args) {
    if (this.canvas.dataset.testid === 'game-canvas') canvas = this.canvas;
    return transform.apply(this, args);
  };
  window.requestAnimationFrame = (callback) =>
    request((time) => {
      canvas = undefined;
      const start = performance.now();
      callback(time);
      if (canvas) {
        const finish = performance.now();
        window.firstDraw ??= finish;
        if (canvas.dataset.waterStatus === 'ready') window.firstReady ??= finish;
        window.draws.push([time, finish - start, document.hidden, canvas.dataset.water]);
      }
    });
}

async function exercise(page, start) {
  const until = (ms) => wait(Math.max(0, start + ms - performance.now()));
  const press = (key) => page.keyboard.press(key);
  const click = (x, y) => page.mouse.click(x, y);
  const button = (name) => page.getByRole('button', { name, exact: true }).click();
  const hint = page.getByTestId('active-power-hint');
  const population = page.getByTestId('population-count');

  await press('1');
  await button('Île de Sable');
  if (await page.getByRole('button', { name: 'Passer au Jour' }).count()) {
    await button('Passer au Jour');
  }
  await until(3000);
  await button('Île du Volcan');
  await page.mouse.move(645, 465);
  await page.mouse.down();
  await page.mouse.move(640, 232);
  await wait(300);
  await page.mouse.up();
  await hint.getByText('Éruption volcanique !').waitFor({ timeout: 2000 });
  const add = await page.getByRole('button', { name: 'Ajouter un insulaire' }).boundingBox();
  for (let i = 0; i < 10; i++) await click(add.x + add.width / 2, add.y + add.height / 2);
  assert.equal(await population.textContent(), '14');
  assert.match(await hint.textContent(), /Éruption/);
  await button('Passer à la Nuit');
  await press('2');
  for (let i = 0; i < 10; i++) {
    await until(4500 + i * 400);
    await click([170, 980, 465, 785][i % 4], 485);
  }
  await press('e');
  for (const [key, x, y] of [
    ['8', 600, 460],
    ['9', 750, 420],
    ['4', 440, 485],
    ['3', 628, 490],
    ['6', 791, 500],
    ['7', 615, 485],
  ]) {
    await press(key);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await wait(540);
    await page.mouse.up();
  }
  await until(15000);
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return +sorted[Math.ceil(sorted.length * p) - 1].toFixed(2);
}

async function measure(browser, url, dpr, run, mode) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: dpr,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource:')) {
      errors.push(msg.text());
    }
  });
  await page.addInitScript(instrument);
  await page.goto(url + '?autostart=1&water=' + mode);
  await page.waitForFunction(() => window.firstDraw != null);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Activer le son' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () => document.querySelector('canvas').dataset.waterStatus !== 'loading'
  );
  const actual = await page.getByTestId('game-canvas').getAttribute('data-water');
  assert.equal(actual, mode, 'Refusing to time a fallback under the requested backend name');
  await wait(3000);
  // Three's initialization can consume random numbers. Restart from the same
  // seed and island after warming up, using the normal reset key.
  await page.evaluate(() => window.resetSeed());
  await page.keyboard.press('r');
  await page.evaluate(() => (window.draws.length = 0));
  const start = performance.now();
  for (let i = 0; i < 4; i++) await exercise(page, start + 15000 * i);
  const { draws, buffer, strip, firstDraw, firstReady } = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const w = document.querySelector('[data-layer="water"]');
    return {
      draws: window.draws,
      buffer: [c.width, c.height],
      strip: w && [w.width, w.height],
      firstDraw: Math.round(window.firstDraw),
      firstReady: Math.round(window.firstReady),
    };
  });
  await page.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(buffer, [1280 * dpr, 720 * dpr]);
  assert.deepEqual(strip, mode === 'canvas' ? null : [1280 * dpr, 204 * dpr]);
  assert.ok(draws.length > 1 && draws.every((row) => !row[2]), 'Missing draws or hidden page');
  assert.ok(
    draws.every((row) => row[3] === mode),
    'Water backend changed during the run'
  );
  const frames = draws.slice(1).map(([t], i) => +(t - draws[i][0]).toFixed(3));
  const duration = draws.at(-1)[0] - draws[0][0];
  assert.ok(duration > 59000, 'Incomplete sample');
  const over = (threshold) => frames.filter((dt) => dt > threshold).length;
  const metadata = {
    run,
    browser: browser.version(),
    viewport: [1280, 720],
    renderer: actual,
    firstDrawMs: firstDraw,
    firstReadyMs: firstReady,
    waterBuffer: strip,
    muted: true,
    warmupMs: 3000,
    route: '4 cycles of sand, eruption with 14 islanders, night, lightning and powers',
    dpr,
    buffer,
    seed: 1147,
    duration: +duration.toFixed(2),
    intervals: frames.length,
    fps: +((frames.length * 1000) / duration).toFixed(2),
    p50: percentile(frames, 0.5),
    p95: percentile(frames, 0.95),
    p99: percentile(frames, 0.99),
    max: Math.max(...frames),
    over16_67: over(16.67),
    over25: over(25),
    slowFrames: frames.flatMap((ms, i) =>
      ms > 25 ? [{ startMs: +(draws[i][0] - draws[0][0]).toFixed(2), ms }] : []
    ),
    callbackP95: percentile(
      draws.map((row) => row[1]),
      0.95
    ),
  };
  console.log(metadata);
  if (process.env.FRAME_DIR) {
    await writeFile(
      process.env.FRAME_DIR + '/stress-' + mode + '-' + dpr + '-' + run + '.json',
      JSON.stringify({ metadata, frames_ms: frames })
    );
  }
  if (metadata.fps < 59.5 || metadata.p95 >= 18 || metadata.over25 >= frames.length / 100)
    process.exitCode = 1;
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4197 } });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  const compare = process.argv.includes('--water');
  const modes = compare ? ['canvas', 'webgpu', 'webgl2'] : ['canvas'];
  for (let run = 1; run <= (compare ? 1 : 3); run++) {
    for (const dpr of [1, 2]) {
      for (const mode of dpr === 1 ? modes : [...modes].reverse()) {
        await measure(browser, server.resolvedUrls.local[0], dpr, run, mode);
      }
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
