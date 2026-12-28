// Builds the reference image gallery metadata and asset list from tools/capture/references/.
// Single source of truth shared between the dev/build Vite plugin and unit tests.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type ReferenceImageKind = 'photograph' | 'measured';

export interface ReferenceImageEntry {
  readonly kind: ReferenceImageKind;
  readonly file: string;
  readonly url: string;
  readonly title: string;
  readonly compareWith: string;
  readonly source: string;
  readonly credit: string;
  readonly caveats: string;
}

export interface ReferenceGalleryAsset {
  /** Site-relative URL path without leading slash, e.g. `references/mars/jpl-pia00407-viking.jpg`. */
  readonly urlPath: string;
  /** Absolute path to the source image on disk. */
  readonly filePath: string;
  readonly contentType: 'image/jpeg' | 'image/png';
}

export interface LoadedReferenceGallery {
  readonly byBody: Readonly<Record<string, readonly ReferenceImageEntry[]>>;
  readonly assets: readonly ReferenceGalleryAsset[];
}

const SAFE_ID = /^[a-z0-9-]+$/;
const SAFE_IMAGE_FILE = /^[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png)$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function requireString(obj: Record<string, unknown>, key: string, context: string): string {
  const val = obj[key];
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`${context}: expected non-empty string for "${key}"`);
  }
  return val;
}

function contentTypeFor(file: string): 'image/jpeg' | 'image/png' {
  return file.endsWith('.png') ? 'image/png' : 'image/jpeg';
}

function humanizeMeasuredTitle(bodyId: string, viewId: string): string {
  const prefix = `${bodyId}-`;
  const trimmed = viewId.startsWith(prefix) ? viewId.slice(prefix.length) : viewId;
  const words = trimmed
    .split('-')
    .filter((w) => w.length > 0)
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w));
  return `${words.join(' ')} (measured render)`;
}

function humanizeFileTitle(file: string): string {
  return file
    .replace(/\.(?:jpg|jpeg|png)$/i, '')
    .split('-')
    .join(' ');
}

/**
 * Reads every `<bodyId>.json` manifest in `referencesDir`, validates its photograph and measured
 * image references against files on disk, and returns the gallery metadata plus asset mapping.
 */
export function loadReferenceGallery(referencesDir: string): LoadedReferenceGallery {
  if (!existsSync(referencesDir)) {
    throw new Error(`references directory does not exist: ${referencesDir}`);
  }
  const jsonFiles = readdirSync(referencesDir)
    .filter((name) => name.endsWith('.json'))
    .sort();

  const byBody: Record<string, readonly ReferenceImageEntry[]> = {};
  const assets: ReferenceGalleryAsset[] = [];

  for (const jsonFile of jsonFiles) {
    const bodyId = jsonFile.slice(0, -'.json'.length);
    if (!SAFE_ID.test(bodyId)) {
      throw new Error(`Invalid reference manifest body id: "${bodyId}"`);
    }
    const manifestPath = join(referencesDir, jsonFile);
    const parsed: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (!isRecord(parsed)) {
      throw new Error(`${manifestPath}: expected JSON object`);
    }
    const measured = parsed['measured'];
    const photographs = parsed['photographs'];
    if (!isRecord(measured) || !isRecord(measured['limits']) || !Array.isArray(photographs)) {
      throw new Error(`${manifestPath}: expected measured.limits and photographs`);
    }

    const bodyDir = join(referencesDir, bodyId);
    const entries: ReferenceImageEntry[] = [];
    const seenFiles = new Set<string>();

    const addEntry = (entry: ReferenceImageEntry, filePath: string): void => {
      if (seenFiles.has(entry.file)) {
        throw new Error(`${manifestPath}: duplicate reference file "${entry.file}"`);
      }
      if (!existsSync(filePath)) {
        throw new Error(`${manifestPath}: referenced image file does not exist: ${filePath}`);
      }
      seenFiles.add(entry.file);
      entries.push(entry);
      assets.push({
        urlPath: entry.url,
        filePath,
        contentType: contentTypeFor(entry.file),
      });
    };

    for (const rawPhoto of photographs) {
      if (!isRecord(rawPhoto)) {
        throw new Error(`${manifestPath}: photograph entry must be an object`);
      }
      const file = requireString(rawPhoto, 'file', manifestPath);
      if (!SAFE_IMAGE_FILE.test(file)) {
        throw new Error(`${manifestPath}: unsafe photograph filename "${file}"`);
      }
      const compareWith = requireString(rawPhoto, 'compareWith', manifestPath);
      const source = requireString(rawPhoto, 'source', manifestPath);
      const credit = requireString(rawPhoto, 'credit', manifestPath);
      const caveats = requireString(rawPhoto, 'caveats', manifestPath);
      const rawTitle = rawPhoto['title'];
      const title =
        typeof rawTitle === 'string' && rawTitle.trim() !== ''
          ? rawTitle.trim()
          : humanizeFileTitle(file);

      addEntry(
        {
          kind: 'photograph',
          file,
          url: `references/${bodyId}/${file}`,
          title,
          compareWith,
          source,
          credit,
          caveats,
        },
        join(bodyDir, file),
      );
    }

    const measuredSource =
      typeof measured['source'] === 'string' ? measured['source'] : 'Measured data render';
    const measuredCredit = typeof measured['credit'] === 'string' ? measured['credit'] : 'NASA';
    const measuredCaveats = typeof measured['caveats'] === 'string' ? measured['caveats'] : '';
    const viewIds = Object.keys(measured['limits']).sort();
    for (const viewId of viewIds) {
      if (!SAFE_ID.test(viewId)) {
        throw new Error(`${manifestPath}: unsafe measured view id "${viewId}"`);
      }
      const file = `${viewId}.png`;
      addEntry(
        {
          kind: 'measured',
          file,
          url: `references/${bodyId}/${file}`,
          title: humanizeMeasuredTitle(bodyId, viewId),
          compareWith: viewId,
          source: measuredSource,
          credit: measuredCredit,
          caveats: measuredCaveats,
        },
        join(bodyDir, file),
      );
    }

    byBody[bodyId] = entries;
  }

  return { byBody, assets };
}
