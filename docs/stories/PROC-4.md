# PROC-4 · Procedural Moon & Procedural Earth

**Status:** Planned

## Goal
Recreate The Moon and Earth (in the Moon's sky) completely procedurally — balancing geological realism (real basin/crater placements, Sato Hapke photometry, earthshine) with visually striking detail (3D cratered relief, ray systems, Earth's continents, oceans with specular glint, clouds, and atmospheric halo).

## Scope
- `src/scenes/moon.ts` & `src/worlds/moon.ts`:
  - 3D displaced lunar surface with real-coordinate maria basins (Oceanus Procellarum, Mare Imbrium, Serenitatis, Tranquillitatis, Crisium, Nectaris, Nubium, Humorum, Orientale, South Pole–Aitken), multi-scale procedural Voronoi craters with raised rims & central peaks, and TSL micro-regolith bump detail.
  - Lunar regolith palette (dark basaltic maria with subtle blue/brown mineral tint, bright anorthositic highlands, fresh ray systems around Tycho/Copernicus/Kepler/Aristarchus).
  - Harvested Sato et al. median Hapke parameters (`w=0.338, b=0.233, c=0.370, bs0=1.716, hs=0.060, theta=23.66°`), physical + boosted earthshine, and even-lighting toggle.
- `src/scenes/earth.ts`:
  - Procedural Earth with multi-octave continents (forests, deserts, mountains), deep oceans with solar specular glint, polar ice caps, animated/swirling procedural cloud layer, and a Rayleigh blue atmospheric limb halo + warm terminator glow — available at **every** date/time.
- `src/scenes/stars.ts`:
  - Switch `loadStarField()` to use the procedural starfield (`src/core/proceduralStars.ts`) instead of fetching `public/data/stars/bsc5.bin`.
- Wire `/moon/` to analytical ephemeris, procedural stars, and compact TS landmarks (zero fetches to `public/data/` or `terrain/`).

## Mobile Performance Budget
- Moon: 1 draw call (displaced sphere + TSL micro-relief & Hapke); Earth: 2 draw calls (surface + atmosphere shell); Stars: 1 instanced draw call.
- Zero per-frame allocations (`npm run alloc` passes).

## Acceptance Criteria
- [ ] `/moon/` loads with zero network fetches to `public/data/` or `terrain/`.
- [ ] Moon shows recognizable nearside maria, 3D crater relief along the terminator, realistic lunar hues, and working Lighting/Earthshine/Stars/Orbit/Labels controls.
- [ ] Earth in the Moon's sky shows continents, oceans, clouds, polar caps, and atmospheric limb glow at every epoch (including "Now").
- [ ] Headless WebGPU captures visually verified; `npm run check` passes.
- [ ] Code review completed with all top-level blocking findings resolved.
