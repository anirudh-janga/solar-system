// node tools/ephemeris/fetch-body-constants.ts
// Rebuilds test/fixtures/body-constants.json, the values src/core/bodies.ts is checked against:
// NAIF's PCK and GM kernels, JPL's satellite table and JPL's Small-Body Database, as published.
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PCK = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc';
const GM = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc';
const SATELLITES = 'https://ssd.jpl.nasa.gov/sats/phys_par/';
const SBDB = 'https://ssd-api.jpl.nasa.gov/sbdb.api';
const SMALL_BODIES = [
  '1', '2', '4', '10', '101955', '162173', '67P', '136199', '136108', '136472', '90377', '486958',
]; // prettier-ignore

async function get(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.text();
}

/** The assignments in a text kernel's data blocks. */
function parseKernel(text: string): Record<string, number[]> {
  const data = [...text.matchAll(/\\begindata([\s\S]*?)(?=\\begintext|$)/g)]
    .map((m) => m[1])
    .join('\n');
  const out: Record<string, number[]> = {};
  for (const [, name = '', list, single] of data.matchAll(
    /(BODY\w+)\s*=\s*(?:\(([^)]*)\)|(\S+))/g,
  )) {
    const values = (list ?? single ?? '').trim().split(/[\s,]+/).map((v) => Number(v.replace(/D/i, 'e'))); // prettier-ignore
    if (values.every(Number.isFinite)) out[name] = values;
  }
  return out;
}

/** One at a time: the Small-Body Database answers parallel requests with 503. */
async function getSmallBodies(): Promise<string[]> {
  const out: string[] = [];
  for (const s of SMALL_BODIES) out.push(await get(`${SBDB}?sstr=${s}&phys-par=1`));
  return out;
}

const [pckText, gmText, satelliteHtml, smallBodies] = await Promise.all([
  get(PCK),
  get(GM),
  get(SATELLITES),
  getSmallBodies(),
]);
const keep = (all: Record<string, number[]>, pattern: RegExp) =>
  Object.fromEntries(Object.entries(all).filter(([name]) => pattern.test(name)));

const satelliteParents = Object.fromEntries(
  [...satelliteHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
    .map(([, row = '']) =>
      [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, c = '']) =>
        c.replace(/<[^>]*>/g, '').trim(),
      ),
    )
    .filter((c) => /^\d{3}$/.test(c[2] ?? ''))
    .map(([planet, , code]) => [code, planet]),
);

const fixture = {
  retrieved: new Date().toISOString().slice(0, 10),
  pckSource: PCK,
  pck: keep(
    parseKernel(pckText),
    /^BODY(\d|10|[1-9]99|301|40[12]|50[1-4]|60[1-8]|70[1-5]|801|901|200000[124]|1000012)_(RADII|POLE_RA|POLE_DEC|PM|NUT_PREC_\w+|MAX_PHASE_DEGREE)$/,
  ),
  gmSource: GM,
  gm: keep(
    parseKernel(gmText),
    /^BODY(10|[1-9]99|301|40[12]|50[1-4]|60[1-8]|70[1-5]|801|901|20000(01|02|04|10))_GM$/,
  ),
  satelliteParentSource: SATELLITES,
  satelliteParents,
  sbdbSource: `${SBDB}?sstr=<number>&phys-par=1`,
  sbdb: Object.fromEntries(
    smallBodies.map((text, i) => {
      const parsed = JSON.parse(text) as {
        phys_par: { name: string; value: string; units: string | null; ref: string }[];
      };
      const wanted = parsed.phys_par.filter((p) =>
        ['diameter', 'extent', 'GM', 'rot_per', 'pole', 'albedo'].includes(p.name),
      );
      return [
        SMALL_BODIES[i],
        Object.fromEntries(
          wanted.map(({ name, value, units, ref }) => [name, { value, units, ref }]),
        ),
      ];
    }),
  ),
};
writeFileSync(
  join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'body-constants.json'),
  `${JSON.stringify(fixture, null, 2)}\n`,
);
