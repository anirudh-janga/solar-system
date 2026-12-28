// Generates lightweight relative redirect stubs for legacy /<world>/ paths.
// Preserves all query parameters and the URL fragment, works at any deployment sub-path
// (e.g. /preview/solar-system/moon/?at=0,0,500#x -> /preview/solar-system/?world=moon&at=0,0,500#x).

export const LEGACY_REDIRECT_WORLDS = ['moon', 'mars', 'mercury'] as const;

/**
 * Pure URL computation for testing and parity with the inline stub script.
 * Returns null if already at the target to guard against redirect loops.
 */
export function resolveLegacyRedirectUrl(currentHref: string, worldId: string): string | null {
  const current = new URL(currentHref);
  const target = new URL('../', current);
  const params = new URLSearchParams();
  params.set('world', worldId);
  for (const [key, value] of new URLSearchParams(current.search)) {
    if (key !== 'world') params.append(key, value);
  }
  target.search = params.toString();
  target.hash = current.hash;
  return target.href === current.href ? null : target.href;
}

export function renderRedirectStubHtml(worldId: string): string {
  const safeId = JSON.stringify(worldId);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Redirecting…</title>
    <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
    <style>html,body{margin:0;background:#000;}</style>
    <script>
      (function () {
        var world = ${safeId};
        var target = new URL('../', location.href);
        var params = new URLSearchParams();
        params.set('world', world);
        var incoming = new URLSearchParams(location.search);
        incoming.forEach(function (v, k) {
          if (k !== 'world') params.append(k, v);
        });
        target.search = params.toString();
        target.hash = location.hash;
        if (target.href !== location.href) location.replace(target.href);
      })();
    </script>
    <noscript><meta http-equiv="refresh" content="0; url=../?world=${worldId}" /></noscript>
  </head>
  <body></body>
</html>
`;
}
