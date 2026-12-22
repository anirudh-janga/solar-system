# PROC-2 · Core Procedural Math (Analytical Ephemeris, Procedural Stars & Landmarks)

**Status:** Planned

## Goal
Replace static SPICE JSON/binary ephemerides, the static Bright Star Catalogue binary (`bsc5.bin`), and static landmark JSON files with pure TypeScript analytical/procedural generators in `src/core/` (zero `three` imports).

## Scope
- `src/core/ephemeris.ts`:
  - Analytical J2000 Keplerian heliocentric orbital elements for Mercury, Venus, Earth, and Mars.
  - Analytical lunar geocentric orbit + IAU rotational frames for Earth, Moon, Mars, Mercury, Phobos, and Deimos.
  - Functions producing `MoonEpoch`, `MarsEpoch`, `MercuryEpoch`, Mars satellite/neighbour positions, and Mercury sky neighbours for **any** UTC timestamp (and exact epoch IDs `full-2026-01`, `first-quarter-2026-01`).
- `src/core/proceduralStars.ts`:
  - Deterministic seeded generator (~8,500 stars) combining a galactic-plane Milky Way density distribution, realistic visual magnitude distribution, blackbody B–V star colours, and ~50 curated real bright anchor stars (Orion, Sirius, Vega, Arcturus, Polaris, Crux, etc.).
- `src/core/landmarks.ts`:
  - Compact TypeScript IAU landmark catalogues for Moon, Mars, and Mercury harvested from the existing static `landmarks.json` files.

## Mobile Performance Budget
- Ephemeris evaluation: < 0.05 ms per call, zero allocations in hot paths.
- Starfield generation: < 15 ms one-time startup on mobile JS engines, outputting tightly packed `Float32Array`s matching `StarField`.

## Acceptance Criteria
- [ ] `src/core/ephemeris.ts`, `src/core/proceduralStars.ts`, and `src/core/landmarks.ts` import zero three.js modules (`test/core-boundary.test.ts` passes).
- [ ] Analytical ephemeris matches J2000 reference phase angles and distances within tight physical bounds for `full-2026-01` and `first-quarter-2026-01`, and works for arbitrary dates (e.g. 2000–2100).
- [ ] Procedural starfield is 100% deterministic, produces valid unit directions, positive fluxes, and linear RGB colours, and preserves iconic bright stars.
- [ ] Unit tests cover ephemeris, procedural stars, and landmarks; `npm run check` passes.
- [ ] Code review completed with all top-level blocking findings resolved.
