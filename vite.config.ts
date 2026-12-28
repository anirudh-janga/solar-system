import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { LEGACY_REDIRECT_WORLDS, renderRedirectStubHtml } from './scripts/redirect-stub.ts';
import { loadReferenceGallery } from './scripts/reference-gallery.ts';

function buildId(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

/**
 * Emits relative redirect stubs for legacy /moon/, /mars/, /mercury/ URLs as build artifacts,
 * and serves them in dev mode so links with query and hash work identically everywhere.
 */
function legacyRedirectStubs(): Plugin {
  const stubs = new Map<string, string>(
    LEGACY_REDIRECT_WORLDS.map((id) => [id, renderRedirectStubHtml(id)]),
  );
  return {
    name: 'legacy-redirect-stubs',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '';
        const pathname = rawUrl.split('?')[0] ?? '';
        const match = /^\/(moon|mars|mercury)(?:\/(?:index\.html)?)?$/.exec(pathname);
        if (match === null) {
          next();
          return;
        }
        const id = match[1] ?? '';
        const html = stubs.get(id);
        if (html === undefined) {
          next();
          return;
        }
        if (pathname === `/${id}`) {
          const query = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?')) : '';
          res.statusCode = 302;
          res.setHeader('Location', `/${id}/${query}`);
          res.end();
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
      });
    },
    generateBundle() {
      for (const [id, source] of stubs) {
        this.emitFile({
          type: 'asset',
          fileName: `${id}/index.html`,
          source,
        });
      }
    },
  };
}

const VIRTUAL_GALLERY_ID = 'virtual:reference-gallery';
const RESOLVED_VIRTUAL_GALLERY_ID = `\0${VIRTUAL_GALLERY_ID}`;

/**
 * Exposes tools/capture/references/ as the single source of truth for the landing page's
 * reference image dialog: serves images in dev, emits them in build, and provides typed metadata
 * through `virtual:reference-gallery`.
 */
function referenceGalleryPlugin(): Plugin {
  const referencesDir = join(import.meta.dirname, 'tools', 'capture', 'references');
  return {
    name: 'reference-gallery',
    resolveId(id) {
      if (id === VIRTUAL_GALLERY_ID) return RESOLVED_VIRTUAL_GALLERY_ID;
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_GALLERY_ID) return null;
      const { byBody } = loadReferenceGallery(referencesDir);
      return `export const REFERENCE_GALLERY = Object.freeze(${JSON.stringify(byBody)});\n`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0] ?? '';
        if (!pathname.startsWith('/references/')) {
          next();
          return;
        }
        const relPath = pathname.slice(1);
        const { assets } = loadReferenceGallery(referencesDir);
        const asset = assets.find((a) => a.urlPath === relPath);
        if (asset === undefined) {
          next();
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', asset.contentType);
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(asset.filePath));
      });
    },
    generateBundle() {
      const { assets } = loadReferenceGallery(referencesDir);
      for (const asset of assets) {
        this.emitFile({
          type: 'asset',
          fileName: asset.urlPath,
          source: readFileSync(asset.filePath),
        });
      }
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works at any sub-path (GitHub Pages serves /solar-system/).
  base: './',
  plugins: [legacyRedirectStubs(), referenceGalleryPlugin()],
  define: {
    // Shown in ?debug and on error reports, so a screenshot says which build it came from.
    __BUILD_ID__: JSON.stringify(buildId()),
  },
  build: {
    target: 'es2023',
    // Emit .vite/manifest.json so scripts/check-bundle-size.mjs can measure each route's
    // static + dynamic dependency closure independently.
    manifest: true,
    // three.js alone exceeds Vite's 500 kB default; the real gate is the brotli budget in `npm run size`.
    chunkSizeWarningLimit: 1024,
  },
  test: {
    include: [
      'src/**/*.test.ts',
      'test/**/*.test.ts',
      'tools/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    environment: 'node',
  },
});
