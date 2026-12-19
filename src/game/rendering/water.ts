import { WATER_LEVEL } from '../constants';
import type { IslandManager } from '../IslandManager';
import type { Shark } from '../types';
import type { Lighting } from './lighting';
import type { Context } from './paint';
import type { Viewport } from './viewport';

export type WaterMode = 'canvas' | 'webgpu' | 'webgl2';

export interface WaterState {
  requested: WaterMode;
  backend: WaterMode;
  status: 'loading' | 'ready' | 'fallback';
}

const preference = 'sandbox-divin.enhancedWater';

export function waterMode(search: string, enhanced = true): WaterMode {
  const value = new URLSearchParams(search).get('water');
  if (value === 'canvas' || value === 'webgpu' || value === 'webgl2') return value;
  return enhanced ? 'webgpu' : 'canvas';
}

export function initialWaterMode(): WaterMode {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(preference);
  } catch {
    // Storage can be disabled in embedded or private browsing contexts.
  }
  return waterMode(window.location.search, saved !== 'false');
}

export function saveWaterPreference(enhanced: boolean) {
  try {
    window.localStorage.setItem(preference, String(enhanced));
  } catch {
    // The active session still honors the player's choice.
  }
  // A diagnostic URL takes precedence on launch only. A manual change
  // should also take effect on the next reload of that URL.
  const url = new URL(window.location.href);
  if (url.searchParams.has('water')) {
    url.searchParams.delete('water');
    try {
      window.history.replaceState(window.history.state, '', url);
    } catch {
      // Some local file previews disallow history edits.
    }
  }
}

// Work in physical pixels. The strip leaves room for a 16-unit quake,
// the highest wave, and the foam. Its bounds don't churn during shake.
export function waterBounds(view: Viewport, height: number) {
  const top = Math.max(0, Math.floor((view.offsetY + (WATER_LEVEL - 32) * view.scale) * view.dpr));
  return { top, height: height - top };
}

export interface WaterPass {
  backend: Exclude<WaterMode, 'canvas'>;
  draw(
    ctx: Context,
    view: Viewport,
    island: IslandManager,
    light: Lighting,
    sharks: Shark[],
    reduced: boolean
  ): Context;
  hide(): void;
  dispose(): void;
}

// The player can change the setting while a shader is compiling or the
// game is paused. Only the latest attempt may install or replace layers.
export class WaterLayer {
  private pass?: WaterPass;
  private revision = 0;
  private requested: WaterMode = 'canvas';
  private loading = false;
  private timeout?: number;

  constructor(
    private canvas: HTMLCanvasElement,
    private invalidate: () => void,
    private onChange: (state: WaterState) => void
  ) {
    this.select(initialWaterMode());
  }

  select(mode: WaterMode) {
    this.requested = mode;
    this.start(mode);
  }

  private report(backend: WaterMode, status: WaterState['status']) {
    this.loading = status === 'loading';
    this.canvas.dataset.water = backend;
    this.canvas.dataset.waterStatus = status;
    this.onChange({ requested: this.requested, backend, status });
  }

  private start(mode: WaterMode) {
    this.dispose();
    this.invalidate();
    if (mode === 'canvas') {
      this.report('canvas', this.requested === 'canvas' ? 'ready' : 'fallback');
      return;
    }
    this.report('canvas', 'loading');
    const target = mode === 'webgpu' && !navigator.gpu ? 'webgl2' : mode;
    void this.load(target, this.revision);
  }

  private fail(revision: number, backend: WaterMode, error: unknown) {
    if (revision !== this.revision) return;
    console.warn('Water renderer unavailable', backend, error);
    this.start(backend === 'webgpu' ? 'webgl2' : 'canvas');
  }

  private async load(mode: WaterPass['backend'], revision: number) {
    this.timeout = window.setTimeout(() => {
      this.fail(revision, mode, new Error('Water initialization timed out'));
    }, 8000);
    try {
      const { createWaterPass } = await import('./gpu-water');
      if (revision !== this.revision) return;
      const pass = await createWaterPass(this.canvas, mode, (backend, error) => {
        this.fail(revision, backend, error);
      });
      if (revision !== this.revision) {
        pass.dispose();
        return;
      }
      window.clearTimeout(this.timeout);
      this.pass = pass;
      this.invalidate();
    } catch (error) {
      this.fail(revision, mode, error);
    }
  }

  draw(...args: Parameters<WaterPass['draw']>) {
    const pass = this.pass;
    if (!pass) return;
    const revision = this.revision;
    try {
      const ctx = pass.draw(...args);
      if (this.loading) this.report(pass.backend, 'ready');
      return ctx;
    } catch (error) {
      this.fail(revision, pass.backend, error);
    }
  }

  hide() {
    this.pass?.hide();
    // Ice replaces liquid water in every mode. A change on frozen pause
    // can finish compiling before there is a visible wave to draw.
    if (this.loading && this.pass) this.report(this.pass.backend, 'ready');
  }

  dispose() {
    this.revision++;
    window.clearTimeout(this.timeout);
    this.pass?.dispose();
    this.pass = undefined;
  }
}
