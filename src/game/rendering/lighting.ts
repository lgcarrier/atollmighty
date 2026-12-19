import type { IslandManager } from '../IslandManager';
import type { Islander } from '../types';
import { clamp, Context } from './paint';

// Blend numeric channels before serializing to hex. Intermediate CSS rgb()
// strings are not valid inputs to a hex parser.
export function mix(day: string, night: string, amount: number, sunset = day, dusk = 0) {
  if (dusk === 0 && (amount === 0 || day === night)) return day;
  if (dusk === 0 && amount === 1) return night;
  const a = parseInt(day.slice(1), 16);
  const b = parseInt(night.slice(1), 16);
  const e = parseInt(sunset.slice(1), 16);
  const channel = (shift: number) => {
    const base = ((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount;
    return Math.round(base * (1 - dusk) + ((e >> shift) & 255) * dusk);
  };
  return '#' + ((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0');
}

export function lighting(island: IslandManager, centerX: number) {
  const { sun, waveTime } = island;
  // Quantize below one display-channel step so easing to an endpoint stops
  // invalidating cached scenery even if the simulation keeps interpolating.
  const night = Math.round(clamp(sun.nightFactor) * 512) / 512;
  const dusk = night === 1 ? 0 : Math.sin(night * Math.PI) ** 2;
  const volcano = island.currentIsland === 'volcano';
  return {
    night,
    sun,
    volcano,
    key: island.currentIsland + '/' + night + '/' + sun.heatwave,
    color: (day: string, moon: string, sunset: string) => mix(day, moon, night, sunset, dusk),
    fire: island.getCampfirePosition(centerX),
    flame: island.campfire.lit ? 0.93 + 0.07 * Math.sin(waveTime * 14) : 0,
    shadowLength: 0.8 + 0.2 * clamp((sun.y - 76) / 62) + 0.5 * dusk,
  };
}
export type Lighting = ReturnType<typeof lighting>;

export function skin(c: Context, guy: Islander, light: Lighting) {
  if (guy.hitFlash > 0) return '#ffffff';
  const { night, fire, flame } = light;
  const warm = flame * clamp(1 - Math.hypot(fire.x - guy.x, fire.y - 14 - guy.y) / 99);
  const base = guy.state === 'BURNING' ? '#fb923c' : guy.skinColor;
  const fill = mix(mix(base, '#68538e', night * 0.36), '#ffab52', warm * 0.32);
  const direction = warm > 0.35 && fire.x > guy.x ? -guy.facing : guy.facing;
  const g = c.createLinearGradient(-13 * direction, -14, 11 * direction, 4);
  g.addColorStop(0, mix('#fff5aa', '#acdfff', night * (1 - warm)));
  g.addColorStop(0.19, mix(fill, '#ffc982', 0.22));
  g.addColorStop(0.69, fill);
  g.addColorStop(1, mix(fill, '#66294e', 0.37));
  return g;
}
