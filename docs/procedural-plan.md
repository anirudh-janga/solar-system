# Procedural Solar System — Architecture & Delivery Plan

**Decision (2026-12-22):** Pivot from static scientific asset hosting (multi-GB streamed terrain tiles, satellite WebP maps, and binary SPICE tables) to **GPU-first procedural generation** in TypeScript and Three.js TSL on WebGPU.

## Goals

1. **Zero static world assets:** Remove `public/data/`, external terrain data repositories (`anirudh-janga/solar-system-mars-data` and `anirudh-janga/solar-system-mercury-data`, archived in PROC-1), and offline multi-GB data pipelines. Only lightweight bundled UI fonts (`public/fonts/`) remain as static files.
2. **Realism balanced with visual craft:** Harvest physical parameters, Hapke photometry constants, colour palettes, orbital elements, and major landmark/basin coordinates from the existing static assets before removing them, then recreate every solar system body procedurally with real 3D geometric depth, atmospheric scattering where physically present, and crisp lighting.
3. **Mobile-first WebGPU performance (latest iPhones & iPads):**
   - **Frame rate target:** Smooth 60–120 fps on Apple Silicon iPhone/iPad (A17 Pro / A18 / M2 / M4) Safari WebGPU.
   - **Zero per-frame JS allocations:** `npm run alloc` remains a hard gate across all worlds.
   - **Draw-call budget:** ≤ 2 draw calls per major planetary body (1 displaced body mesh + optional 1 atmosphere shell), 1 instanced draw call for the starfield. No 3D-tile streaming overhead.
   - **Shader budget:** 3D unit-sphere noise/crater evaluation in TSL, in levels skipped when too fine to see (zero polar pinching, zero ±180° seams, zero WGSL derivative-in-branch bugs), bounded FBM octaves (4–6) to keep Apple TBDR fragment cost low, and `MAX_PIXEL_RATIO = 2`.
   - **Bundle & startup budget:** Initial JS well under the 400 KB brotli budget (removing `3d-tiles-renderer` shrinks the bundle significantly); near-instant cold start with zero multi-MB network fetches.
4. **Small, contained, reviewed PRs:** Every story lands in its own focused PR with an explicit code review and all top-level blocking findings resolved before merge.

## Solar System Bodies Recreated

| Body / Feature | Current Static Implementation | New Procedural Implementation |
| --- | --- | --- |
| **Starfield** | `public/data/stars/bsc5.bin` (9,096 stars) | Deterministic procedural Milky Way + ~8,500 blackbody-coloured stars + ~50 real bright anchor stars (Orion, Sirius, Vega, etc.) |
| **Ephemeris & Timelines** | SPICE `ephemeris.json`, `timeline.bin`, `moons/*.bin`, `neighbours.bin` (2026–2030 only) | Analytical Keplerian + lunar + IAU rotational ephemeris in `src/core/ephemeris.ts` (works for any date) |
| **The Moon** | LRO WAC/LOLA WebP + Hapke `.bin` + 671 MB quantized-mesh tiles | 3D displaced procedural sphere with real-coordinate maria basins, multi-scale Voronoi craters, ejecta rays, micro-regolith bump, Sato Hapke shading & earthshine |
| **Earth (from Moon)** | Single-instant 2048×1024 satellite WebP or uniform sphere | Procedural continents, oceans with solar specular glint, polar ice caps, swirling clouds & Rayleigh blue atmospheric limb halo (works at any date) |
| **Mars** | OMEGA/HRSC/HST WebP + 494 MB external tile repo | 3D displaced procedural ellipsoid with hemispheric dichotomy, Tharsis volcanoes (Olympus Mons), Valles Marineris rift, Hellas/Argyre basins, polar ice caps, calibrated ochre/basalt palette & **new dusty atmospheric limb haze** |
| **Phobos & Deimos** | Static `.bin.gz` stereo/Viking meshes | Procedurally displaced triaxial ellipsoids (Stickney crater + grooves on Phobos; smooth cratered regolith on Deimos), Mars eclipse shadow & distant point fallback |
| **Mercury** | MESSENGER MDIS WebP + 489 MB external tile repo | 3D displaced heavily cratered ellipsoid with Caloris & Rembrandt basins, lobate scarps, bright-rayed young craters, dark LRM patches & harvested Hapke shading |
| **Sky Neighbours & Labels** | Static `landmarks.json`, `neighbours.bin` | Compact TypeScript IAU landmark catalogue (`src/core/landmarks.ts`) & analytical Venus/Earth/Moon sky positions |

## Story & PR Roadmap

| Story / PR | Title | Scope |
| --- | --- | --- |
| [PROC-1](stories/PROC-1.md) | Plan, Stories & Archive Static Repos | Archive `solar-system-mars-data` and `solar-system-mercury-data`; commit plan, stories, and updated `CLAUDE.md` |
| [PROC-2](stories/PROC-2.md) | Core Procedural Math | Analytical ephemeris (`src/core/ephemeris.ts`), procedural starfield (`src/core/proceduralStars.ts`), compact landmarks (`src/core/landmarks.ts`) |
| [PROC-3](stories/PROC-3.md) | Shared GPU Procedural Engine | Mobile-optimized TSL 3D noise/crater library (`src/scenes/proceduralNoise.ts`), displaced planetary mesh & atmosphere builder (`src/scenes/proceduralBody.ts`) |
| [PROC-4](stories/PROC-4.md) | Procedural Moon & Earth | Recreate Moon & Earth procedurally; wire `/moon/` to zero static world data |
| [PROC-5](stories/PROC-5.md) | Procedural Mars, Atmosphere, Phobos & Deimos | Recreate Mars + dusty atmosphere + Phobos & Deimos procedurally; wire `/mars/` to zero static world data |
| [PROC-6](stories/PROC-6.md) | Procedural Mercury & Neighbours | Recreate Mercury + analytical sky neighbours procedurally; wire `/mercury/` to zero static world data |
| [PROC-7](stories/PROC-7.md) | Remove Static Assets, Update CI & Verify | Delete `public/data/`, legacy pipelines, `3d-tiles-renderer`; update CI, captures, docs; verify `check`, `alloc`, and visual renders |
| [PROC-8](stories/PROC-8.md) | Real Maps, Detail by Height & Smooth Frames | Measured large-scale maps as spherical harmonics, detail levels by camera height, IAU moon rotation and orbits, adaptive resolution |
