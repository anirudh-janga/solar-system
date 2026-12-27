# Solar System

> **Work in progress:** This project is actively under construction and incomplete. Worlds, visuals, controls, and architecture are still changing frequently.

Interactive, 100% GPU-procedural solar system worlds rendered in the browser with WebGPU, Three.js TSL, and TypeScript.

Live site: <https://anirudh-janga.github.io/solar-system/>

## Goals

- **Zero static world assets.** Every body, atmosphere, starfield, and ephemeris is generated procedurally in TypeScript and WebGPU shaders — no static planetary textures, tile servers, or binary ephemeris tables.
- **Grounded in planetary science.** Worlds (currently the Moon and Earth, Mars with Phobos and Deimos, and Mercury) use real physical radii, analytical ephemerides and rotations, Hapke photometry, calibrated palettes, and real IAU landmark coordinates — balancing realism with visual craft.
- **Desktop-first WebGPU performance.** Aimed first at an Apple M5 Max with a Studio Display at 5K, at 60 fps or more, with few draw calls, no per-frame JavaScript allocations, and a small bundle. Tuning for iPhone and iPad comes later.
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

See [AGENTS.md](AGENTS.md) for architecture, conventions, commands, and API design rules.
