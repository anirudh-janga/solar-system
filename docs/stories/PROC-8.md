# PROC-8 · Real large-scale maps, detail by height, smooth frame rate

**Status:** In review

## Goal
Make every world look like itself, show more ground detail the closer the camera comes, and keep frames smooth.

## What was wrong
| World | Before |
| --- | --- |
| Moon | Maria smeared together, Tycho and Copernicus about 1.7 times too large, optical libration missing (the face shown up to 6.5° off) |
| Earth | Continents were random noise |
| Mars | Too orange against measured reflectance; dark regions, volcanoes and Valles Marineris unrecognisable |
| Phobos, Deimos | Generic ellipsoids, 142° and 136° away from their real places along their orbits |
| Mercury | Invented terrain; ray craters over a generic surface |
| All | Nothing finer than about 70 km up close; full shader cost at every distance |

## How it works now
- **Measured maps as spherical harmonics.** `tools/harvest/fields.ts` fits the maps this project used before the pivot (LRO, MOLA, HRSC, MESSENGER, Natural Earth, stereo shape models) to a few kilobytes of coefficients per map, in `src/core/fields/`. This is how gravity and shape models are published. They are code, not textures: each is evaluated once per vertex at load.
- **Named craters and canyons** come from the IAU catalogue at true size. Each triangle knows which craters touch it (`src/core/nearbyCraters.ts`), so pixels never search the catalogue.
- **Detail by height** (`src/core/detail.ts`): craters and rough ground are generated in levels, each drawn only while its cells cover several pixels.
- **Moons’ orbits and rotation** (`src/core/iauRotation.ts`): the IAU 2015 models with their periodic terms, checked against SPICE.
- **Adaptive resolution** (`src/core/adaptiveResolution.ts`): draws fewer pixels while frames run late, and gives them back when that does not help.

Everything below the maps’ resolution is generated and says so in each page’s About text.

## Licence
`src/core/fields/mars.ts` is adapted from Mars Express HRSC data. Credit for HRSC data: ESA/DLR/FU Berlin (CC BY-SA 3.0 IGO). That file is shared under the same licence, not the repository's MIT licence; the Mars page's About text carries the credit.

## Regenerating the fields
The source maps are not in the repository. Decode them from git history (`e4ba70f~1:public/data/`) to one folder and run `node tools/harvest/fields.ts <folder>`; the file headers list the names it expects.
