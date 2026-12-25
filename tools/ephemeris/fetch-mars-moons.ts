// node tools/ephemeris/fetch-mars-moons.ts
// Rebuilds test/fixtures/horizons-mars-moons.json: Phobos and Deimos from Mars's centre, from JPL
// Horizons, across 1800 to 2050. Run by hand; tests read the committed file only.
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { horizons } from './horizons.ts';

const OUT = join(import.meta.dirname, '../../test/fixtures/horizons-mars-moons.json');
const JD_J2000 = 2_451_545;
/** Julian dates, TDB. The orbits were fitted to 2026-2030, so all but one lie outside it. */
const DATES = [
  2378500.375, 2396758.8125, 2415020.25, 2433282.625, 2444239.90625, 2451545.125, 2457204.78125,
  2461400.28125, 2463500.5625, 2465000.59375, 2469000.46875,
];
const TARGETS = { phobos: '401', deimos: '402' } as const;

const cases = [];
for (const [id, command] of Object.entries(TARGETS)) {
  const rows = await horizons({
    COMMAND: `'${command}'`,
    EPHEM_TYPE: 'VECTORS',
    CENTER: "'500@499'",
    REF_PLANE: 'FRAME',
    OUT_UNITS: 'KM-S',
    VEC_TABLE: "'1'",
    TIME_TYPE: 'TDB',
    VEC_CORR: "'NONE'",
    TLIST: DATES.map((d) => `'${d}'`).join(' '),
  });
  for (const row of rows) {
    const [jd, , x, y, z] = row.split(',').map((cell) => cell.trim());
    cases.push({
      id,
      tdbSeconds: (Number(jd) - JD_J2000) * 86_400,
      positionKm: [x, y, z].map((v) => Math.round(Number(v) * 100) / 100),
    });
  }
}
if (cases.length !== DATES.length * 2) throw new Error(`Horizons returned ${cases.length} rows`);
const source = `JPL Horizons, read ${new Date().toISOString().slice(0, 10)}`;
const note = 'Geometric, from the centre of Mars (500@499), ICRF equatorial axes, km, TDB.';
writeFileSync(OUT, `${JSON.stringify({ source, note, cases }, null, 2)}\n`);
