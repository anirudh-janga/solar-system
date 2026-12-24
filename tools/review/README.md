# Offline Wave Review Packet

This directory holds the reusable offline review sheet template (`template.html`) for wave sign-off. It stays outside `dist/` and the app bundle.

## Story Authors

1. Save per-story evidence under `captures/review/<world-or-module>/` (git-ignored, outside `dist/`).
2. Include uncropped captures, comparison crops, exact replay URLs (including query strings), build SHA, configuration, and reference image credits.
3. Clearly label every image/clip as **software capture** or **device recording**.

## Integration Lead (after the wave merges on `main`)

1. Run on the merged commit with the pinned Node version (`.nvmrc`) and `npm ci`:
   - `npm run check`
   - `npm run build && npm run capture`
   - `npm run capture:diff`
2. Collect each merged story's artifacts from `captures/review/<world-or-module>/` into `captures/review/wave-NN/index.html` using `tools/review/template.html`:
   - Inline images as data URIs or place them adjacent in `captures/review/wave-NN/` so the reviewer needs no dev environment.
   - Populate `{{WAVE_NUMBER}}`, `{{WAVE_TITLE}}`, `{{BUILD_SHA}}`, `{{TIMESTAMP_UTC}}`, `{{PREVIEW_URL}}`, `{{PANELS_HTML}}`, `{{MACHINE_CHECKS}}`, and `{{DEVICE_CAVEATS}}`.
   - Validate the three route previews (`?world=moon`, `?world=mars`, `?world=mercury`) and nested legacy links (`<subpath>/moon/?at=0,0,500#x`, etc.) against the preview build.
3. Share the openable local path or access-controlled HTTPS preview URL and packet in Agenda for human sign-off.
