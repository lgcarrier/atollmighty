import {
  DataTexture,
  LinearFilter,
  NoBlending,
  NodeMaterial,
  RepeatWrapping,
  Vector2,
  Vector3,
  Vector4,
  type CanvasTexture,
} from 'three/webgpu';
import {
  Fn,
  abs,
  clamp,
  float,
  max,
  mix,
  screenCoordinate,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { WATER_LEVEL } from '../constants';

// A tiny repeating field of independent values. Filtering produces continuous
// ripples. The local generator never advances the game's random sequence.
function makeNoise() {
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 1147;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const field = new DataTexture(pixels, 128, 128);
  field.wrapS = field.wrapT = RepeatWrapping;
  field.minFilter = field.magFilter = LinearFilter;
  field.needsUpdate = true;
  return field;
}

export const MIRROR_WIDTH = 720;
export const MIRROR_HEIGHT = 352;

// TSL generates both the WebGPU and WebGL 2 shaders from the same graph.
export function waterMaterial(mirror: CanvasTexture) {
  const noise = makeNoise();
  const origin = uniform(new Vector2());
  const unitsPerPixel = uniform(1);
  const center = uniform(0);
  const time = uniform(0);
  const beach = uniform(0);
  const sun = uniform(0);
  const sharks = uniform(new Vector4());
  const flash = uniform(new Vector2());
  const fire = uniform(new Vector2());
  const shallow = uniform(new Vector3());
  const turquoise = uniform(new Vector3());
  const deep = uniform(new Vector3());
  const shine = uniform(new Vector3());
  const foam = uniform(new Vector3());

  const material = new NodeMaterial();
  material.depthTest = material.depthWrite = false;
  material.blending = NoBlending;
  // Canvas colors are already display RGB. The transparent drawing buffer
  // expects premultiplied output, including antialiased shoreline pixels.
  material.fragmentNode = Fn(() => {
    const world = screenCoordinate.mul(unitsPerPixel).add(origin);
    const x = world.x;
    // Mirror ocean.waveHeight so the warning follows the exact same crest.
    const crest = sin(x.mul(0.024).sub(time.mul(2.8)))
      .mul(4.1)
      .add(sin(x.mul(0.067).add(time.mul(1.35))).mul(1.3));
    const signed = world.y.sub(WATER_LEVEL).sub(crest);
    const d = max(signed, 0);
    const dx = x.sub(center);
    const antialias = max(0.45, unitsPerPixel.mul(0.8));
    const coverage = smoothstep(antialias.negate(), antialias, signed.add(1.55));

    // Long swells and shorter wind ripples intersect at an oblique angle.
    // Distortion is stronger in the foreground than at the contact line.
    const swell = texture(
      noise,
      vec2(x.mul(0.021).add(time.mul(0.43)), d.mul(0.14).sub(time.mul(0.72))).div(128)
    );
    const ripple = texture(
      noise,
      vec2(
        x.mul(0.053).sub(time.mul(0.73)),
        d.mul(0.36).add(x.mul(0.003)).add(time.mul(0.96)).add(swell.r)
      ).div(128)
    );
    const bend = swell.g.sub(0.5).mul(20).add(ripple.r.sub(0.5).mul(12));
    const chop = ripple.g.mul(0.66).add(swell.r.mul(0.34));
    const streaks = smoothstep(0.56, 0.73, chop);
    const slope = smoothstep(0, 100, d);
    const glitter = smoothstep(0.65, 0.78, ripple.b.mul(0.7).add(swell.b.mul(0.3)));
    const open = float(1).sub(smoothstep(36, 133, d));
    const textureFade = float(1).sub(smoothstep(9, 103, d));

    // Leave swimmers and shark fins legible under the brightest path.
    const nearA = world.sub(sharks.xy).div(vec2(67, 25)).length();
    const nearB = world.sub(sharks.zw).div(vec2(67, 25)).length();
    const clear = smoothstep(0.55, 1.1, nearA.min(nearB));
    // Increase extinction over the submerged terrain sides. The shark mask
    // still lets silhouettes show through, without leaving the bodies dry.
    const sandbar = float(1).sub(smoothstep(beach.add(44), beach.add(92), abs(dx)));
    const transparent = mix(0.45, sandbar.mul(0.32).add(0.59), clear);
    const base = mix(mix(shallow, turquoise, smoothstep(0, 52, d)), deep, smoothstep(24, 197, d));
    const water = base
      .add(chop.sub(0.5).mul(0.065).mul(textureFade))
      .add(streaks.mul(0.081).mul(textureFade))
      .toVar();

    // The reflection strip is sampled upside down, compressed with distance
    // and broken into bands. Its source includes the actual palms and actors.
    const u = dx
      .add(bend.mul(slope.add(0.68)))
      .div(MIRROR_WIDTH)
      .add(0.5);
    const h = d.mul(3.75).add(d.mul(d).mul(0.017)).add(chop.sub(0.5).mul(55));
    const reflected = texture(mirror, vec2(u, float(1).sub(h.div(MIRROR_HEIGHT))));
    const shore = float(1).sub(smoothstep(beach.sub(58), beach.add(28), abs(dx)));
    const strength = shore.mul(float(1).sub(smoothstep(13, 69, d))).mul(clear);
    const tint = mix(vec3(0.85, 1, 1), vec3(0.45, 0.88, 1), smoothstep(4, 34, d));
    water.assign(mix(water, reflected.rgb.mul(tint), strength.mul(ripple.a.mul(0.29).add(0.105))));

    // Broken light paths expand toward the viewer. Keep the warm fire trail
    // and electric-blue strike separate from the sun and moon.
    const radius = d.mul(0.54).add(25);
    const path = abs(x.sub(sun).add(bend.mul(2.1))).div(radius);
    const beam = float(1).sub(smoothstep(0.05, 1.18, path));
    const bright = beam.mul(streaks.mul(1.35).add(glitter).add(0.15)).mul(open).mul(clear);
    water.assign(mix(water, shine, clamp(bright, 0, 1)));
    const fireTrail = float(1).sub(smoothstep(0, 33, abs(x.sub(fire.x).add(bend))));
    water.assign(mix(water, vec3(1, 0.62, 0.22), fire.y.mul(fireTrail).mul(streaks).mul(strength)));
    const charged = float(1).sub(smoothstep(0, 105, abs(x.sub(flash.x).add(bend))));
    water.addAssign(vec3(0.44, 0.85, 1).mul(charged).mul(flash.y).mul(open).mul(chop));

    // The daylight edge breaks into scallops on the shoals.
    const bank = float(1).sub(smoothstep(12, 58, abs(abs(dx).sub(beach))));
    const spray = texture(
      noise,
      vec2(x.mul(0.19).sub(time.mul(0.65)), d.mul(0.36).add(swell.g)).div(128)
    );
    const foamWidth = bank.mul(spray.r.mul(2.1).add(swell.r.mul(2))).add(1.3);
    const edge = float(1).sub(
      smoothstep(foamWidth.sub(antialias), foamWidth.add(antialias), signed)
    );
    const lace = bank.mul(smoothstep(0.52, 0.72, spray.b)).mul(float(1).sub(smoothstep(2, 11, d)));
    const froth = max(edge, lace);
    water.assign(mix(water, foam, froth));
    water.addAssign(vec3(0.55, 0.8, 0.9).mul(glitter).mul(0.18).mul(textureFade));

    const alpha = coverage.mul(mix(mix(transparent, 1, slope), 1, froth));
    return vec4(clamp(water, 0, 1).mul(alpha), alpha);
  })();
  return {
    material,
    noise,
    origin,
    unitsPerPixel,
    center,
    time,
    beach,
    sun,
    sharks,
    flash,
    fire,
    shallow,
    turquoise,
    deep,
    shine,
    foam,
  };
}
