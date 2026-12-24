// Per-route bundle size analyzer driven by Vite's build manifest.
// Traverses static imports with a per-route Set so shared chunks are counted once per route
// and lazy sibling worlds are never charged to another route.
import { brotliCompressSync, constants } from 'node:zlib';

export const BUDGET_BYTES = 400 * 1024;

export interface ManifestEntry {
  readonly file: string;
  readonly isEntry?: boolean;
  readonly imports?: readonly string[];
  readonly dynamicImports?: readonly string[];
  readonly assets?: readonly string[];
}

export type ViteManifest = Readonly<Record<string, ManifestEntry>>;

export interface RouteFileSize {
  readonly file: string;
  readonly bytes: number;
}

export interface RouteBundleReport {
  readonly route: string;
  readonly files: readonly RouteFileSize[];
  readonly inlineJsBytes: number;
  readonly bytes: number;
  readonly budgetBytes: number;
  readonly ok: boolean;
}

export interface BundleAnalysis {
  readonly routes: readonly RouteBundleReport[];
  readonly totalUniqueBytes: number;
  readonly inlineJsBytes: number;
  readonly unlistedEarlyImports: readonly string[];
  readonly ok: boolean;
}

export interface AnalyzeBundleOptions {
  readonly budgetBytes?: number;
  readonly entryHtml?: string;
  readonly observedUrlsByRoute?: Readonly<Record<string, readonly string[]>>;
}

export function brotliSize(content: Buffer | Uint8Array | string): number {
  const buf = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  if (buf.length === 0) return 0;
  return brotliCompressSync(buf, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length;
}

/**
 * Extracts inline executable <script> blocks from an HTML document (ignoring external scripts
 * and non-JS script types like application/json or importmap) and returns their brotli-11 size.
 */
export function extractInlineJsBytes(html: string): number {
  if (!html) return 0;
  let total = 0;
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scriptRe)) {
    const attrs = match[1] ?? '';
    const body = (match[2] ?? '').trim();
    if (body.length === 0) continue;
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const typeMatch = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
    const type = (typeMatch?.[1] ?? '').toLowerCase();
    if (
      type !== '' &&
      type !== 'module' &&
      type !== 'text/javascript' &&
      type !== 'application/javascript'
    ) {
      continue;
    }
    total += brotliSize(body);
  }
  return total;
}

function collectStaticClosure(
  manifest: ViteManifest,
  startKeys: readonly string[],
  visited: Set<string>,
  missing: string[],
): void {
  const stack = [...startKeys];
  while (stack.length > 0) {
    const key = stack.pop();
    if (key === undefined || visited.has(key)) continue;
    const chunk = manifest[key];
    if (chunk === undefined) {
      missing.push(key);
      continue;
    }
    visited.add(key);
    for (const imp of chunk.imports ?? []) {
      if (!visited.has(imp)) stack.push(imp);
    }
    for (const asset of chunk.assets ?? []) {
      if (asset.endsWith('.js') || asset.endsWith('.mjs')) {
        visited.add(asset);
      }
    }
  }
}

function worldIdFromChunkKey(key: string): string | null {
  const match = /(?:^|\/)src\/worlds\/([^/]+)\.ts$/.exec(key);
  if (match === null) return null;
  const base = match[1] ?? '';
  if (
    base.endsWith('.meta') ||
    base.endsWith('.test') ||
    base.startsWith('test-') ||
    base === 'registry' ||
    base === 'registry.node' ||
    base === 'stage' ||
    base === 'host'
  ) {
    return null;
  }
  return base;
}

