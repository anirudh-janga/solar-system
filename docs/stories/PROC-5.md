# PROC-5 · Procedural Mars, Dusty Atmosphere, Phobos & Deimos

**Status:** Planned

## Goal
Recreate Mars, its thin dusty atmosphere, and its moons Phobos and Deimos completely procedurally — adding real 3D relief for Mars's iconic geological provinces and atmospheric depth while preserving realistic photometry and orbital mechanics.

## Scope
- `src/scenes/mars.ts` & `src/worlds/mars.ts`:
  - 3D displaced Martian oblate ellipsoid (`3396.19 × 3376.2 km`) featuring the north–south hemispheric dichotomy, Tharsis volcanic rise (Olympus Mons, Arsia/Pavonis/Ascraeus Mons, Elysium Mons), Valles Marineris giant rift canyon, Hellas & Argyre impact basins, and multi-scale craters/eroded ridges.
  - Calibrated Martian palette (rust/ochre dust plains, dark basaltic Syrtis Major / Acidalia / Meridiani regions, bright north & south polar ice caps) with harvested Mars Hapke photometry (`w=0.500, b=0.01, c=1, bs0=1.134, hs=0.135`).
  - Procedural thin dusty Martian atmosphere shell (warm butterscotch-amber day limb haze, subtle twilight scatter near the terminator).
- `src/scenes/marsMoons.ts`:
  - Procedural 3D displaced triaxial ellipsoids for Phobos (`13.0×11.4×9.1 km`, with Stickney crater and surface grooves) and Deimos (`7.8×6.0×5.1 km`, smooth cratered regolith), lit with harvested `PHOBOS_LAW` / `DEIMOS_LAW`, Mars eclipse shadow, and distant point-source fallback.
- Analytical Earth & Moon sky points in Mars's sky.
- Wire `/mars/` to zero fetches from `public/data/mars/` or `solar-system-mars-data`.

## Mobile Performance Budget
- Mars: 2 draw calls (surface + atmosphere); Phobos & Deimos: 2 draw calls each (mesh + distant point).
- Zero per-frame allocations (`npm run alloc -- world=mars` passes).

## Acceptance Criteria
- [ ] `/mars/` loads with zero network fetches to `public/data/` or `solar-system-mars-data`.
- [ ] Mars shows Olympus Mons, Valles Marineris, Hellas Basin, polar ice caps, ochre/basalt colour contrast, and a subtle dusty atmospheric limb haze.
- [ ] Phobos and Deimos render as irregular cratered 3D shapes close up, cast/receive Mars's eclipse shadow, and transition cleanly to point sources at distance.
- [ ] Headless WebGPU captures visually verified; `npm run check` passes.
- [ ] Code review completed with all top-level blocking findings resolved.
