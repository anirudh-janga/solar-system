// Earth in the Moon's sky: real coastlines and land brightness as harmonic fields evaluated per
// vertex (core/earthSurface.ts), oceans with solar specular glint, polar ice, generated cloud cover, and a Rayleigh blue atmospheric limb halo with warm
// sunset terminator. Works at every date/time with zero static satellite WebP textures.
import {
  BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  dot,
  float,
  Fn,
  length,
  max,
  mix,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import { earthGrid } from '../core/earthSurface';
import { j2000ToScene, type MoonEpoch, type Vec3 } from '../core/moon';
import { displayValue } from '../core/photometry';
import { createAtmosphereMesh, packSurface } from './proceduralBody';
import { fbm3D, fresnelRim, gradientNoise } from './proceduralNoise';

/** Earth's radii from SPICE (pck00011.tpc BODY399_RADII), km. */
export interface EarthBody {
  readonly radiiKm: Vec3;
}

/**
 * Earth's disc-averaged I/F (R, G, B) as seen from the Moon, harvested from
 * public/data/earth/faces.json (Himawari-9 + GOES-18) to drive physically-scaled earthshine.
 */
export const EARTH_DISC_IOVERF: Vec3 = [0.070408, 0.081915, 0.094397];

/** Fine enough for the land field's 2° detail; Earth is only ever small in the Moon's sky. */
const COLUMNS = 256;
const ROWS = 128;

/**
 * Earth's ellipsoid, km, with geodetic latitude vertices in the IAU_EARTH-aligned local frame
 * (x = lon 0°, y = north pole, -z = lon 90°E) matching the rotation matrix below.
 */
function ellipsoid(radiiKm: Vec3): SphereGeometry {
  const [a, , c] = radiiKm;
  const e2 = 1 - (c * c) / (a * a);
  const geometry = new SphereGeometry(1, COLUMNS, ROWS);
  const position = geometry.getAttribute('position');
  const uvs = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const lon = (uvs.getX(i) * 360 - 180) * (Math.PI / 180);
    const lat = (uvs.getY(i) * 180 - 90) * (Math.PI / 180);
    const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    const across = n * Math.cos(lat);
    position.setXYZ(
      i,
      across * Math.cos(lon),
      n * (1 - e2) * Math.sin(lat),
      -across * Math.sin(lon),
    );
  }
  const grid = earthGrid(COLUMNS, ROWS);
  geometry.setAttribute(
    'surface',
    new BufferAttribute(packSurface(grid.land, grid.brightness, grid.land), 3),
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Procedural Earth in the Moon's sky: 2 draw calls (surface ellipsoid + Rayleigh atmosphere shell),
 * positioned and oriented by `epoch.j2000ToEarthFixed` at every date/time.
 */
export function createEarth(epoch: MoonEpoch, body: EarthBody): Group {
  const group = new Group();
  group.name = 'earth';

  const [x, y, z] = epoch.j2000ToEarthFixed;
  const along = (v: Vec3): Vector3 => new Vector3(...j2000ToScene(v));
  const basis = new Matrix4().makeBasis(along(x), along(z), along([-y[0], -y[1], -y[2]]));
  const centreVec = along(epoch.earthDirectionJ2000).multiplyScalar(epoch.earthDistanceKm);

  group.matrix.copy(basis).setPosition(centreVec);
  group.matrixAutoUpdate = false;
  group.matrixWorldNeedsUpdate = true;

  const sunScene = j2000ToScene(epoch.sunDirectionJ2000);
  const sun = uniform(new Vector3(...sunScene));
  const centre = uniform(centreVec.clone());
  const scale = uniform(displayValue(1, epoch.earthSunDistanceKm));

  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar('earthDir');
    const normal = normalize(positionWorld.sub(centre)).toVar('earthNormal');
    const view = normalize(cameraPosition.sub(positionWorld)).toVar('earthView');
    const ndl = dot(normal, sun).toVar('earthNdl');

    // Real coastlines, from the harmonic land field; noise supplies the coast's own raggedness.
    const measured = attribute<'vec3'>('surface', 'vec3').toVar('earthMeasured');
    const rough = fbm3D(d.mul(21), 3).sub(0.5).toVar('earthRough');
    const land = measured.x.add(rough.mul(0.35)).toVar('earthLandField');
    const landMask = smoothstep(0.44, 0.54, land).toVar('earthLand');
    const shelfMask = smoothstep(0.2, 0.46, land).mul(landMask.oneMinus());
    const latitude = d.y.toVar('earthLatitude');

    const oceanCol = mix(vec3(0.008, 0.026, 0.072), vec3(0.014, 0.06, 0.1), shelfMask);
    // Forest is dark, savanna and steppe between, desert bright: Blue Marble's own brightness.
    const bright = measured.y.add(rough.mul(0.08));
    const landCol = mix(
      mix(vec3(0.028, 0.055, 0.02), vec3(0.13, 0.115, 0.055), smoothstep(0.05, 0.16, bright)),
      vec3(0.4, 0.29, 0.17),
      smoothstep(0.15, 0.42, bright),
    );
    // Snow and ice: bright land near the poles, and the floating Arctic pack.
    const landIce = smoothstep(0.42, 0.6, bright).mul(smoothstep(0.8, 0.88, abs(latitude)));
    const seaIce = smoothstep(0.955, 0.98, latitude.add(rough.mul(0.05)));
    const iceMask = max(landIce, seaIce).toVar('earthIce');
    const surfaceBase = mix(mix(oceanCol, landCol, landMask), vec3(0.7, 0.74, 0.78), iceMask);

    // Clouds: broken fields swirled by a slow warp, thickest along the equatorial rain belt and the
    // two storm tracks near 55 degrees, thinnest over the subtropical deserts.
    const swirl = vec3(
      gradientNoise(d.mul(2.6).add(vec3(3.1, 1.4, -2.2))).w,
      gradientNoise(d.mul(2.6).add(vec3(-4.2, 2.7, 1.8))).w,
      gradientNoise(d.mul(2.6).add(vec3(1.5, -3.6, 4.1))).w,
    );
    const cloudNoise = fbm3D(vec3(d.x, d.y.mul(1.7), d.z).mul(4.2).add(swirl.mul(2.6)), 5);
    const sinLat = abs(latitude);
    const belts = smoothstep(0.02, 0.16, sinLat)
      .oneMinus()
      .mul(0.05)
      .add(smoothstep(0.5, 0.8, sinLat).mul(0.075));
    const cloudMask = smoothstep(0.47, 0.7, cloudNoise.add(belts)).toVar('earthCloudMask');

    // Solar specular glint over sunlit, ice-free oceans, attenuated by cloud cover (zero on night side)
    const hv = sun.add(view);
    const halfVec = hv.div(max(length(hv), 1e-5));
    const spec = pow(max(dot(normal, halfVec), 0), 48)
      .mul(smoothstep(float(0), float(0.08), ndl))
      .mul(float(1).sub(landMask))
      .mul(float(1).sub(iceMask))
      .mul(float(1).sub(cloudMask.mul(0.85)))
      .mul(0.42);

    // Diffuse sunlight + soft terminator twilight reddening
    const sunDiff = max(ndl, 0);
    const terminator = smoothstep(-0.14, 0.18, ndl).mul(float(1).sub(smoothstep(0.18, 0.45, ndl)));
    const twilightTint = mix(vec3(1, 1, 1), vec3(1.18, 0.78, 0.52), terminator.mul(0.5));

    // Blend surface + bright white clouds + subtle aerial Rayleigh blue haze toward limb
    const litSurface = surfaceBase.mul(sunDiff).add(vec3(spec)).mul(twilightTint);
    const litClouds = vec3(0.78, 0.81, 0.85)
      .mul(smoothstep(-0.08, 0.85, ndl))
      .mul(twilightTint);
    const combined = mix(litSurface, litClouds, cloudMask.mul(0.92));

    const rim = fresnelRim(normal, view, 3.0);
    const airScatter = vec3(0.12, 0.27, 0.55)
      .mul(rim)
      .mul(smoothstep(-0.15, 0.45, ndl))
      .mul(0.55);

    return vec4(combined.add(airScatter).mul(scale), 1);
  })();

  const surface = new Mesh(ellipsoid(body.radiiKm), material);
  surface.name = 'earth-surface';
  group.add(surface);

  // Luminous Rayleigh blue limb halo in local group coordinates (where Y is Earth's polar axis)
  const [eqKm, , polKm] = body.radiiKm;
  const atmosphere = createAtmosphereMesh({
    radiiKm: [eqKm, polKm, eqKm],
    scale: 1.032,
    sunScene,
    dayColour: [0.22, 0.52, 1.0],
    twilightColour: [0.95, 0.42, 0.18],
    intensity: displayValue(0.65, epoch.earthSunDistanceKm),
    rimPower: 3.4,
    name: 'earth-atmosphere',
  });
  group.add(atmosphere);

  return group;
}
