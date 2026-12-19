import { WORLD_HEIGHT } from '../constants';

// The playable world stays centered. Extra room belongs to the sky and sea.
// Leave enough bleed for the largest possible shake (16 world units).
export function viewport(width: number, height: number, dpr: number) {
  // On a short display the compact HUD ends at 46 CSS px. Keep the top
  // ray (Y 84) below it without moving the sun relative to its hit target.
  const inset = Math.min(
    height * 0.1,
    Math.max(0, (54 * WORLD_HEIGHT - 84 * height) / (WORLD_HEIGHT - 84))
  );
  const scale = Math.min(width / 760, (height - inset) / WORLD_HEIGHT);
  const worldWidth = Math.min(1680, width / scale);
  const offsetX = (width - worldWidth * scale) / 2;
  const offsetY = (height + inset - WORLD_HEIGHT * scale) / 2;
  const marginX = Math.ceil(offsetX / scale) + 20;
  const marginY = Math.ceil(offsetY / scale) + 20;
  return {
    scale,
    dpr,
    worldWidth,
    offsetX,
    offsetY,
    left: -marginX,
    right: worldWidth + marginX,
    top: -marginY,
    bottom: WORLD_HEIGHT + marginY,
  };
}

export type Viewport = ReturnType<typeof viewport>;

export function toWorld(view: Viewport, x: number, y: number) {
  return { x: (x - view.offsetX) / view.scale, y: (y - view.offsetY) / view.scale };
}
