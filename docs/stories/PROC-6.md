# PROC-6 · Procedural Mercury & Inner-System Neighbours

**Status:** Planned

## Goal
Recreate Mercury and its inner-system sky neighbours (Venus, Earth, Moon) completely procedurally, capturing Mercury's heavily cratered crust, Caloris Basin, lobate scarps, bright-rayed young craters, and intense inner-system solar exposure.

## Scope
- `src/scenes/mercury.ts` & `src/worlds/mercury.ts`:
  - 3D displaced Mercury ellipsoid (`2440.53 × 2438.26 km`) featuring Caloris Planitia & surrounding Caloris Montes, Rembrandt & Beethoven basins, lobate scarps/tectonic ridges, saturated multi-scale impact craters, bright ejecta-ray young craters (Debussy, Kuiper, Hokusai), and dark Low-Reflectance Material (LRM) patches.
  - Calibrated slate-taupe/warm-grey Mercury palette with harvested Hapke scattering (`w=0.270, b=0.242, c=0.558, bs0=2.163, hs=0.050, theta=18.77°`) and `MERCURY_EXPOSURE`.
  - Analytical Venus, Earth, and Moon sky points computed from `src/core/ephemeris.ts` (zero fetches to `neighbours.bin`, `public/data/mercury/`, or `solar-system-mercury-data`).

## Mobile Performance Budget
- Mercury: 1 draw call (displaced ellipsoid + TSL micro-relief & Hapke).
- Zero per-frame allocations (`npm run alloc -- world=mercury` passes).

## Acceptance Criteria
- [ ] `/mercury/` loads with zero network fetches to `public/data/` or `solar-system-mercury-data`.
- [ ] Mercury shows Caloris Basin, heavily cratered 3D relief, bright crater rays, LRM contrast, and realistic phase shading.
- [ ] Venus, Earth, and the Moon appear accurately in Mercury's sky with Stars boost and labels working.
- [ ] Headless WebGPU captures visually verified; `npm run check` passes.
- [ ] Code review completed with all top-level blocking findings resolved.
