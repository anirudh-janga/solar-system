# Working in this repo

For everyone who changes this repository, people and agents.

The aim: each part of the code can be understood, tested and rewritten through its public API, without knowing how it works inside, and wrong data stops at the edge.

## Direction

- **Procedural-first, realism balanced with visual craft:** Every solar system world, moon, atmosphere, starfield, and ephemeris is generated procedurally in TypeScript and Three.js TSL on WebGPU — zero static world textures, terrain tile servers, or binary ephemeris tables.
- **Grounded in real science:** Procedural generators use real physical radii, orbital elements, Hapke photometric parameters, calibrated colour palettes, and IAU landmark/basin coordinates harvested from planetary science datasets.
- **Desktop first, iPhone later (owner, 2026-12-26):**
  - The target is a Mac with M5 Max and a Studio Display, full screen at its native 5120 × 2880. Hold the display's refresh rate, at least 60 fps, while dragging, zooming and flying.
  - Maximum detail comes first, but the Mac must stay smooth. Prefer detail computed once, in a generated texture or mesh, over more work per pixel: 5K has 14.7 million pixels, over four times an iPhone's.
  - Judge speed on that Mac with `?debug`, not by hash counts or by SwiftShader. Give p50, p95 and p99 frame times, the window size and the browser.
  - Tuning for iPhone and iPad is a later phase. Until then a phone that is slow does not block a pull request. Do not remove touch input or exceed WebGPU's portable limits, because that phase needs them.
  - Keep draw calls minimal (≤ 2 per major planetary body, 1 instanced draw call for stars).
  - Evaluate procedural noise on 3D unit-sphere coordinates (no polar pinching, no ±180° seams, no texture fetch stalls) with bounded octave counts (4–6) for TBDR fragment efficiency.
  - Cap `devicePixelRatio` at `MAX_PIXEL_RATIO = 2`.
  - Keep initial JS well under the 400 KB brotli budget (`npm run size`).

## Approved decisions

The owner decided these on 2026-12-24. They are policy: change them only with the owner. Not all of the code follows them yet; the project plan (code PSS, in the agenda tools) says which story does what.

1. **Highlight shoulder.** Display-linear values above 0.8 may be compressed. Below 0.8 the display stays exactly linear. `?exposure=physical` is linear throughout, with no shoulder, dither, glare or gain.
2. **Textures generated at startup** are allowed for low-frequency fields and 1D profiles. WebGPU scenes and shaders download no image assets and no external data. Lazy JavaScript chunks may hold compact numeric inputs. The home landing page's reference-image dialog may display the saved reference pictures from `tools/capture/references/` (owner-approved exception, 2026-12-27).
3. **Unresolved planets and stars** may have a brightness gain of their own, apart from the surface exposure.
4. **Time may speed up** as the view zooms out. It returns to real time near a body.

Every departure from physics has an entry in `src/core/enhancements.ts` with its factor, unit and reason, and is off under `?exposure=physical`. These four decisions approve nothing else.

## Stack and conventions

