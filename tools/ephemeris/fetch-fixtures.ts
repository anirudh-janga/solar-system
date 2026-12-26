// node tools/ephemeris/fetch-fixtures.ts
// Rebuilds test/fixtures/horizons-planets.json and test/fixtures/iers-time.json from JPL Horizons
// and the IERS. Run by hand when the case list changes; tests read the committed files only.
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const EOP_C04 = 'https://hpiers.obspm.fr/iers/eop/eopc04/eopc04.1962-now';
const FIXTURES = join(import.meta.dirname, '..', '..', 'test', 'fixtures');
const CONCURRENCY = 2;

/**
 * TDB instants. The envelopes in planetPositions.test.ts were set from the `survey` and the `review`
 * dates and frozen before the `holdout` dates were first fetched.
 */
const VECTOR_DATES = {
  review: [
    '1968-12-24', '1989-08-25', '2000-01-01', '2013-07-19', '2026-12-24', '2030-06-01',
    '1805-03-10', '1850-07-01', '1900-01-15', '1935-10-05', '1977-09-05', '1995-02-14',
    '2008-04-20', '2018-11-11', '2037-03-03', '2049-11-30',
    '1812-06-24', '1838-09-12', '1865-02-03', '1888-11-20', '1915-07-07', '1947-04-16',
    '1961-10-30', '1983-01-05', '2004-06-08', '2022-08-27', '2033-05-14', '2044-10-09',
  ],
  holdout: [
    '1803-08-19', '1826-04-02', '1857-12-15', '1879-05-27', '1908-10-11', '1928-02-22',
    '1954-07-30', '1972-11-08', '1998-09-17', '2020-12-21', '2039-06-06', '2047-01-25',
  ],
}; // prettier-ignore

/** Every 1000 days across the whole span. Written in whole km to keep the file small. */
const SURVEY = { firstTdb: '1800-02-01', stepDays: 1000, count: 91 };

const VECTOR_TARGETS = {
  mercury: '199',
  venus: '299',
  earthMoonBarycentre: '3',
  earth: '399',
  mars: '4',
  jupiter: '5',
  saturn: '6',
  uranus: '7',
  neptune: '8',
  plutoBarycentre: '9',
} as const;

const SUB_SOLAR_TARGETS = { saturn: '699', uranus: '799' } as const;
const SUB_SOLAR_DATES = ['1968-12-24', '1986-01-24', '1989-08-25', '2000-01-01', '2009-08-11'];
const SUB_SOLAR_DATES_LATE = ['2013-07-19', '2017-05-24', '2026-12-24', '2030-06-01', '2045-01-01'];
const TIME_DATES = [
  '1800-01-02', '1850-01-01', '1900-01-01', '1950-01-01', '1965-06-15', '1968-12-24', '1971-12-31',
  '1972-01-02', '1989-08-25', '2000-01-01', '2016-12-31', '2017-01-01', '2026-08-12', '2026-12-24',
]; // prettier-ignore
/** The dates of the plan's six event views, plus 1968 for the drift-rate era. */
const DUT1_DATES = [
  '1968-12-24', '1989-08-25', '2013-07-19', '2015-07-14', '2026-03-03', '2026-08-12',
]; // prettier-ignore

