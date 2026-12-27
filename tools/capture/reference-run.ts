// npm run capture:compare -- <world> [--accept [--reason "why it is further away"]]
// Compares captures/ with references of the real body, in tools/capture/references/<world>.json.
// Fails if a view is further from the real one than its recorded limit. Never run by CI: agents
// run it after a change to how a world looks. See tools/capture/references/README.md.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PNG } from 'pngjs';
import { capturesDir, pngPath, root } from './paths.ts';
import {
  DISTANCES,
  MEANING,
  measureDistances,
  regressions,
  type Distance,
  type Distances,
} from './reference.ts';

const referencesDir = join(root, 'tools', 'capture', 'references');

interface Raise {
  readonly view: string;
  readonly distance: Distance;
  readonly from: number;
  readonly to: number;
  readonly reason: string;
}
interface Manifest {
  readonly measured: {
    readonly limits: Record<string, Distances>;
    readonly raises?: readonly Raise[];
    readonly [other: string]: unknown;
  };
  readonly photographs: readonly { file: string; compareWith: string; caveats: string }[];
  /** Measured numbers, for objects without a useful picture. */
  readonly data?: readonly { what: string; value: string; source: string; test: string }[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Reads and checks a manifest. The tool trusts the result. */
function parseManifest(text: string, path: string): Manifest {
  const json: unknown = JSON.parse(text);
  const measured = isRecord(json) ? json['measured'] : null;
  const limits = isRecord(measured) ? measured['limits'] : null;
  if (!isRecord(json) || !isRecord(limits) || !Array.isArray(json['photographs'])) {
    throw new Error(`${path}: expected measured.limits and photographs`);
  }
  for (const [view, limit] of Object.entries(limits)) {
    for (const name of DISTANCES) {
      const value = isRecord(limit) ? limit[name] : undefined;
      if (typeof value !== 'number' || !(value >= 0 && value < 100)) {
        throw new Error(`${path}: ${view}.${name} must be from 0 to 100, got ${String(value)}`);
      }
    }
  }
  const data = json['data'] ?? [];
  if (!Array.isArray(data)) throw new Error(`${path}: data must be a list`);
  for (const entry of data as unknown[]) {
    for (const key of ['what', 'value', 'source', 'test']) {
      if (!isRecord(entry) || typeof entry[key] !== 'string' || entry[key] === '') {
        throw new Error(`${path}: every entry of data needs "${key}"`);
      }
    }
  }
  return json as unknown as Manifest; // Checked above.
}

/** Reference on the left, capture on the right, both brightened alike so that faults show. */
function sideBySide(reference: PNG, capture: PNG): PNG {
  const gap = 8;
  const sheet = new PNG({ width: reference.width * 2 + gap, height: reference.height });
  sheet.data.fill(255);
  let brightest = 1;
  for (let i = 0; i < reference.data.length; i++) {
    if (i % 4 !== 3) brightest = Math.max(brightest, reference.data[i] ?? 0);
  }
  const gain = 230 / brightest;
  for (const [k, png] of [reference, capture].entries()) {
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const from = (y * png.width + x) * 4;
        const to = (y * sheet.width + x + k * (reference.width + gap)) * 4;
        for (let c = 0; c < 3; c++) {
          sheet.data[to + c] = Math.min(255, (png.data[from + c] ?? 0) * gain);
        }
      }
    }
  }
  return sheet;
}