- three.js `WebGPURenderer`, shaders in TSL, TypeScript (`strict`), Vite, Vitest.
- WebGPU only. The app refuses to run on the WebGL 2 fallback or a software adapter. `?software` allows a software adapter, for headless captures only.
- Units are kilometres. Every renderer option goes through `createRenderer` in `src/gpu/renderer.ts`.
- Draw the scene through the `RenderPipeline` scene pass in `src/main.ts`, never `renderer.render()`. In three r184 the default path draws into an intermediate target with 24-bit depth even under reversed-Z.
- In TSL, `select` and `If` compile to branches, and derivatives inside a branch (`dFdx`, `dFdy`, and implicit ones in `texture()`) are undefined in WGSL: SwiftShader silently returns zero. Evaluate every derivative and texture sample into a `.toVar()` before any `select`, and prefer branch-free `mix`/`step`/`smoothstep`.
- Brightness goes through `core/api/photometry.ts`: display = exposure · I/F / r_AU², with no tone mapping except the shoulder in decision 1. Stars use the same exposure, times the gain in decision 3. Never add ambient light.
- Never take `normalize(positionWorld)` for a surface direction: a body may not be at the scene's origin. Subtract its centre first. Lint rejects it in `src/scenes/`. Three older files are exempt until they move to the body frame; do not add to them.
- The frame loop allocates nothing. `npm run alloc` fails on any sampled allocation from `src/` on the frame path. Fractional numbers stored in captured variables allocate in V8: keep per-frame numeric state in typed arrays.
- **Read the installed source.** For three.js, `node_modules/three` (including `examples/jsm`) at the pinned version is authoritative.
- **Pins move together.** three.js is pinned exactly. Upgrade it only in a PR of its own, together with Playwright's Chromium.
- **Small, contained PRs with code review.** Every story lands in its own focused PR; review every PR and resolve all top-level blocking findings before merging.
- **Captures do not depend on the machine.** Fonts are bundled with the site (`public/fonts/`).
- **Say what was not verified.** List what was checked by machine and what still needs eyes on the target Mac.

## Commands

- `npm run check` runs typecheck, lint, format check, tests, build, and the bundle-size budget.
- `npm run dev` for a dev server; `npm run preview` serves the production build.
- `npm run build && npm run capture` renders canonical viewpoints headlessly (WebGPU on SwiftShader) into `captures/`.
- `npm run capture:compare -- moon` compares captures with pictures of the real Moon (see Comparing with the real body below). CI does not run it.
- `npm run shader:cost` prints what every shader costs and fails over a limit or a budget. It needs no GPU, takes seconds, and is part of `npm run check`.
- `npm run shader:validate` gives those shaders to Chromium's WGSL compiler. Run `shader:cost` first. CI runs neither: run both yourself before opening a pull request (see Shader cost below).
- `npm run alloc` measures allocation in the interactive frame loop over 600 frames (`npm run alloc -- world=mars`, `npm run alloc -- world=mercury`). CI does not run it: run it yourself before opening a pull request (see Testing frame allocation below).

## Libraries and layers

| Layer                        | Holds                                            | May import                |
| ---------------------------- | ------------------------------------------------ | ------------------------- |
| `src/core/`                  | Maths, astronomy, photometry, data tables        | Only `src/core/`          |
| `src/core/api/`              | The public API of `src/core/`, one file per area | `src/core/`               |
| `src/gpu/`, `src/scenes/`    | Renderer, shaders, meshes                        | `src/core/api/`, three.js |
| `src/worlds/`, `src/main.ts` | Assembly, URL, input, frame loop                 | All of the above          |
| `tools/`, `test/`            | Captures, measurements, checks                   | `src/core/api/`, app code |

- Lint and `test/core-boundary.test.ts` enforce the `src/core/` rows. Never disable the rule or copy an internal function to get around it.
- `src/core/landmarks/<id>.ts` may be imported directly: each world owns one, and there is no shared list.
- Unit tests beside a module in `src/core/` may import its internals. All other tests use the API.
- Logic that needs no GPU belongs in `src/core/`, even if one scene is its only user.
- Prefer a folder with a clear API to a separate npm package. Make a package only for a second consumer.

## Public APIs

- Export the least that callers need. Everything exported from `src/core/api/` is a promise; the rest can change freely.
- To expose something new, add it to the API file of its area. Start a new `src/core/api/<area>.ts` when no area fits or when it brings data that other worlds should not download. Name exports one by one: no `export *`, and no file that re-exports every area.
- Offer what the caller wants to do, not the steps: `computeMoonEpoch(utcMs)`, not the orbital elements and a solver.
- Put units and frames in names: `heightKm`, `latDeg`, `sunDirectionJ2000`. Kilometres, seconds and radians inside; `Deg` where people type or read angles.
- Do not leak how something is stored: table layouts, array offsets, cache keys, scratch buffers, library types. If callers must index an array, give them a function that returns the index.
- Document each export with what it returns, its units and when it throws.

