# Atollmighty · Enhanced water and reflections

**Graphismes améliorés** is on by default. On supported devices it adds moving island reflections, richer light trails and a more textured surface. Toggle it on the title screen or during pause to compare the same moment. The setting takes effect without reloading the page, restarting the island or resuming play.

## Selection and recovery

Run `npm install`, `npm run build` and `npm run preview`. Use the local URL that Vite prints. Click or tap the [switch](../src/components/WaterSetting.tsx), or focus it and press Enter or Space. Choose **Jouer** to start and press **P** to pause.

New players start with enhanced water enabled. A saved choice of [Canvas 2D](VISUAL-UPGRADE-PLAN.md) takes precedence and skips the Three.js download. The browser stores only the player's preference under `sandbox-divin.enhancedWater`. With storage blocked, each launch starts with enhanced water requested and changes still work for the session. Temporary fallback leaves the preference on, so the next launch tries enhanced water again. The switch shows the requested setting and its second line reports the active renderer. Turn it off and back on to retry immediately.

The game keeps drawing in Canvas while the GPU module loads and shaders compile. Enhanced water requests WebGPU, then WebGL 2. If neither works, the switch shows **Mode de secours · Canvas 2D**. A device or drawing failure moves to the next backend. Each initialization attempt has an eight-second timeout. Changing the setting invalidates pending imports, compilation results and callbacks from old devices. Replaced layers are removed and their rendering resources released.

These diagnostic URLs override the saved preference for a launch. Manually changing the setting clears the override and preserves the rest of the URL.

| Path | Water selection |
| --- | --- |
| `/` | Use the saved preference, defaulting to WebGPU with automatic fallback. |
| `/?water=canvas` | Force Canvas 2D. |
| `/?water=webgpu` | Requests WebGPU and allows Three.js to fall back to WebGL 2. |
| `/?water=webgl2` | Forces the same Three.js material through WebGL 2. |

Inspect `data-water` on the game canvas to see the active backend. Its `data-water-status` progresses from `loading` to `ready` or `fallback`. Both WebGPU and WebGL 2 provide enhanced water. A ready GPU pass can remain hidden while the common ice layer is visible.

Collapse the power bar to see the deeper water. Drag the sun down through sunset. Watch the path under the moon and the amber flecks below the campfire. Press **2** and click offshore. Light spreads below the impact, then the yellow warning continues after the flash. Press **7** and click to freeze the sea. Press **6** and hold over the ice to thaw it. **P** pauses, **R** resets and **M** toggles sound.

## Rendering choices

- [WaterLayer](../src/game/rendering/water.ts) loads the GPU renderer when enhanced water is enabled. [The GPU pass](../src/game/rendering/gpu-water.ts) uses a single Three.js quad over the bottom 204 of 720 pixels at the benchmark viewport. At 2× the strip is 2560 × 408. It follows the actual camera transform, including shake, and has room for foam and wave peaks.
- A 360 × 176 texture captures the island before the front wave is drawn. The source covers 720 × 352 world units. Continuous sampling is capped at 24 updates per simulation second, typically 20 at 60 Hz. Switching islands, resizing or thawing refreshes the texture immediately. The shader animates its distortion on every draw. The reflection is a compressed screen-space approximation with no CPU pixel readback.
- [The material](../src/game/rendering/water-material.ts) samples a small, seeded noise texture for swells, shorter ripples and foam. It uses the current sun or moon, campfire intensity, lightning position and reduced-motion setting. It attenuates bright reflections around the sharks. A separate transparent Canvas layer keeps foreground effects in front of the waves.
- [The renderer](../src/game/Renderer.ts) shares the charge warning and frozen ocean with [Canvas 2D](../src/game/rendering/ocean.ts). Ice hides both GPU-mode layers and suspends reflection uploads. Pause holds the composed image except for explicit redraws such as resizing.

## Visual comparison and checks

Canvas has flat bands of color, horizontal highlights and small star glints. The GPU surface breaks up the path below the sun and moon. At night it brings the light of a strike into the water and reflects warm campfire colors. The scene reflection is strongest near the beach. Its fine shapes smear into ripples, which makes the effect less obvious under the full controls. The first GPU review found muddy shallows, sharply outlined sharks and excessive noise. The revised material tints the submerged bodies, softens distant ripples and adds broken foam at the sides of the beach.

Run `npm run capture:water` with local Chrome and WebGPU available. [The capture script](../scripts/water-scenes.mjs) drives the production game with seed 1147, a controlled 60 Hz clock and normal pointer and key events. It writes 36 PNGs and `shots.json` to `coverage/water` or `FRAME_DIR`. It checks the active backend and matches ticks, resolution and population across the captures. These stepped images are separate from the real-time benchmark.