async function get(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url);
    if (response.ok) return response.text();
    if (attempt === 3) throw new Error(`${response.status} for ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

async function horizons(params: Record<string, string>): Promise<string[]> {
  const query = Object.entries({ format: 'text', OBJ_DATA: 'NO', CSV_FORMAT: 'YES', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const text = await get(`${API}?${query}`);
  const rows = /\$\$SOE\n([\s\S]*?)\n\$\$EOE/.exec(text)?.[1];
  if (rows === undefined) throw new Error(`no ephemeris in: ${text.slice(0, 2000)}`);
  return rows.split('\n');
}

const cells = (row: string): string[] => row.split(',').map((c) => c.trim());
const julianDate = (date: string): string =>
  (Date.parse(date) / 86_400_000 + 2_440_587.5).toFixed(1);

async function inBatches<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    out.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(run))));
  }
  return out;
}

async function vectors(command: string, center: string, dates: readonly string[]) {
  const rows = await horizons({
    COMMAND: `'${command}'`,
    CENTER: `'${center}'`,
    EPHEM_TYPE: 'VECTORS',
    TLIST: dates.map((d) => `'${julianDate(d)}'`).join(' '),
    TIME_TYPE: 'TDB',
    REF_PLANE: 'ECLIPTIC',
    REF_SYSTEM: 'ICRF',
    VEC_TABLE: '1',
    VEC_CORR: "'NONE'",
    OUT_UNITS: "'KM-S'",
  });
  if (rows.length !== dates.length)
    throw new Error(`asked for ${dates.length}, got ${rows.length}`);
  return rows.map((row, i) => {
    const [jd, , ...position] = cells(row);
    if (Number(jd) !== Number(julianDate(dates[i] ?? ''))) {
      throw new Error(`row ${i} is for JD ${jd}, not ${dates[i]}`);
    }
    return position.slice(0, 3).map(Number);
  });
}

async function observer(command: string, center: string, date: string, quantities: string) {
  const [row] = await horizons({
    COMMAND: `'${command}'`,
    CENTER: `'${center}'`,
    EPHEM_TYPE: 'OBSERVER',
    TLIST: `'${julianDate(date)}'`,
    QUANTITIES: `'${quantities}'`,
    ANG_FORMAT: 'DEG',
    EXTRA_PREC: 'YES',
  });
  return cells(row ?? '').slice(3).filter((c) => c !== '').map(Number); // prettier-ignore
}

const retrieved = new Date().toISOString().slice(0, 10);
// Horizons answers a TLIST in time order, whatever order it was asked in.
const dates = [...VECTOR_DATES.review, ...VECTOR_DATES.holdout].sort();
const holdouts = new Set(VECTOR_DATES.holdout);

const planetVectors = Object.fromEntries(
  await inBatches(Object.entries(VECTOR_TARGETS), async ([id, command]) => [
    id,
    await vectors(command, '500@10', dates),
  ]),
);
const surveyDates = Array.from({ length: SURVEY.count }, (_, i) =>
  new Date(Date.parse(SURVEY.firstTdb) + i * SURVEY.stepDays * 86_400_000)
    .toISOString()
    .slice(0, 10),
);
const SURVEY_CHUNK = 31;
const surveyJobs = Object.entries(VECTOR_TARGETS).flatMap(([id, command]) =>
  [0, 1, 2].map((k) => ({ id, command, k })),
);
const surveyParts = await inBatches(surveyJobs, async ({ id, command, k }) => {
  const part = surveyDates.slice(k * SURVEY_CHUNK, (k + 1) * SURVEY_CHUNK);
  return { id, km: (await vectors(command, '500@10', part)).flat().map(Math.round) };
});
const surveyKm = Object.fromEntries(
  Object.keys(VECTOR_TARGETS).map((id) => [
    id,
    surveyParts.filter((p) => p.id === id).flatMap((p) => p.km),
  ]),
);
const [moonVectors, plutoVectors, charonVectors] = await Promise.all([
  vectors('301', '500@399', dates),
  vectors('999', '500@9', dates),
  vectors('901', '500@9', dates),
]);

// Quantity 15 is the sub-solar point (planetodetic), 19 the heliocentric range, 20 the observer's.
const subSolarCases = Object.entries(SUB_SOLAR_TARGETS).flatMap(([id, command]) =>
  [...SUB_SOLAR_DATES, ...SUB_SOLAR_DATES_LATE].map((date) => ({ id, command, date })),
);
const subSolar = await inBatches(subSolarCases, async ({ id, command, date }) => {
  const [longitudeDeg, planetodeticLatDeg, sunRangeAu, , earthRangeAu] = await observer(
    command,
    '500@399',
    date,
    '15,19,20',
  );
  return { id, utc: date, longitudeDeg, planetodeticLatDeg, sunRangeAu, earthRangeAu };
});

writeFileSync(
  join(FIXTURES, 'horizons-planets.json'),
  `${JSON.stringify(
    {
      source: `JPL Horizons API (${API})`,
      retrieved,
      vectorRequest:
        "EPHEM_TYPE=VECTORS CENTER='500@10' TIME_TYPE=TDB REF_PLANE=ECLIPTIC REF_SYSTEM=ICRF VEC_TABLE=1 VEC_CORR='NONE' OUT_UNITS='KM-S'; geometric, km, J2000 ecliptic. Dates are 0h TDB.",
      targets: VECTOR_TARGETS,
      dates: dates.map((tdb) => ({ tdb, holdout: holdouts.has(tdb) })),
      heliocentricEclipticKm: planetVectors,
      survey: { ...SURVEY, heliocentricEclipticKm: surveyKm },
      moonFromEarthEclipticKm: moonVectors,
      plutoFromBarycentreEclipticKm: plutoVectors,
      charonFromBarycentreEclipticKm: charonVectors,
      subSolarRequest:
        "EPHEM_TYPE=OBSERVER CENTER='500@399' QUANTITIES='15,19,20' ANG_FORMAT=DEG; 0h UT, apparent (light time Sun to body to Earth), latitude planetodetic.",
      subSolar,
    },
    null,
    2,
  )}\n`,
);

// Quantity 30 is TDB − UT, where UT is UT1 before 1962 and UTC after.
const tdbMinusUt = await inBatches(TIME_DATES, async (utc) => ({
  utc,
  seconds: (await observer('10', '500@399', utc, '30'))[0],
}));
const eop = (await get(EOP_C04)).split('\n').filter((l) => /^\d{4} /.test(l));
const dut1 = DUT1_DATES.map((date) => {
  const mjd = Date.parse(date) / 86_400_000 + 40_587;
  const at = (day: number): number => {
    const line = eop.find((l) => Number(l.slice(16, 26)) === day);
    if (line === undefined) throw new Error(`no EOP row for MJD ${day}`);
    return Number(line.slice(50, 62));
  };
  return { utc: date, seconds: at(mjd), nextDaySeconds: at(mjd + 1) };
});
writeFileSync(
  join(FIXTURES, 'iers-time.json'),
  `${JSON.stringify(
    {
      retrieved,
      tdbMinusUtSource: `JPL Horizons API (${API}), COMMAND='10' CENTER='500@399' QUANTITIES='30'; UT is UT1 before 1962 and UTC from then on`,
      tdbMinusUt,
      dut1Source: `IERS EOP 20 C04 (${EOP_C04}), UT1−UTC at 0h UTC`,
      dut1,
    },
    null,
    2,
  )}\n`,
);
