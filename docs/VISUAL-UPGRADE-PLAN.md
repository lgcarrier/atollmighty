# Atollmighty · Graphics upgrade

Phases 1–4 of the visual study are integrated into the game. The reference is the original build `fa700bd` and its Canvas 2D prototype, reviewed on 19 December 2026 UTC. The game keeps its ink outlines, animated characters, two islands and French controls. [Phase 5](WATER-PROTOTYPE.md) adds optional Three.js water and compares it with the Canvas 2D surface described here.

## What changed

| Phase | Implementation | What to look for |
| --- | --- | --- |
| 1 · Color and framing | [Lighting](../src/game/rendering/lighting.ts), [viewport](../src/game/rendering/viewport.ts), [HUD](../src/components/GameHud.tsx) | Numeric interpolation removes the nearly black frame at the start of sunset. The same viewport maps drawing and input. Portrait extends the sky and sea. Ultrawide centers the 1680-unit world. Phone controls preserve access to the island. |
| 2 · Light and impact | [Sky](../src/game/rendering/sky.ts), [renderer](../src/game/Renderer.ts), [lightning](../src/game/rendering/lightning.ts) | The moon changes the beach, palm and water colors. Warm highlights follow the campfire and disappear when it goes out. Local flashes keep distant silhouettes visible. Lightning from a merged cloud starts beneath the cloud. |
| 3 · Surface detail | [Island](../src/game/rendering/island.ts), [ocean](../src/game/rendering/ocean.ts) | Dry and wet sand, grain and prop shadows follow the terrain path. Bark and folded palm fronds sway around the interactive crowns. Magma surrounds the crater. The crest drives foam and glints, and ice replaces the moving surface with irregular fractures. |
| 4 · Interaction and performance | [Engine](../src/game/Engine.ts), [layers](../src/game/rendering/paint.ts), [entities](../src/game/EntityManager.ts), [powers](../src/game/PowerManager.ts) | The renderer reuses the sky, shore, cone and ice buffers, palm outlines, ripple paths and each bolt’s branches. Costly frames no longer trigger an extra 16 ms timeout. Pausing stops the simulation and drawing except when the view needs refreshing. |
| 5 · Enhanced water | [Graphics setting](../src/components/WaterSetting.tsx), [water renderer](../src/game/rendering/water.ts), [comparison](WATER-PROTOTYPE.md) | **Graphismes améliorés** starts enabled and can be changed on the title or pause screen. The game remembers the preference and tries WebGPU, WebGL 2 and Canvas 2D in order. |

The opaque main canvas uses the device pixel ratio up to 2. Soft sky art is cached at up to one pixel per world unit. Other cached scenery uses up to two, with a 4096-pixel maximum dimension. Resize releases the buffers, shifts the island inhabitants with their terrain, and scales cloud positions across the sky. The extra space outside the capped world shows scenery. A click there retains its actual world coordinate, so a sea strike can still charge the ocean. Gameplay uses the original terrain and crater functions.

The five initial spawn positions and the first walk direction leave room to see the fire, actors and statue. Free movement can still bring characters together. The 0.24 s bolt and 1.4 s sea hazard have separate visual lifetimes. The reduced-motion preference disables shake, skips broad bolt flashes and holds a steady electrocution silhouette. Normal play still includes flashes.

## Review route

Use `npm install`, `npm run lint`, `npm test` and `npm run build`. The [rendering tests](../src/game/rendering.test.ts) extend the physics suite with color sweeps, viewport inversion, resizing during a strike, campfire response, ice contact and electrical hazard timing.

For comparisons, launch `npm run preview` and open `/?autostart=1`. Use M to mute. The review stills use seed 1147, a manually advanced 60 Hz clock and a 1280 × 720 viewport at 1× unless specified. The HUD and input remain active. Actor positions may differ between builds because the initial spacing and the random draws used for visual effects changed.

1. Advance 90 ticks. Drag the sun at X 205 through Y 123, 124, 225 and 330, one tick each. Release and wait 105 ticks. The pixel at (8, 10) went from RGB (31, 140, 215) to (3, 2, 4) in the original at the first step. It now goes from (47, 151, 206) to (47, 149, 205).
2. Press 2 and click (995, 485). Inspect at 1, 8 and 25 ticks. The gold wave remains after the bolt fades. Press 7 near (642, 476). Check the four frozen islanders and unlit fire.
3. In a fresh daytime scene, merge the cloud at (338, 120) with the one at (702, 95). Move the storm over the fire, release and tap the cloud. Check the islander silhouette against the flash.
4. Select the volcano, grab the center islander near (645, 465), hold over (640, 232) for about 0.3 s and release. Confirm an eruption, watch the projectiles and press R to reset.
5. Check the controls at 390 × 844, 568 × 320 and 844 × 390 at 2×, then try the crater at 2560 × 900 at 1×. In short landscape the dock hides the long instructions while expanded and keeps active events visible. Portrait phones use two rows of powers.