## Hiding data

- Module state and tables are not exported. Expose functions that answer questions about them.
- Exported constants and results are `readonly` in their types. Wrap shared tables in `deepFreeze` (`src/core/immutable.ts`) too, because `readonly` is gone at run time.
- Never return an internal array, map or buffer that the caller could change. Return a value, a frozen object or a copy.
- Exception, for speed: per-frame functions write into a buffer the caller owns, `write…(…, out, offset)`. They never keep a reference to it. Typed arrays cannot be frozen, so do not hand out an internal one.

## Making invalid states impossible

- Choose types that cannot hold a wrong value: unions with a `kind` field instead of optional fields that depend on each other, literal types for ids, `null` for unknown. Never use `0`, `-1` or `NaN` to mean "missing".
- Build objects through one function that checks its input, so that whoever holds one can trust it.
- Avoid `as`, `!` and `any` outside tests. Where one is needed, say why it is safe.

## Validating boundaries

Check data once, where it enters, then trust it. Boundaries are:

- **The outside world:** URL parameters, fetched files, device capabilities, JSON. Treat as `unknown` until parsed into a typed value.
- **Public functions in `src/core/api/`** that run during setup: check ranges and finiteness with `src/core/validate.ts`.
- **Data tables:** check ranges and duplicates when the table is built, as `expandLandmarks` does.

Rules:

- Throw at once, naming the argument, the allowed range and the value received. Do not clamp or replace a bad value silently, unless the API documents it.
- Reject `NaN` and infinities explicitly: `x < 0` is false for `NaN`.
- Do not repeat checks in internal functions. Scattered checks mean that a boundary is missing.
- Per-frame functions must not allocate, so validate their inputs at setup. A check there must be a plain comparison that builds a message only on failure.
- Test each boundary with a value on the limit, one past it, and `NaN`.

## Testing frame allocation

The frame loop must not allocate. CI does not check this, because it takes over an hour there. Run `npm run alloc` locally only when a pull request carries risk of per-frame allocation regressions:

- **All three worlds (one at a time):** changes to the `frame()` loop or per-frame controls in `src/main.ts`, shared per-frame code in `src/core/` or `src/gpu/`, shared scene helpers (`src/scenes/orbitFlight.ts`, `src/scenes/stars.ts`, `src/scenes/labels.ts`), `tools/perf/alloc.ts`, or `three` dependencies in `package.json` / `package-lock.json`.
- **Affected world(s) only:** changes confined to a single world (e.g. `src/worlds/mars.ts` or `src/scenes/proceduralMars.ts`).
- **Skip:** changes that never run on the 3D frame path, such as tests, documents, reference images, landing-page UI (`src/ui/home.ts`), or startup-only routing.

```bash
npm run alloc                    # Moon
npm run alloc -- world=mars
npm run alloc -- world=mercury
```

- Run the applicable world(s) one at a time, and run them again if frame-path code changes after the pull request is open.
- Each must end with `ok: no allocation sampled in src/ on the frame path`. They print nothing until they finish. Allocation in three.js is reported but does not fail.
- Put the result for each world run (or why `alloc` was skipped) in the Testing section of the pull request.
- Use the Node version in `.nvmrc`. On Node 26, installing the browser stops at 100% and never finishes.
- If the browser is missing, run `npx playwright install --only-shell chromium` once.
- Agents: if a sandbox stops the command, for example with `listen EPERM`, ask the person to run it and wait for the output. Never report it as passed without seeing that output.

## Shader cost

CI does not check pull requests for this. Run it on your own machine before opening every pull request, and again if the code changes after that:

```bash
git fetch origin main
npm run shader:cost -- --base origin/main    # Seconds, no GPU
npm run shader:validate                      # Needs Playwright's Chromium
```

