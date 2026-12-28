import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { analyzeBundle, brotliSize, BUDGET_BYTES } from './bundle-size.ts';
import { renderRedirectStubHtml, resolveLegacyRedirectUrl } from './redirect-stub.ts';

describe('manifest-based bundle size check', () => {
  it('counts a shared static diamond chunk once per route and excludes lazy sibling worlds', () => {
    const manifest = {
      'index.html': {
        file: 'assets/main.js',
        isEntry: true,
        imports: ['_a.js', '_b.js'],
        dynamicImports: ['src/worlds/moon.ts', 'src/worlds/mars.ts'],
      },
      '_a.js': { file: 'assets/a.js', imports: ['_shared.js'] },
      '_b.js': { file: 'assets/b.js', imports: ['_shared.js'] },
      '_shared.js': { file: 'assets/shared.js' },
      'src/worlds/moon.ts': { file: 'assets/moon.js', imports: ['_shared.js'] },
      'src/worlds/mars.ts': { file: 'assets/mars.js', imports: ['_mars-only.js'] },
      '_mars-only.js': { file: 'assets/mars-only.js' },
    };

    const contents: Record<string, string> = {
      'assets/main.js': 'export const main = 1;',
      'assets/a.js': 'export const a = 2;',
      'assets/b.js': 'export const b = 3;',
      'assets/shared.js': 'export const shared = "'.concat('x'.repeat(200), '";'),
      'assets/moon.js': 'export const moon = "lunar";',
      'assets/mars.js': 'export const mars = "martian";',
      'assets/mars-only.js': 'export const marsOnly = "phobos";',
    };

    const result = analyzeBundle(manifest, (file) => contents[file] ?? '');
    expect(result.ok).toBe(true);
    expect(result.routes.map((r) => r.route)).toEqual(['mars', 'moon']);

    const moon = result.routes.find((r) => r.route === 'moon')!;
    const mars = result.routes.find((r) => r.route === 'mars')!;

    // Shared diamond chunk appears exactly once in moon's file list, and mars chunks are absent.
    expect(moon.files.map((f) => f.file)).toEqual([
      'assets/a.js',
      'assets/b.js',
      'assets/main.js',
      'assets/moon.js',
      'assets/shared.js',
    ]);
    expect(moon.files.map((f) => f.file)).not.toContain('assets/mars.js');
    expect(moon.files.map((f) => f.file)).not.toContain('assets/mars-only.js');

    // Exact sum matches counting each unique file once.
    const expectedMoonBytes = [
      'assets/main.js',
      'assets/a.js',
      'assets/b.js',
      'assets/shared.js',
      'assets/moon.js',
    ].reduce((s, f) => s + brotliSize(contents[f]!), 0);
    expect(moon.bytes).toBe(expectedMoonBytes);

    // Mars includes mars-only.js and excludes moon.js.
    expect(mars.files.map((f) => f.file)).toContain('assets/mars-only.js');
    expect(mars.files.map((f) => f.file)).not.toContain('assets/moon.js');
  });

  it('fails on a 409,601-byte route (1 byte over the 400 KB budget)', () => {
    const manifest = {
      'index.html': {
        file: 'assets/main.js',
        isEntry: true,
        dynamicImports: ['src/worlds/moon.ts'],
      },
      'src/worlds/moon.ts': { file: 'assets/moon.js' },
    };
    // High-entropy random buffer compresses to ~its raw length; find exact size >= 409,601.
    const mainBuf = Buffer.from('console.log(1);');
    const moonBuf = randomBytes(409_600);
    const actualTotal = brotliSize(mainBuf) + brotliSize(moonBuf);
    // Use an exact budget of actualTotal - 1 AND verify default BUDGET_BYTES = 409,600 rejects 409,601.
    expect(BUDGET_BYTES).toBe(409_600);
    expect(actualTotal).toBeGreaterThanOrEqual(409_601);

    const over = analyzeBundle(manifest, (file) => (file === 'assets/main.js' ? mainBuf : moonBuf));
    expect(over.ok).toBe(false);
    expect(over.routes[0]?.ok).toBe(false);
    expect(over.routes[0]?.bytes).toBeGreaterThanOrEqual(409_601);

    // Exactly at budget passes, 1 byte over fails.
    const exactPass = analyzeBundle(
      manifest,
      (file) => (file === 'assets/main.js' ? mainBuf : moonBuf),
      { budgetBytes: actualTotal },
    );
    expect(exactPass.ok).toBe(true);

    const oneByteOver = analyzeBundle(
      manifest,
      (file) => (file === 'assets/main.js' ? mainBuf : moonBuf),
      { budgetBytes: actualTotal - 1 },
    );
    expect(oneByteOver.ok).toBe(false);
  });

  it('catches an unlisted early import (both static world import and unobserved cold-load JS)', () => {
    const badStaticManifest = {
      'index.html': {
        file: 'assets/main.js',
        isEntry: true,
        imports: ['src/worlds/moon.ts'],
        dynamicImports: ['src/worlds/mars.ts'],
      },
      'src/worlds/moon.ts': { file: 'assets/moon.js' },
      'src/worlds/mars.ts': { file: 'assets/mars.js' },
    };
    const staticResult = analyzeBundle(badStaticManifest, () => 'export const x = 1;');
    expect(staticResult.ok).toBe(false);
    expect(staticResult.unlistedEarlyImports.some((m) => m.includes('statically imported'))).toBe(
      true,
    );

    const cleanManifest = {
      'index.html': {
        file: 'assets/main.js',
        isEntry: true,
        dynamicImports: ['src/worlds/moon.ts'],
      },
      'src/worlds/moon.ts': { file: 'assets/moon.js' },
    };
    const observedResult = analyzeBundle(cleanManifest, () => 'export const x = 1;', {
      observedUrlsByRoute: { moon: ['assets/main.js', 'assets/moon.js', 'assets/sneaky.js'] },
    });
    expect(observedResult.ok).toBe(false);
    expect(observedResult.unlistedEarlyImports.some((m) => m.includes('assets/sneaky.js'))).toBe(
      true,
    );
  });

  it('counts inline scripts from index.html in every route', () => {
    const manifest = {
      'index.html': {
        file: 'assets/main.js',
        isEntry: true,
        dynamicImports: ['src/worlds/moon.ts'],
      },
      'src/worlds/moon.ts': { file: 'assets/moon.js' },
    };
    const html = '<!doctype html><script>window.__boot = 12345;</script>';
    const res = analyzeBundle(manifest, () => 'export const x = 1;', { entryHtml: html });
    expect(res.inlineJsBytes).toBeGreaterThan(0);
    expect(res.routes[0]?.inlineJsBytes).toBe(res.inlineJsBytes);
  });
});

describe('legacy redirect stub URL resolution', () => {
  it('redirects nested sub-path /preview/solar-system/moon/?at=0,0,500#x preserving query and hash', () => {
    expect(
      resolveLegacyRedirectUrl(
        'https://example.github.io/preview/solar-system/moon/?at=0,0,500#x',
        'moon',
      ),
    ).toBe('https://example.github.io/preview/solar-system/?world=moon&at=0%2C0%2C500#x');
  });

  it('redirects mars and mercury equivalents without duplicating world param', () => {
    expect(resolveLegacyRedirectUrl('https://host/mars/?at=0,0,500#frag', 'mars')).toBe(
      'https://host/?world=mars&at=0%2C0%2C500#frag',
    );
    expect(
      resolveLegacyRedirectUrl('https://host/sub/mercury/?world=old&labels=1#h', 'mercury'),
    ).toBe('https://host/sub/?world=mercury&labels=1#h');
  });

  it('links the SVG favicon relatively from one level below root', () => {
    expect(renderRedirectStubHtml('moon')).toContain(
      '<link rel="icon" type="image/svg+xml" href="../favicon.svg" />',
    );
  });
});
