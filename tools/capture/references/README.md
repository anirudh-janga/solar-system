# References of the real bodies

These pictures answer one question: did a change make a world look less like the real one? `baselines/` cannot answer it, because those are only our own earlier pictures.

These files are the single source of truth for real-world references. WebGPU scenes and shaders must never load or import them; the home landing page's reference-image dialog serves them via the Vite `reference-gallery` plugin.

## What is here

- `<world>.json`: sources, credits, caveats and limits.
- `<world>/<viewpoint>.png`: a **measured** reference. It has the same camera, instant and exposure as the viewpoint of that name, so it can be compared pixel by pixel.
- Other files in `<world>/`: **photographs** and NASA renders for comparing by eye.
- `data` in `<world>.json`: **measured numbers**, for objects without a useful picture. Each entry has `what`, `value` with its unit, `source`, and `test`: the file that checks our object against it.

## Running it

Agents run this on their own machine after any change to how a world looks. CI does not run it.

```bash
npm run build
npm run capture -- moon-full moon-quarter moon-even-far moon-albategnius moon-albategnius-60km moon-limb moon-south-pole moon-highlands-25km
npm run capture:compare -- moon
```

Then open every sheet in `captures/review/moon/`: real left, ours right. The numbers do not see everything. List the differences you find in the pull request, largest first.

## The numbers

Each is a distance from the real body. 0 is perfect. The command prints what each one means.

A view fails when a distance grows past its limit. The limits are where we are today, not where we want to be, so passing does not mean that a world looks right.

```bash
npm run capture:compare -- moon --accept                          # record improvements
npm run capture:compare -- moon --accept --reason "why it is worse"
```

`--accept` lowers limits freely. Raising one needs a reason, which is kept in the file. Never replace a reference picture to make a check pass.

## Adding a world

Every object needs this. [AGENTS.md](../../../AGENTS.md) says which evidence to prefer.

Add `<world>.json`. Add its folder if there are pictures; without any, `data` alone is enough and `photographs` and `limits` stay empty. Open each picture before trusting its title, record its source and credit, and say in `caveats` what it must not be used for, such as colour in an enhanced image.
