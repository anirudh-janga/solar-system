// Bright ray systems of young craters: thin streaks thrown out along great circles, broken up with
// distance, over a bright blanket at the rim. The measured albedo already carries each system's
// broad glow, so this adds only the streaks it is too coarse for.
import { acos, clamp, dot, exp, float, If, max, normalize, smoothstep, vec3 } from 'three/tsl';
import type { LandmarkRecord } from '../core/landmarks';
import { dirFromLonLatDeg } from '../core/lonLat';
import { gradientNoise, type FloatNode, type Vec3Node } from './proceduralNoise';
import { weight } from './surfaceDetail';

/** The finest streaks' frequency around the compass, cells per radian. */
const STREAKS = 11;

export interface RaySystem {
  readonly centre: readonly [number, number, number];
  /** Crater radius and the rays' reach, radians of arc. */
  readonly radius: number;
  readonly reach: number;
  readonly strength: number;
}

/** Ray systems for named craters: [name, reach in crater radii, strength]. */
export function raySystems(
  landmarks: readonly LandmarkRecord[],
  radiusKm: number,
  rays: readonly (readonly [name: string, reachRadii: number, strength: number])[],
): readonly RaySystem[] {
  return rays.map(([name, reachRadii, strength]) => {
    const crater = landmarks.find((l) => l.name === name && l.kind === 'crater');
    if (crater === undefined) throw new Error(`no crater ${name} in the catalogue`);
    const radius = crater.diameterKm / 2 / radiusKm;
    return {
      centre: dirFromLonLatDeg(crater.lonDeg, crater.latDeg),
      radius,
      reach: radius * reachRadii,
      strength,
    };
  });
}

/** Summed ray brightness, 0 upwards. Call inside a material's `Fn`. */
export function rayBrightness(
  d: Vec3Node,
  footprint: FloatNode,
  systems: readonly RaySystem[],
): FloatNode {
  const total = float(0).toVar();
  // Lines of the compass around a crater, bent a little so they are not ruler-straight, and broken
  // into patches: both shared by every system.
  const bend = gradientNoise(d.mul(9)).w.mul(0.16).toVar();
  const patches = smoothstep(-0.28, 0.3, gradientNoise(d.mul(34)).w).toVar();
  systems.forEach((system, i) => {
    const centre = vec3(...system.centre);
    const cosine = dot(d, centre).toVar();
    If(cosine.greaterThan(Math.cos(Math.min(system.reach, Math.PI))), () => {
      const angle = acos(clamp(cosine, -1, 1)).toVar();
      const outward = normalize(d.sub(centre.mul(cosine)).add(1e-6)).toVar();
      const seed = vec3(3.7 * i + 1.3, -2.9 * i, 5.1 * i - 4.4);
      const wide = gradientNoise(outward.add(bend).mul(3.1).add(seed)).w;
      const fine = gradientNoise(outward.add(bend).mul(STREAKS).sub(seed)).w;
      const streaks = smoothstep(0.02, 0.3, wide.mul(0.75).add(fine.mul(0.8)));
      const fade = float(1).sub(angle.div(system.reach)).toVar();
      const beyondRim = smoothstep(system.radius, system.radius * 2.4, angle);
      // Streaks crowd together towards the crater, so they grow too fine to draw there first.
      const shown = weight(float(STREAKS).div(max(angle, system.radius)), footprint);
      const rays = streaks.mul(patches).mul(fade).mul(beyondRim).mul(shown);
      const blanket = exp(max(angle.div(system.radius).sub(1), 0).mul(-1.6)).mul(0.6);
      total.addAssign(rays.add(blanket).mul(system.strength));
    });
  });
  return total;
}
