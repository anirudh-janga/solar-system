/**
 * Resolves a site-root-relative path (such as `fonts/inter-latin-600-normal.woff2`) from the
 * single root `index.html`: works in development, on GitHub Pages under `/solar-system/`,
 * in nested preview deployments, and in headless captures alike.
 */
export function siteUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return new URL(`./${clean}`, location.href).href;
}