function main(args: readonly string[]): number {
  const world = args[0];
  if (world === undefined || !/^[a-z0-9-]+$/.test(world)) {
    throw new Error('usage: npm run capture:compare -- <world> [--accept [--reason "why"]]');
  }
  const accept = args.includes('--accept');
  const reasonAt = args.indexOf('--reason');
  const reason = reasonAt === -1 ? '' : (args[reasonAt + 1] ?? '').trim();
  const path = join(referencesDir, `${world}.json`);
  if (!existsSync(path)) throw new Error(`no references for "${world}": ${path} does not exist`);
  const manifest = parseManifest(readFileSync(path, 'utf8'), path);

  const sheets = join(capturesDir, 'review', world);
  mkdirSync(sheets, { recursive: true });
  const limits: Record<string, Distances> = { ...manifest.measured.limits };
  const raises: Raise[] = [...(manifest.measured.raises ?? [])];
  const views = readdirViews(world);
  let failures = 0;
  const fail = (message: string): void => {
    console.log(`FAIL ${message}`);
    failures++;
  };

  for (const name of DISTANCES) console.log(`${name.padEnd(10)} ${MEANING[name]}`);
  console.log('0 is a perfect match. Each number is followed by its limit.\n');
  for (const view of views) {
    const capturePath = pngPath(capturesDir, view);
    if (!existsSync(capturePath)) {
      fail(`${view}: no capture. Run \`npm run capture -- ${views.join(' ')}\` first.`);
      continue;
    }
    const reference = PNG.sync.read(readFileSync(pngPath(join(referencesDir, world), view)));
    const capture = PNG.sync.read(readFileSync(capturePath));
    const now = measureDistances(reference, capture);
    const sheet = join(sheets, `${view}.png`);
    writeFileSync(sheet, PNG.sync.write(sideBySide(reference, capture)));

    const limit = limits[view];
    console.log(
      `${view}: ${DISTANCES.map((n) => `${n} ${now[n].toFixed(3)} (${limit?.[n].toFixed(3) ?? 'none'})`).join(', ')}`,
    );
    console.log(`  real left, ours right: ${relative(root, sheet)}`);
    const worse = limit === undefined ? [] : regressions(now, limit);
    if (accept) {
      if (worse.length > 0 && reason === '') {
        fail(`${view}: ${worse.join(', ')} got worse. Accepting that needs --reason "why".`);
        continue;
      }
      for (const distance of worse) {
        raises.push({
          view,
          distance,
          from: limit?.[distance] ?? 0, // `worse` is empty without a limit.
          to: round(now[distance]),
          reason,
        });
      }
      limits[view] = Object.fromEntries(
        DISTANCES.map((n) => [
          n,
          worse.includes(n) || limit === undefined
            ? round(now[n])
            : Math.min(round(now[n]), limit[n]),
        ]),
      ) as Record<Distance, number>; // Has every distance.
    } else if (limit === undefined) {
      fail(`${view}: no limit recorded. Look at the sheet, then run again with --accept.`);
    } else if (worse.length > 0) {
      fail(`${view}: further from the real ${world} in ${worse.join(', ')}`);
    }
  }

  const data = manifest.data ?? [];
  if (views.length + manifest.photographs.length + data.length === 0) {
    fail(`${world}: no evidence at all. See "Comparing with the real body" in AGENTS.md.`);
  }
  if (data.length > 0) console.log('\nMeasured numbers, checked by their own tests:');
  for (const d of data) {
    console.log(`  ${d.what}: ${d.value} (${d.source})`);
    if (!existsSync(join(root, d.test))) fail(`${d.what}: its test ${d.test} does not exist`);
  }
  if (manifest.photographs.length > 0) {
    console.log('\nAlso compare by eye. The numbers cannot see everything:');
  }
  for (const p of manifest.photographs) {
    const file = relative(root, join(referencesDir, world, p.file));
    console.log(`  ${file} with captures/${p.compareWith}.png. ${p.caveats}`);
  }
  if (accept && failures === 0) {
    const measured = {
      ...manifest.measured,
      limits,
      ...(raises.length > 0 ? { raises } : {}),
    };
    writeFileSync(path, `${JSON.stringify({ ...manifest, measured }, null, 2)}\n`);
    console.log(`\nwrote ${relative(root, path)}`);
  }
  console.log(
    failures === 0 ? '\nok: no view moved away from the real one' : `\n${failures} failing`,
  );
  return failures === 0 ? 0 : 1;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Every PNG in the world's folder is a reference for the viewpoint of that name. May be empty. */
function readdirViews(world: string): readonly string[] {
  const folder = join(referencesDir, world);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((file) => file.endsWith('.png'))
    .map((file) => file.slice(0, -'.png'.length))
    .sort();
}

process.exitCode = main(process.argv.slice(2));
