// Fails the build when any route's initial JavaScript exceeds the 400 KB brotli budget.
// Reads dist/.vite/manifest.json so shared static chunks are counted once per route and
// lazy sibling worlds are never charged to another route.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeBundle, BUDGET_BYTES } from './bundle-size.ts';

const distDir = join(import.meta.dirname, '..', 'dist');
const manifestPath = join(distDir, '.vite', 'manifest.json');
const indexPath = join(distDir, 'index.html');

if (!existsSync(manifestPath)) {
  console.error(`Missing Vite manifest at ${manifestPath}. Run \`npm run build\` first.`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const entryHtml = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';

const result = analyzeBundle(manifest, (file) => readFileSync(join(distDir, file)), {
  budgetBytes: BUDGET_BYTES,
  entryHtml,
});

for (const route of result.routes) {
  const verdict = route.ok ? 'within' : 'OVER';
  console.log(
    `route ?world=${route.route}: ${(route.bytes / 1024).toFixed(1)} KB (${route.bytes} B) of ${route.budgetBytes / 1024} KB budget (${verdict})`,
  );
  for (const f of route.files) {
    console.log(`  ${f.file}: ${(f.bytes / 1024).toFixed(1)} KB brotli`);
  }
  if (route.inlineJsBytes > 0) {
    console.log(`  <inline>: ${(route.inlineJsBytes / 1024).toFixed(1)} KB brotli`);
  }
}

console.log(
  `total (all emitted JS, informational): ${(result.totalUniqueBytes / 1024).toFixed(1)} KB (${result.totalUniqueBytes} B)`,
);

if (result.unlistedEarlyImports.length > 0) {
  for (const issue of result.unlistedEarlyImports) {
    console.error(`ERROR: ${issue}`);
  }
}

if (!result.ok) process.exit(1);
