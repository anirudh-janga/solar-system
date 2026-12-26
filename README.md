# Solar System

> **Work in progress:** This project is actively under construction and incomplete. Worlds, visuals, controls, and architecture are still changing frequently.

Interactive, 100% GPU-procedural solar system worlds rendered in the browser with WebGPU, Three.js TSL, and TypeScript.

Live site: <https://anirudh-janga.github.io/solar-system/>

## Goals

- **Zero static world assets.** Every body, atmosphere, starfield, and ephemeris is generated procedurally in TypeScript and WebGPU shaders — no static planetary textures, tile servers, or binary ephemeris tables.
- **Grounded in planetary science.** Worlds (currently the Moon and Earth, Mars with Phobos and Deimos, and Mercury) use real physical radii, analytical ephemerides and rotations, Hapke photometry, calibrated palettes, and real IAU landmark coordinates — balancing realism with visual craft.
- **Mobile-first WebGPU performance.** Engineered for smooth 60–120 fps on Apple Silicon iPhones and iPads (Safari WebGPU), with minimal draw calls, zero per-frame JavaScript allocations, and a small bundle that starts near-instantly.
- **Testable, modular core.** Pure-TypeScript astronomy, geodesy, orbits, and photometry live in `src/core/` without Three.js dependencies, verified by unit tests, headless WebGPU captures, and frame-allocation checks.

## Running locally

Requires Node.js >= 22.18 and a WebGPU-capable browser.

```bash
npm install
npm run dev
```

Run all checks (typecheck, lint, format, unit tests, build, bundle size):

```bash
npm run check
```

## More details

- [Procedural architecture & plan](docs/procedural-plan.md)
- [Engineering conventions & commands](CLAUDE.md)
- [Module & API design rules](AGENTS.md)
