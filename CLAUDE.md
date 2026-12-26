# Working in this repo

Design rules for modules, APIs, data hiding and validation are in `AGENTS.md`, and apply to every change:

@AGENTS.md

The procedural architecture and delivery plan is `docs/procedural-plan.md`, with stories `docs/stories/PROC-1.md` through `PROC-7.md`. Historical static-asset stories (`SS-1`..`SS-27`) remain in `docs/stories/` for reference.

## Direction

- **Procedural-first, realism balanced with visual craft:** Every solar system world, moon, atmosphere, starfield, and ephemeris is generated procedurally in TypeScript and Three.js TSL on WebGPU — zero static world textures, terrain tile servers, or binary ephemeris tables.
- **Grounded in real science:** Procedural generators use real physical radii, orbital elements, Hapke photometric parameters, calibrated colour palettes, and IAU landmark/basin coordinates harvested from planetary science datasets.
- **Mobile-first WebGPU performance (latest iPhones & iPads):**
  - Target smooth 60–120 fps on Apple Silicon (A17 Pro / A18 / M2 / M4) Safari WebGPU.
  - Keep draw calls minimal (≤ 2 per major planetary body, 1 instanced draw call for stars).
  - Evaluate procedural noise on 3D unit-sphere coordinates (no polar pinching, no ±180° seams, no texture fetch stalls) with bounded octave counts (4–6) for TBDR fragment efficiency.
  - Cap `devicePixelRatio` at `MAX_PIXEL_RATIO = 2`.
  - Keep initial JS well under the 400 KB brotli budget (`npm run size`).

## Stack

- three.js `WebGPURenderer`, shaders in TSL, TypeScript (strict), Vite, Vitest.
- WebGPU only. The app refuses to run on the WebGL 2 fallback or a software adapter. `?software` allows a software adapter, for headless captures only.
- `src/core/` is pure TypeScript and must not import three.js (enforced by lint and by `test/core-boundary.test.ts`). Pure math, analytical ephemeris, orbits, geodesy, photometry, procedural starfields, and landmarks live there. Code outside it imports only `src/core/api/<area>` and `src/core/landmarks/<id>`, also enforced by lint.
- Units are kilometres. Every renderer option goes through `createRenderer` in `src/gpu/renderer.ts`.
- Draw the scene through the `RenderPipeline` scene pass in `src/main.ts`, never `renderer.render()`. In three r184 the default path draws into an intermediate target with 24-bit depth even under reversed-Z.
- In TSL, `select` and `If` compile to branches, and derivatives inside a branch (`dFdx`, `dFdy`, and implicit ones in `texture()`) are undefined in WGSL: SwiftShader silently returns zero. Evaluate every derivative and texture sample into a `.toVar()` before any `select`, and prefer branch-free `mix`/`step`/`smoothstep`.
- Brightness goes through `core/api/photometry.ts`: display = exposure · I/F / r_AU², no tone mapping. Stars use the same exposure. Never add ambient light.
- The frame loop allocates nothing. `npm run alloc` fails on any sampled allocation from `src/` on the frame path. Fractional numbers stored in captured variables allocate in V8: keep per-frame numeric state in typed arrays.

## Commands

- `npm run check` runs typecheck, lint, format check, tests, build, and the bundle-size budget.
- `npm run dev` for a dev server; `npm run preview` serves the production build.
- `npm run build && npm run capture` renders canonical viewpoints headlessly (WebGPU on SwiftShader) into `captures/`.
- `npm run alloc` measures allocation in the interactive frame loop over 600 frames (`npm run alloc -- world=mars`, `npm run alloc -- world=mercury`). CI does not run it: `npm run alloc:all` checks every world on your machine before a merge (see `AGENTS.md`).

## Rules

- **Read the installed source.** For three.js, `node_modules/three` (including `examples/jsm`) at the pinned version is authoritative.
- **Pins move together.** three.js is pinned exactly. Upgrade it only in a PR of its own, together with Playwright's Chromium.
- **Small, contained PRs with code review.** Every story lands in its own focused PR; review every PR and resolve all top-level blocking findings before merging.
- **Captures do not depend on the machine.** Fonts are bundled with the site (`public/fonts/`).
- **Say what was not verified.** List what was checked by machine and what still needs eyes on real iPhone/iPad hardware.