export function analyzeBundle(
  manifest: ViteManifest,
  readAsset: (file: string) => Buffer | Uint8Array | string,
  options: AnalyzeBundleOptions = {},
): BundleAnalysis {
  const budgetBytes = options.budgetBytes ?? BUDGET_BYTES;
  const entryHtml = options.entryHtml ?? '';
  const observedUrlsByRoute = options.observedUrlsByRoute ?? {};

  const entryKey =
    manifest['index.html'] !== undefined
      ? 'index.html'
      : Object.keys(manifest).find((k) => manifest[k]?.isEntry);
  if (entryKey === undefined) {
    throw new Error('Manifest has no entry chunk (index.html)');
  }

  const sizeCache = new Map<string, number>();
  const sizeOfFile = (file: string): number => {
    const cached = sizeCache.get(file);
    if (cached !== undefined) return cached;
    const bytes = brotliSize(readAsset(file));
    sizeCache.set(file, bytes);
    return bytes;
  };

  const inlineJsBytes = extractInlineJsBytes(entryHtml);

  const baseKeys = new Set<string>();
  const missingKeys: string[] = [];
  collectStaticClosure(manifest, [entryKey], baseKeys, missingKeys);

  const unlistedEarlyImports: string[] = [];
  for (const key of baseKeys) {
    const wid = worldIdFromChunkKey(key);
    if (wid !== null) {
      unlistedEarlyImports.push(`world "${wid}" (${key}) is statically imported by the entry`);
    }
  }
  for (const miss of missingKeys) {
    unlistedEarlyImports.push(`missing manifest chunk referenced by static import: ${miss}`);
  }

  const worldChunks = new Map<string, string>();
  for (const key of baseKeys) {
    const chunk = manifest[key];
    for (const dyn of chunk?.dynamicImports ?? []) {
      const wid = worldIdFromChunkKey(dyn);
      if (wid !== null) worldChunks.set(wid, dyn);
    }
  }

  const routeSpecs: readonly [string, string | null][] =
    worldChunks.size > 0
      ? [...worldChunks.entries()].sort(([a], [b]) => a.localeCompare(b))
      : [['default', null]];

  const routes: RouteBundleReport[] = [];
  for (const [worldId, worldKey] of routeSpecs) {
    const routeKeys = new Set<string>(baseKeys);
    const routeMissing: string[] = [];
    if (worldKey !== null) {
      collectStaticClosure(manifest, [worldKey], routeKeys, routeMissing);
    }
    for (const miss of routeMissing) {
      unlistedEarlyImports.push(`route "${worldId}" missing manifest chunk: ${miss}`);
    }

    const uniqueFiles = new Set<string>();
    for (const key of routeKeys) {
      const file = manifest[key]?.file ?? key;
      if (file.endsWith('.js') || file.endsWith('.mjs')) {
        uniqueFiles.add(file);
      }
    }

    const observed = observedUrlsByRoute[worldId] ?? [];
    for (const url of observed) {
      const normalized = url.replace(/^\.?\//, '');
      if (
        (normalized.endsWith('.js') || normalized.endsWith('.mjs')) &&
        !uniqueFiles.has(normalized)
      ) {
        unlistedEarlyImports.push(
          `route "${worldId}" loaded unlisted early JS asset: ${normalized}`,
        );
      }
    }

    const files = [...uniqueFiles].sort((a, b) => a.localeCompare(b));
    const fileSizes: RouteFileSize[] = files.map((file) => ({ file, bytes: sizeOfFile(file) }));
    const bytes = fileSizes.reduce((sum, f) => sum + f.bytes, 0) + inlineJsBytes;
    routes.push({
      route: worldId,
      files: fileSizes,
      inlineJsBytes,
      bytes,
      budgetBytes,
      ok: bytes <= budgetBytes,
    });
  }

  const allJsFiles = new Set<string>();
  for (const entry of Object.values(manifest)) {
    if (entry.file && (entry.file.endsWith('.js') || entry.file.endsWith('.mjs'))) {
      allJsFiles.add(entry.file);
    }
  }
  let totalUniqueBytes = inlineJsBytes;
  for (const file of allJsFiles) {
    totalUniqueBytes += sizeOfFile(file);
  }

  const ok = unlistedEarlyImports.length === 0 && routes.every((r) => r.ok);
  return {
    routes,
    totalUniqueBytes,
    inlineJsBytes,
    unlistedEarlyImports,
    ok,
  };
}
