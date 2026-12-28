import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadReferenceGallery } from './reference-gallery.ts';

const REPO_REFERENCES_DIR = join(import.meta.dirname, '..', 'tools', 'capture', 'references');

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ref-gallery-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  }
});

describe('loadReferenceGallery', () => {
  it('loads all six implemented bodies from tools/capture/references', () => {
    const { byBody, assets } = loadReferenceGallery(REPO_REFERENCES_DIR);
    for (const id of ['mercury', 'earth', 'moon', 'mars', 'phobos', 'deimos']) {
      const entries = byBody[id];
      expect(entries, `missing gallery for ${id}`).toBeDefined();
      expect(entries!.length).toBeGreaterThan(0);
      for (const entry of entries!) {
        expect(entry.url).toBe(`references/${id}/${entry.file}`);
        expect(entry.credit.length).toBeGreaterThan(0);
        expect(entry.source.length).toBeGreaterThan(0);
        expect(entry.caveats.length).toBeGreaterThan(0);
      }
    }
    const moon = byBody['moon']!;
    expect(moon.some((e) => e.kind === 'photograph')).toBe(true);
    expect(moon.some((e) => e.kind === 'measured')).toBe(true);
    expect(assets.length).toBeGreaterThanOrEqual(20);
  });

  it('throws when the references directory does not exist', () => {
    expect(() => loadReferenceGallery(join(tmpdir(), 'nonexistent-ref-dir-99999'))).toThrow(
      'does not exist',
    );
  });

  it('rejects unsafe photograph filenames with path traversal', () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, 'mars.json'),
      JSON.stringify({
        measured: { limits: {} },
        photographs: [
          {
            file: '../secret.jpg',
            compareWith: 'mars-app',
            source: 'https://example.com',
            credit: 'NASA',
            caveats: 'none',
          },
        ],
      }),
    );
    expect(() => loadReferenceGallery(dir)).toThrow('unsafe photograph filename');
  });

  it('throws when a referenced image file is missing on disk', () => {
    const dir = makeTempDir();
    mkdirSync(join(dir, 'mars'));
    writeFileSync(
      join(dir, 'mars.json'),
      JSON.stringify({
        measured: { limits: {} },
        photographs: [
          {
            file: 'missing.jpg',
            compareWith: 'mars-app',
            source: 'https://example.com',
            credit: 'NASA',
            caveats: 'none',
          },
        ],
      }),
    );
    expect(() => loadReferenceGallery(dir)).toThrow('does not exist');
  });

  it('throws on duplicate filenames in a manifest', () => {
    const dir = makeTempDir();
    mkdirSync(join(dir, 'mars'));
    writeFileSync(join(dir, 'mars', 'dup.jpg'), 'fake');
    const photo = {
      file: 'dup.jpg',
      compareWith: 'mars-app',
      source: 'https://example.com',
      credit: 'NASA',
      caveats: 'none',
    };
    writeFileSync(
      join(dir, 'mars.json'),
      JSON.stringify({ measured: { limits: {} }, photographs: [photo, photo] }),
    );
    expect(() => loadReferenceGallery(dir)).toThrow('duplicate reference file');
  });
});
