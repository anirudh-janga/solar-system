// Procedural Earth in the Moon's sky (PROC-4): continents, oceans with solar specular glint,
// polar ice caps, swirling cloud cover, and a Rayleigh blue atmospheric limb halo with warm
// sunset terminator. Works at every date/time with zero static satellite WebP textures.
import { Group, Matrix4, Mesh, MeshBasicNodeMaterial, SphereGeometry, Vector3 } from 'three/webgpu';
import {
  abs,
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
import type { MoonEpoch } from '../core/api/bodies';
import { j2000ToScene, type Vec3 } from '../core/api/geometry';
import { displayValue } from '../core/api/photometry';
import { createAtmosphereMesh } from './proceduralBody';
import { fbm3D, fresnelRim, ridgedFbm3D } from './proceduralNoise';

/** Earth's radii from SPICE (pck00011.tpc BODY399_RADII), km. */
export interface EarthBody {
  readonly radiiKm: Vec3;
}

/**
 * Earth's disc-averaged I/F (R, G, B) as seen from the Moon, harvested from
 * public/data/earth/faces.json (Himawari-9 + GOES-18) to drive physically-scaled earthshine.
 */
export const EARTH_DISC_IOVERF: Vec3 = [0.070408, 0.081915, 0.094397];

/**
 * Earth's ellipsoid, km, with geodetic latitude vertices in the IAU_EARTH-aligned local frame
 * (x = lon 0°, y = north pole, -z = lon 90°E) matching the rotation matrix below.
 */
function ellipsoid(radiiKm: Vec3): SphereGeometry {
  const [a, , c] = radiiKm;
  const e2 = 1 - (c * c) / (a * a);
  const geometry = new SphereGeometry(1, 128, 64);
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

    // Continents & topography (seamless 3D FBM on unit sphere; y is north pole in local frame)
    const warp = vec3(
      fbm3D(d.mul(2.1).add(vec3(3.1, 1.4, -2.2)), 3),
      fbm3D(d.mul(2.1).add(vec3(-4.2, 2.7, 1.8)), 3),
      fbm3D(d.mul(2.1).add(vec3(1.5, -3.6, 4.1)), 3),
    ).toVar('earthWarp');
    const continent = fbm3D(d.mul(2.4).add(warp.mul(0.55)), 5).toVar('earthCont');
    const mountains = ridgedFbm3D(d.mul(8.5).add(warp.mul(0.35)), 4).toVar('earthMtn');
    const latAbs = abs(d.y).toVar('earthLat');

    // Sea level threshold (~70% ocean, ~30% land)
    const landMask = smoothstep(0.515, 0.54, continent).toVar('earthLand');
    const shelfMask = smoothstep(0.46, 0.52, continent).mul(float(1).sub(landMask));

    // Ocean colours: deep pelagic sapphire + turquoise coastal shelves
    const deepOcean = vec3(0.012, 0.042, 0.145);
    const coastalOcean = vec3(0.025, 0.145, 0.235);
    const oceanCol = mix(deepOcean, coastalOcean, shelfMask);

    // Land biomes: tropical/temperate forest, subtropical arid desert, alpine rock/snow
    const moisture = fbm3D(d.mul(4.5).add(vec3(-7.1, 3.2, 5.4)), 4);
    const subtropicBand = smoothstep(0.12, 0.32, latAbs).mul(
      float(1).sub(smoothstep(0.42, 0.62, latAbs)),
    );
    const aridMask = smoothstep(0.38, 0.68, subtropicBand.mul(float(1.15).sub(moisture)));
    const forestCol = mix(vec3(0.032, 0.105, 0.035), vec3(0.075, 0.145, 0.045), moisture);
    const desertCol = vec3(0.36, 0.26, 0.15);
    const alpineCol = vec3(0.32, 0.3, 0.28);
    const landHeight = smoothstep(0.54, 0.82, continent).mul(mountains);
    const landBase = mix(forestCol, desertCol, aridMask);
    const landCol = mix(landBase, alpineCol, smoothstep(0.38, 0.72, landHeight));

    // Polar ice caps (Antarctica + Arctic sea ice)
    const iceEdge = float(0.82).add(warp.x.sub(0.5).mul(0.08));
    const iceMask = smoothstep(iceEdge, iceEdge.add(0.06), latAbs).toVar('earthIce');
    const surfaceBase = mix(mix(oceanCol, landCol, landMask), vec3(0.76, 0.8, 0.85), iceMask);

    // Swirling procedural clouds (domain-warped FBM stretched slightly along latitude belts)
    const cloudP = vec3(d.x.mul(3.8), d.y.mul(5.8), d.z.mul(3.8)).add(warp.mul(1.15));
    const cloudNoise = fbm3D(cloudP, 5).toVar('earthCloud');
    const cloudMask = smoothstep(0.49, 0.74, cloudNoise).toVar('earthCloudMask');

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
    const airScatter = vec3(0.16, 0.38, 0.82)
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