- The 12 views cover full controls, shore, dusk, night, lightning, lingering charge, ice, laser thaw, eruption, portrait, landscape and ultrawide. The desktop views use 1280 × 720 at 1×. The resize checks use 390 × 844, 844 × 390 and 2560 × 900. WebGPU and WebGL 2 gave pixel-identical PNG content for these views on this Mac. All three ice frames matched.
- The 24 WebGPU and WebGL 2 screenshots matched the phase 5 prototype pixel for pixel. The only Canvas differences were in the island selector on three captures, at most three levels on a 0–255 color channel.
- The real-time part of the capture script passed the title and pause switches, delayed adapter initialization, preference persistence, menu changes during ice, laser thaw, a simulated WebGPU validation error, WebGL context loss and storage denial. Fresh launches selected WebGPU or, with WebGPU blocked, WebGL 2. A saved opt-out made no GPU module request on reload. The WebGPU error event was synthetic. No physical GPU was disconnected.
- Additional touch emulation at 390 × 844 and 2× verified the switch, including after a timeout, an unavailable adapter, twelve repeated WebGL 2 activations and an unavailable GPU. Changing the switch cleared the diagnostic override while preserving other parameters and the URL fragment.
- The lazy GPU module is about 816 kB minified, 221 kB gzip. Vite warns about its size. The main JS bundle is about 104 kB gzip. The enhanced modes require two additional composited layers, including a full-resolution transparent foreground.

## Default launch

With a fresh browser profile and only `?autostart=1`, the game selected WebGPU. On the test Mac at 2560 × 1440, Canvas drew at 180 ms and WebGPU took over at 277 ms. The same one-minute route described below averaged 59.99 FPS across 3,598 intervals. The 95th percentile was 16.7 ms. One interval reached 33.4 ms during the first island switch.

## 60 FPS comparison with explicit renderer selection

Run `npm run bench:water` to build and run [the benchmark](../scripts/benchmark.mjs). To save the raw intervals, set `FRAME_DIR` to an existing directory. The script uses installed Chrome by default. Set `CHROME_CHANNEL` to use another installed Chromium channel. A mismatched backend, hidden page, missing eruption or wrong population fails the run. The acceptance thresholds are at least 59.5 FPS, p95 below 18 ms and fewer than 1% of intervals above 25 ms.

**Test setup** · Apple M1 Max, headless Chrome 159.0.8154.110, Apple Metal WebGPU adapter, 1280 × 720 CSS pixels, fixed quality, muted. DPR 1 and 2 produce 1280 × 720 and 2560 × 1440 game buffers. One minute per renderer and density after a three-second warmup, in Canvas, WebGPU, WebGL 2 order at 1× and reversed at 2×. Each run starts again from seed 1147. Each repeats a 15-second route four times with normal mouse and keyboard input. The route includes both islands, an eruption with a verified peak of 14 islanders, night, ten lightning strikes, a quake, T-Rex, bees, meteor, tornado, laser and blizzard. All modes include the common ice period. The benchmark uses direct gameplay launch and explicit renderer URLs. The subsequent touch hint edit affects only the title screen.

| Water | DPR | Intervals | FPS | p50 / p95 / p99 ms | Max ms | >16.67 ms | >25 ms | Callback p95 ms | First draw / ready ms |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| WebGPU | 1 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.4 | 61.87% | 1 | 1.4 | 183 / 255 |
| WebGL 2 | 1 | 3599 | 59.99 | 16.7 / 16.8 / 16.8 | 33.3 | 61.16% | 1 | 1.6 | 185 / 278 |
| Canvas 2D | 1 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.4 | 61.87% | 1 | 1.3 | 183 / 183 |
| WebGPU | 2 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.3 | 62.40% | 1 | 1.3 | 172 / 257 |
| WebGL 2 | 2 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.4 | 61.95% | 1 | 1.3 | 1527 / 1657 |
| Canvas 2D | 2 | 3598 | 59.99 | 16.7 / 16.7 / 16.8 | 33.3 | 61.62% | 1 | 1.7 | 172 / 172 |

All six runs averaged 59.99 FPS. Each run had one interval above 25 ms, around the first island switch at 3.03–3.05 s. Ordinary 60 Hz timestamps round to both 16.6 and 16.7 ms, so the percentage above 16.67 ms includes normal frames. First draw and ready measure time from navigation to the first game draw and to the first draw using the selected backend. The game started in Canvas during both WebGPU launches, switching over after another 72 or 85 ms. The 2× WebGL 2 launch took 1527 ms to draw its first frame, then 130 ms to activate the shader. The cause of the slower initial page load is unknown. Cache and run order can affect startup.

Frame intervals use timestamps of animation callbacks that drew the game. Callback duration includes simulation and command submission. Separate GPU timings and physical display presentation were outside this test. A single run per combination on this machine cannot establish sustained performance on phones or other browsers. Phone sizes were emulated, audio was muted for performance testing and no listening review was performed.
