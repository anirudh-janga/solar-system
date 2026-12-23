// Valles Marineris's walls: the nearest chasma's edge, as a slope (core/marsSurface.ts).
import { clamp, dot, float, If, length, max, smoothstep, vec3 } from 'three/tsl';
import { MARS_CHASMATA } from '../core/marsSurface';
import { dirFromLonLatDeg } from '../core/lonLat';
import { gradientNoise, type FloatNode, type Vec3Node } from './proceduralNoise';
import { weight } from './surfaceDetail';

const DEG = Math.PI / 180;
/** Walls about 45 km across, terraces and all, falling 7 km, half of it on steep scarps. */
const WALL_WIDTH = 0.75 * DEG;
const WALL_SLOPE = 0.42;
/** Landslides and side canyons push the rims in and out: [cells per radius, reach]. */
const RAGGED = [
  [19, 0.55 * DEG],
  [61, 0.26 * DEG],
  [190, 0.09 * DEG],
] as const;

const CHASMATA = MARS_CHASMATA.map(([lon0, lat0, lon1, lat1, halfWidth]) => ({
  from: dirFromLonLatDeg(lon0, lat0),
  to: dirFromLonLatDeg(lon1, lat1),
  halfWidth: halfWidth * DEG,
}));
const CENTRE = dirFromLonLatDeg(-67, -8);

/** The walls' slope vector at `d`; zero away from them. Call inside a material's `Fn`. */
export function chasmaWalls(at: Vec3Node, footprint: FloatNode): Vec3Node {
  const slope = vec3(0).toVar();
  If(dot(at, vec3(...CENTRE)).greaterThan(Math.cos(30 * DEG)), () => {
    const d = at.toVar();
    for (const [frequency, reach] of RAGGED) {
      d.addAssign(gradientNoise(at.mul(frequency)).xyz.mul(reach));
    }
    const nearest = float(1).toVar();
    const outward = vec3(0).toVar();
    for (const { from, to, halfWidth } of CHASMATA) {
      const a = vec3(...from);
      const axis: readonly [number, number, number] = [
        to[0] - from[0],
        to[1] - from[1],
        to[2] - from[2],
      ];
      const span2 = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
      const along = clamp(dot(d.sub(a), vec3(...axis)).div(span2), 0, 1).toVar();
      const offset = d.sub(a.add(vec3(...axis).mul(along))).toVar();
      const distance = max(length(offset), 1e-6).toVar();
      // Below zero inside: the chasmata merge where they meet, with no walls between them.
      // Each narrows to a point at both ends.
      const fromMiddle = along.mul(2).sub(1).toVar();
      const width = fromMiddle.mul(fromMiddle).mul(fromMiddle.mul(fromMiddle)).mul(0.9).oneMinus();
      const edge = distance.sub(width.mul(halfWidth)).toVar();
      If(edge.lessThan(nearest), () => {
        nearest.assign(edge);
        outward.assign(offset.div(distance));
      });
    }
    const wall = smoothstep(-WALL_WIDTH, -WALL_WIDTH * 0.35, nearest).mul(
      smoothstep(-WALL_WIDTH * 0.35, WALL_WIDTH * 0.1, nearest).oneMinus(),
    );
    slope.assign(
      outward
        .mul(wall)
        .mul(WALL_SLOPE)
        .mul(weight(0.5 / WALL_WIDTH, footprint)),
    );
  });
  return slope;
}
