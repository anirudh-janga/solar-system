# Design rules

For everyone who changes this repository, people and agents. `CLAUDE.md` has the product direction, stack, commands and pull request rules. Both apply.

The aim: each part of the code can be understood, tested and rewritten through its public API, without knowing how it works inside, and wrong data stops at the edge.

## Libraries and layers

| Layer                        | Holds                                            | May import                |
| ---------------------------- | ------------------------------------------------ | ------------------------- |
| `src/core/`                  | Maths, astronomy, photometry, data tables        | Only `src/core/`          |
| `src/core/api/`              | The public API of `src/core/`, one file per area | `src/core/`               |
| `src/gpu/`, `src/scenes/`    | Renderer, shaders, meshes                        | `src/core/api/`, three.js |
| `src/worlds/`, `src/main.ts` | Assembly, URL, input, frame loop                 | All of the above          |
| `tools/`, `test/`            | Captures, measurements, checks                   | `src/core/api/`, app code |

- Lint enforces the `src/core/` rows. Never disable the rule or copy an internal function to get around it.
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

## Testing frame allocation before a merge

The frame loop must not allocate. `npm run alloc` checks this, and is much faster on a developer's machine than in CI. Run it before asking for a merge when the change touches `src/main.ts`, `src/worlds/`, `src/ui/`, `src/scenes/`, `src/core/`, `src/gpu/`, `tools/perf/`, `package.json` or `package-lock.json`. Changes to tests or documents alone do not need it.

```bash
npm run alloc                    # Moon
npm run alloc -- world=mars
npm run alloc -- world=mercury
```

- Run all three, one at a time, on the final commit. Run them again if the code changes afterwards.
- Each must end with `ok: no allocation sampled in src/ on the frame path`. They print nothing until they finish. Allocation in three.js is reported but does not fail.
- Use the Node version in `.nvmrc`. On Node 26, installing the browser stops at 100% and never finishes.
- If the browser is missing, run `npx playwright install --only-shell chromium` once.
- Put the result for each world in the Testing section of the pull request.
- Agents: if a sandbox stops the command, for example with `listen EPERM`, ask the person to run it and wait for the output. Never report it as passed without seeing that output.

## Before opening a pull request

- Can a caller misuse the new API without a type error or an exception?
- Does any export exist only for a test, or show how something is stored?
- Would replacing the implementation change any file outside the module?
- Does every new boundary have a test for bad input?
- If the frame code changed, did `npm run alloc` pass locally for all three worlds?
