# Performance tools

- `npm run shader:cost`: static cost of every shader, checked against budgets. No GPU. Run it before every pull request; CI does not.
- `npm run shader:validate`: the same shaders, compiled by a real browser. Run it before every pull request; CI does not.
- `npm run alloc`: JavaScript allocation in the frame loop. See [AGENTS.md](../../AGENTS.md).

## What `shader:cost` does

It builds each world in `src/worlds/` in Node, lets three.js turn every material into WGSL, and reads that text. A new world is found by its file name. The shader text is kept in `.cache/wgsl/`, so two versions can be compared with `diff`.

It counts work. It does not predict frame time: one hash is not one cycle, and only a device can show how long a shader takes.

| Column                                                 | Meaning                                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `meshes`, `variants`                                   | Meshes drawn with this shader, and how many different texts they have. Variants differ only in constants, but the browser compiles each one.           |
| `private B`                                            | Module-scope variables the entry point can reach: the sum of their sizes, then the size with padding. Limits use the second.                           |
| `function B`                                           | The same for the one function whose own variables take the most.                                                                                       |
| `hash`                                                 | Calls to `hash31` and `hash33` through the whole call graph, plus hashes written directly into another function.                                       |
| `gradNoise`, `craters`                                 | Calls to `gradNoise3D` (8 hashes each) and `craterField3D` (16 each). They are part of `hash` already.                                                 |
| `texture`, `deriv`, `transc`, `roots`, `operators`     | Texture reads, screen derivatives, `sin`/`exp`/`pow` and the like, `sqrt`/`length`/`normalize`, and arithmetic operators. A vector operation counts 1. |
| `draws`                                                | Passes per mesh, blending and MSAA samples.                                                                                                            |
| `covers`                                               | Share of a 390x844 screen inside the bounding sphere's outline, at the world's default view. `unknown` for screen-sized quads.                         |
| `worst stacked pixel`                                  | All fragment hashes of the world on one pixel, as if depth testing hid nothing.                                                                        |

`3..8` means at least 3 and at most 8: branches and early exits. `unbounded` means that a loop has no constant length. That fails the check, because no budget can hold it.

Work done once at startup, such as filling a texture, is not measured.

## Budgets

`budgets/<world>.json` holds what each shader may cost.

```bash
npm run shader:cost -- --accept                       # new shaders, or lower numbers
npm run shader:cost -- --accept --reason "Finer dust" # higher numbers
```

The reason is added to `raises` in the file. Before a pull request, `npm run shader:cost -- --base origin/main` compares the file with `main` and fails if a number rose without a new entry.

`exceptions` lets one shader, or `stacked` for the whole world, pass a hash trigger. Write these by hand, with a reason, and remove them when they are no longer needed.

## Earlier estimates

The project plan gave estimates from 2026-12-24. The frozen shaders in `fixtures/wgsl/` reproduce them, so the two can be compared.

| Shader  | Planned hashes | Emitted hashes | Planned private B | Sum of sizes | With padding |
| ------- | -------------: | -------------: | ----------------: | -----------: | -----------: |
| Moon    |            268 |            588 |             1,468 |        1,572 |        1,792 |
| Mars    |            337 |            304 |               412 |          384 |          432 |
| Earth   |            216 |            216 |               184 |          176 |          192 |
| Mercury |            619 |            520 |               476 |          436 |          480 |

- The planned bytes charge 16 for each `vec3`. WGSL gives it size 12 and alignment 16.
- The planned hashes charge 27 for each crater field. The code looks at 8 cells with 2 hashes each, so 16.
- The planned Moon figures could not be reproduced from any version of the Moon since 2026-12-22.
