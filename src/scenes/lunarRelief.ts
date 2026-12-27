import {
  If,
  abs,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  length,
  max,
  mix,
  normalize,
  sign,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import { craterField3D, fbm3D, type FloatNode, type Vec3Node } from './proceduralNoise';

// Cell widths in km. Impact diameters range from 20% to 88% of a cell.
// Each band is fixed in lunar coordinates, including while the camera moves.
const CELLS_KM = [210, 64, 19, 5.6, 1.7, 0.5, 0.15];

export function lunarRelief(
  direction: Vec3Node,
  baseNormal: Vec3Node,
  mare: FloatNode,
  radiusKm: number,
  interior: FloatNode,
) {
  const surface = direction.mul(radiusKm);
  const dx = dFdx(surface).toVar();
  const dy = dFdy(surface).toVar();
  const pixel = max(length(dx), length(dy)).toVar();
  let heightX: FloatNode = float(0);
  let heightY: FloatNode = float(0);
  let ejecta: FloatNode = float(0);
  let dust: FloatNode = float(0);
  let p = surface;

  for (const cell of CELLS_KM) {
    // Rotate the lattice between bands. Erode the plains less than the highlands.
    p = vec3(p.y.mul(0.8).add(p.z.mul(0.6)), p.z.mul(0.8).sub(p.y.mul(0.6)), p.x).toVar();
    const q = p.div(cell).add(vec3(8.2, -4.1, 3.7));
    const rock = float(0).toVar();
    const crater = float(0).toVar();
    // A band finer than a pixel has faded out: do not evaluate it. The margin over the fade's
    // end keeps all four pixels of a quad on the same side wherever the fade is above zero, so
    // that the derivatives below, which stay outside the branch, never mix real and skipped values.
    If(pixel.lessThan((cell / 7) * 1.25), () => {
      rock.assign(fbm3D(q.mul(2.7), 2).sub(0.5));
      crater.assign(craterField3D(q.add(rock.mul(0.055)), 1));
    });
    const weights = vec2(cell >= 19 ? float(1).sub(interior) : float(1), 1);
    // Differentiate each unfiltered layer separately: a changing footprint
    // must never introduce its own apparent slope along the horizon.
    const height = vec2(crater.mul(0.17), rock.mul(0.024)).mul(cell).toVar();
    const fade = float(1)
      .sub(smoothstep(cell / 18, cell / 7, pixel))
      .toVar();
    heightX = heightX.add(dot(dFdx(height).toVar(), weights).mul(fade));
    heightY = heightY.add(dot(dFdy(height).toVar(), weights).mul(fade));
    ejecta = ejecta.add(crater.mul(fade).mul(weights.x));
    dust = dust.add(rock.mul(fade));
  }

  // Surface gradient in the body frame (Mikkelsen). Work in km for both
  // position and elevation, preserving slopes across distance and tilt.
  const u = cross(dy, direction);
  const v = cross(direction, dx);
  const det = dot(dx, u);
  const strength = mix(float(1), float(0.42), mare);
  const gradient = u
    .mul(heightX)
    .add(v.mul(heightY))
    .mul(sign(det).div(max(abs(det), 1e-10)))
    .mul(strength);
  const normal = normalize(baseNormal.sub(gradient.div(max(1, length(gradient).mul(1.2)))));
  return { normal, relief: ejecta.mul(strength), dust: dust.mul(strength) };
}
