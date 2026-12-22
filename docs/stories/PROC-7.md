# PROC-7 · Remove Static Assets, Update CI & Final Verification

**Status:** Planned

## Goal
Complete the transition to a 100% procedural solar system: delete all static world assets (`public/data/`), remove obsolete data pipelines and `3d-tiles-renderer`, update CI/Pages/capture/perf tooling and documentation, and run full end-to-end verification.

## Scope
- Delete `public/data/` (keeping `public/fonts/` for bundled UI label typography).
- Remove `3d-tiles-renderer` from `package.json` and `package-lock.json`.
- Remove obsolete static-asset code and pipelines (`pipeline/`, `tools/terrain/`, `tools/local/`, `tools/data/`, `src/scenes/marsSite.ts`, `src/scenes/mercurySite.ts`, `src/scenes/tileFetch.ts`, `src/scenes/decode.ts`, unused `src/core/` static-loader modules).
- Simplify `src/main.ts` ground-altitude & orbit controls to use analytical procedural radius/elevation rather than streamed `TilesRenderer` raycasts.
- Update `index.html`, `README.md`, `CLAUDE.md`, `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `tools/capture/`, and `tools/perf/alloc.ts`.
- Run full verification: `npm run check`, `npm run alloc` (Moon, Mars, Mercury), and headless WebGPU visual captures of all worlds.

## Mobile Performance Budget
- Total brotli-compressed JS bundle well below the 400 KB budget.
- Zero network requests for world data on page load.
- Zero per-frame JS allocations across all worlds.

## Acceptance Criteria
- [ ] `public/data/` is completely removed; zero references to `solar-system-mars-data`, `solar-system-mercury-data`, or `3d-tiles-renderer` remain in active code or workflows.
- [ ] `npm run check` (typecheck, lint, format:check, test, build, size) passes with zero errors.
- [ ] `npm run alloc` passes with zero per-frame allocations on Moon, Mars, and Mercury.
- [ ] Headless WebGPU renders of Moon, Earth, Mars, Phobos, Deimos, Mercury, and Stars are generated and visually verified.
- [ ] Code review completed with all top-level blocking findings resolved.
