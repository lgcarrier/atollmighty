import type { Viewport } from './viewport';
import {
  CanvasTexture,
  LinearFilter,
  LinearSRGBColorSpace,
  QuadMesh,
  WebGPURenderer,
  type Vector3,
} from 'three/webgpu';
import { ISLAND_HALF_WIDTH, VOLCANO_HALF_WIDTH, WATER_LEVEL } from '../constants';
import { waterBounds, type WaterPass } from './water';
import { MIRROR_HEIGHT, MIRROR_WIDTH, waterMaterial } from './water-material';

function layer(name: string) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.layer = name;
  canvas.style.cssText =
    'position:absolute;left:0;bottom:0;width:100%;height:100%;pointer-events:none';
  canvas.hidden = true;
  return canvas;
}

function rgb(v: Vector3, hex: string) {
  const color = parseInt(hex.slice(1), 16);
  v.set(color >> 16, (color >> 8) & 255, color & 255).multiplyScalar(1 / 255);
}

export async function createWaterPass(
  base: HTMLCanvasElement,
  mode: WaterPass['backend'],
  fail: (backend: WaterPass['backend'], error: unknown) => void
): Promise<WaterPass> {
  const strip = layer('water');
  if (
    mode === 'webgl2' &&
    !strip.getContext('webgl2', { alpha: true, depth: false, antialias: false })
  ) {
    throw new Error('WebGL 2 is unavailable');
  }
  const effects = layer('effects');
  const front = effects.getContext('2d');
  const crop = document.createElement('canvas');
  crop.width = MIRROR_WIDTH / 2;
  crop.height = MIRROR_HEIGHT / 2;
  const reflection = crop.getContext('2d', { alpha: false });
  if (!front || !reflection) throw new Error('Could not initialize water layers');

  const gpu = new WebGPURenderer({
    canvas: strip,
    forceWebGL: mode === 'webgl2',
    alpha: true,
    depth: false,
    antialias: false,
  });
  // Three can switch to WebGL during init. Report the actual device so a
  // lost WebGL context goes directly to Canvas instead of retrying WebGL.
  const backend = (): WaterPass['backend'] =>
    'isWebGPUBackend' in gpu.backend ? 'webgpu' : 'webgl2';
  const onError = (error: unknown) => fail(backend(), error);
  gpu.onDeviceLost = onError;
  gpu.onError = onError;
  gpu.debug.onShaderError = () => onError(new Error('Failed to compile water shader'));
  gpu.outputColorSpace = LinearSRGBColorSpace;
  const mirror = new CanvasTexture(crop);
  mirror.generateMipmaps = false;
  mirror.minFilter = LinearFilter;
  mirror.flipY = false;
  const shader = waterMaterial(mirror);
  const quad = new QuadMesh(shader.material);
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    strip.remove();
    effects.remove();
    mirror.dispose();
    shader.noise.dispose();
    shader.material.dispose();
    // Three leaves a caller-owned WebGL canvas alive. Release the context
    // after its listeners are removed so repeated switches don't exhaust it.
    void gpu
      .dispose()
      .then(() => {
        if (backend() === 'webgl2') {
          const gl = strip.getContext('webgl2');
          if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      })
      .catch((error) => console.warn('Water cleanup', error));
  };

  try {
    await gpu.init();
    gpu.setSize(2, 2, false);
    await gpu.compileAsync(quad, quad.camera);
  } catch (error) {
    dispose();
    onError(error);
    throw error;
  }

  let lastSample = -Infinity;
  let lastIsland = '';
  let previousView: Viewport | undefined;
  let top = 0;
  return {
    backend: backend(),
    dispose,
    hide() {
      if (!strip.hidden) {
        strip.hidden = effects.hidden = true;
        lastSample = -Infinity;
      }
    },
    draw(ctx, view, island, light, sharks, reduced) {
      const { width, height } = base;
      if (previousView !== view) {
        previousView = view;
        const bounds = waterBounds(view, height);
        top = bounds.top;
        gpu.setSize(width, bounds.height, false);
        strip.style.height = (100 * bounds.height) / height + '%';
        effects.width = width;
        effects.height = height;
        lastSample = -Infinity;
      }
      const transform = ctx.getTransform();
      const { a: scale, e: ox, f: oy } = transform;
      const center = view.worldWidth / 2;
      const { waveTime: time } = island;
      // Downsample only the island, before the ocean and foreground effects.
      // Never upload the entire scene or read pixels back through JavaScript.
      if (lastIsland !== island.currentIsland || time - lastSample >= 1 / 24) {
        reflection.drawImage(
          base,
          (center - MIRROR_WIDTH / 2) * scale + ox,
          (WATER_LEVEL - MIRROR_HEIGHT) * scale + oy,
          MIRROR_WIDTH * scale,
          MIRROR_HEIGHT * scale,
          0,
          0,
          crop.width,
          crop.height
        );
        mirror.needsUpdate = true;
        lastIsland = island.currentIsland;
        lastSample = time;
      }

      const { color, sun, fire, night, flame } = light;
      shader.origin.value.set(-ox / scale, (top - oy) / scale);
      shader.unitsPerPixel.value = 1 / scale;
      shader.center.value = center;
      shader.time.value = time;
      shader.sun.value = sun.x;
      shader.beach.value = light.volcano ? VOLCANO_HALF_WIDTH : ISLAND_HALF_WIDTH;
      shader.sharks.value.set(
        sharks[0]?.x ?? -1e4,
        sharks[0]?.y ?? 0,
        sharks[1]?.x ?? -1e4,
        sharks[1]?.y ?? 0
      );
      shader.fire.value.set(fire.x, flame * (0.3 + night * 0.7));
      shader.flash.value.set(
        island.oceanStrikeX,
        (reduced ? 0.18 : 1) * Math.max(0, (island.oceanElectrifiedTimer - 0.7) / 0.7)
      );
      rgb(shader.shallow.value, color('#32f6d4', '#3caec8', '#ffbd87'));
      rgb(shader.turquoise.value, color('#039cae', '#195c8d', '#a95873'));
      rgb(shader.deep.value, color('#113b80', '#0b1236', '#302057'));
      rgb(shader.shine.value, color('#fffbd8', '#c8fcff', '#fff399'));
      rgb(shader.foam.value, color('#ecffef', '#aff1ff', '#fff4cc'));
      gpu.render(quad, quad.camera);
      if (disposed) throw new Error('Water device was lost during draw');
      if (!strip.isConnected) base.after(strip, effects);
      if (strip.hidden) strip.hidden = effects.hidden = false;
      front.resetTransform();
      front.clearRect(0, 0, width, height);
      front.setTransform(transform);
      return front;
    },
  };
}