Playwright exercised all nine powers, the quake, the heatwave, the mute toggle, both island selectors, the blizzard and thaw, reduced motion, and reset. During pause, the canvas stayed pixel-identical for 100 manual ticks following a strike and quake. It changed again after resume. Portrait and ultrawide crater drops triggered an eruption. Event text remained visible when rotating the phone viewport. All ten power and earthquake controls passed pointer hit tests at eight simulated sizes from 320 × 568 to 1280 × 720.

An independent review of the integrated frames found that the first compact layout clipped power labels and crowded the sun. The revised layout fits all ten buttons in the tested phone frames, uses a shorter portrait header, and reserves headroom above the sun on short screens.

## Frame pacing

Run `npm run bench` with local Chrome installed. [The benchmark](../scripts/benchmark.mjs) builds the production game and starts its own loopback preview. Set `FRAME_DIR` to an existing directory to export each run’s frame intervals. The script defaults to the Chrome channel. Set `CHROME_CHANNEL` to select another installed Playwright Chromium channel.

The benchmark uses a 3 s warmup followed by three alternating pairs of 60 s runs at DPR 1 and 2. Each run repeats a 15 s sequence four times. It switches from daytime sand to the volcano, drops an islander into the crater, verifies a population of 14 during the eruption, switches to night, and triggers ten lightning strikes, a quake, T-Rex, bees, meteor, tornado, laser and blizzard. Population varies after the peak. Actions use normal mouse and keyboard input.

The target is 60 FPS with p95 intervals below 18 ms and fewer than 1% of intervals above 25 ms. The script fails on either interval threshold, missing game draws, a hidden page or a failed eruption or population check.

**Test environment** · Apple M1 Max, headless Chrome 159.0.8154.110, 1280 × 720 CSS pixels, muted, seed 1147, fixed quality. The two drawing buffers are 1280 × 720 and 2560 × 1440. Samples use real browser timestamps for animation callbacks that drew the game canvas. The callback column measures JavaScript and drawing submission. GPU execution and monitor presentation were outside this test.

| Run | DPR | Intervals | Avg FPS | p50 / p95 / p99 ms | Max ms | >16.67 ms | >25 ms | Callback p95 ms |
| ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| 1 | 1 | 3599 | 59.99 | 16.7 / 16.8 / 16.8 | 33.3 | 61.68% | 1 | 3.4 |
| 1 | 2 | 3597 | 59.97 | 16.7 / 16.8 / 16.8 | 33.3 | 61.38% | 2 | 1.6 |
| 2 | 1 | 3597 | 59.97 | 16.7 / 16.7 / 16.8 | 50 | 61.72% | 1 | 1.6 |
| 2 | 2 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.3 | 62.31% | 1 | 1.8 |
| 3 | 1 | 3598 | 59.97 | 16.7 / 16.7 / 16.8 | 49.9 | 61.84% | 1 | 1.8 |
| 3 | 2 | 3598 | 59.99 | 16.7 / 16.8 / 16.8 | 33.3 | 61.73% | 1 | 1.9 |

Across 21,587 intervals the game averaged 59.98 FPS. 7 intervals (0.032%) exceeded 25 ms. The slowest was 50 ms. All seven occurred on the first sand-to-volcano switch, 3.03–3.07 s into a run. Later switches, eruptions and repeated power use stayed under 25 ms. A separate muted pointer trace showed about 35 ms in Chrome before the game’s next animation callback, which took 1.4 ms. A synthetic DOM click did not reproduce the delay. The reported benchmark retains normal pointer input and includes these stalls.

Rounded 60 Hz timestamps commonly alternate between 16.6 and 16.7 ms. The column above 16.67 ms includes this normal rounding. The column above 25 ms is more useful for identifying stalls.

## Limits

The benchmark excludes sound startup. In a separate cold, unmuted autostart trace, the first sound context took about 220 ms to open. Normal title-screen play calls audio initialization on Jouer. The desktop browser checks use emulated phone sizes. A physical phone, sustained mobile thermal performance, audio listening and cross-browser visual parity remain untested. Reflections and lighting are stylized approximations. The reference comparison covers the supplied game and its prototype. This phase 4 baseline predates the GPU water comparison.
