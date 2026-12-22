# PROC-3 · Shared GPU Procedural Engine (TSL 3D Noise, Displaced Geometry & Atmosphere)

**Status:** Planned

## Goal
Build a reusable, mobile-optimized procedural rendering foundation in TSL (`three/tsl`) and Three.js WebGPU that produces seamless 3D planetary surfaces with real geometric depth and smooth frame times on Apple Silicon iPhones and iPads.

## Scope
- `src/scenes/proceduralNoise.ts`:
  - Branch-free 3D hash, value/gradient noise, FBM (4–6 octaves), ridged multifractal FBM, and 3D Voronoi/cellular crater field primitives in TSL.
  - Pure 3D unit-sphere evaluation (zero equirectangular polar pinching, zero ±180° seam, zero WGSL derivative-in-branch issues).
- `src/scenes/proceduralBody.ts`:
  - Reusable high-density displaced sphere/ellipsoid geometry builder: evaluates a CPU height function on a subdivided sphere/icosahedron to produce real 3D silhouette/crater/mountain depth and accurate vertex normals, while TSL fragment shaders add crisp micro-relief normal perturbation and fine albedo/colour variation.
  - Reusable procedural Hapke + optional atmospheric Fresnel/Rayleigh-Mie limb scattering shell (`createAtmosphereMesh`) for worlds with atmospheres (Earth, Mars).

## Mobile Performance Budget
- ≤ 2 draw calls per planetary body (1 surface mesh + optional 1 atmosphere shell).
- Vertex count tuned for smooth silhouettes without starving mobile vertex/raster stages (~40k–65k vertices per hero world, ~5k–10k for small moons).
- Zero per-frame allocations; all uniforms allocated once at stage creation.

## Acceptance Criteria
- [ ] All TSL noise and crater functions are branch-free and safe under WGSL uniform control flow rules.
- [ ] Displaced planetary mesh builder produces finite positions, unit-length normals, and accurate bounding spheres/heights.
- [ ] Atmosphere shell renders smoothly with additive/alpha limb scattering and zero depth-fighting under reversed-Z float32 depth.
- [ ] Unit tests verify CPU-side height/displacement helpers and geometry invariants; `npm run check` passes.
- [ ] Code review completed with all top-level blocking findings resolved.