- The first fails over a limit, over a budget, or if a budget rose since `main` without a recorded reason. `npm run check` runs it too, but without the comparison with `main`.
- The second must end with `ok:` and the number of valid shaders.
- Put both results in the Testing section of the pull request.
- Agents: if a sandbox stops the browser, ask the person to run it, as for the allocation check. Never report a result you have not seen.

`npm run shader:cost` enforces these limits since 2026-12-26. [tools/perf/README.md](tools/perf/README.md) explains the numbers and how to change a budget.

| Measured per shader                           | Warns above | Fails above            |
| --------------------------------------------- | ----------- | ---------------------- |
| Private variables an entry point can reach    | 4,096 B     | 8,192 B                |
| Variables of one function                     |             | 8,192 B                |
| Hash calls per pixel, one surface             |             | 350, or its exception  |
| Hash calls per pixel, everything stacked      |             | 500, or its exception  |
| Each number in `tools/perf/budgets/<id>.json` |             | The number in the file |

- 8,192 B is what WGSL promises on every browser. The other limits are ours.
- The hash limits are triggers for an investigation, not promises about speed. Only a device shows how fast a shader is.
- A budget may rise only with a reason, which the tool records in the file. Repeat the reason in the pull request.

## Comparing with the real body

Every object we draw is compared with real-world evidence: planets, moons, dwarf planets, asteroids, comets, rings, the Sun and the star field. Do this when you add an object and after every change to how one looks. It runs on your own machine. CI does not run it.

Use the best evidence that exists for the object, and go down this list only when the step above has nothing:

1. **Measured maps** (colour, brightness, height) drawn with our own camera, Sun and exposure, so that pictures can be compared pixel by pixel.
2. **Calibrated spacecraft or telescope pictures**, compared at the same phase, angle and scale.
3. **Processed pictures**, such as enhanced or false colour, radar or infrared. Use them for shapes only, never for colour.
4. **Measured numbers** when no picture shows the surface: size and shape, albedo, colour indices or spectrum, light curve, rotation, pole, density. Test our object against them.
5. **A similar, better-known object**, when nothing was measured. Name it and say that the look is a guess.

- Search for the evidence before drawing: NASA and ESA archives, USGS maps and the IAU Gazetteer, JPL, and published papers. Open each picture before trusting its title.
- Record it in `tools/capture/references/<id>.json` with source, credit and caveats. An object without that file is unfinished.
- Real data always wins over what looks nicer. List a deliberate departure in `src/core/enhancements.ts`.
- Say what is measured, what is inferred and what is invented, also for each side of a half-mapped body. Never present an invented detail as real.
- When better data appears, replace the weaker evidence and compare again.

```bash
npm run build
npm run capture -- <viewpoint ids>
npm run capture:compare -- <id>
```

- It fails when a view moves further from the real body than its recorded limit. Passing means "no worse than before", not "correct".
- Open every sheet it writes to `captures/review/<id>/` and compare by eye too. Fix what got worse, and list the remaining differences in the pull request, however small.
- Raising a limit needs a reason. Never replace a reference with a worse one to make the check pass.
- WebGPU scenes and shaders must never load reference pictures. The home landing page's reference dialog exposes them from `tools/capture/references/` as a single source of truth.
- Agents: if a sandbox stops the browser, ask the person to run the captures, as for the allocation check.

The currently implemented bodies (Moon, Earth, Mars, Phobos, Deimos and Mercury) have references (2026-12-27). Whoever adds a new body adds its references first. [tools/capture/references/README.md](tools/capture/references/README.md) explains the files and the numbers.

## Before opening a pull request

- Can a caller misuse the new API without a type error or an exception?
- Does any export exist only for a test, or show how something is stored?
- Would replacing the implementation change any file outside the module?
- Does every new boundary have a test for bad input?
- Did `npm run shader:cost -- --base origin/main` and `npm run shader:validate` pass locally, and does the pull request explain every budget that rose?
- If an object is new or looks different, does it have references, did `npm run capture:compare` pass, and did you look at the sheets?
- If frame-path code changed, did `npm run alloc` pass locally for the affected world(s)?
