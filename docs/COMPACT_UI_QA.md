# Compact Mobile UI QA (V4.0, 2026-12-07)

## How to run

```
npm run build
CHROME_BIN=/opt/pw-browsers/chromium PMM_RENDERER=software npm run test:mobile-ui
UI_SCALE=large SIZES=320x568,375x667,760x260,667x375 npm run test:mobile-ui
node tools/compact-metrics.mjs dist reports/compact-metrics-after.json
npx tsx --test tests/uiDensity.test.ts
```

`tools/mobile-ui-check.mjs` now covers 11 viewports (adds 760×300 and
760×260), the settings page, the viewer toolbar and paint swatches, and fails
on any visible menu control text under 11.5 px. `OUT=` sets the screenshot
folder; `UI_SCALE=` runs with a menu size setting.

Before/after: the "before" build is `e6aa0a3` (main after PR #15) built into
`dist-before/` from a git worktree and measured with the same scripts.
Screenshots: `screenshots/compact-before/` and `screenshots/compact-after/`
(same names and sizes); side-by-side sheets in the project files
`compact-ui/`.

## Layout check results (Chromium + SwiftShader, Playwright emulation)

| Viewport | Before | After |
| --- | --- | --- |
| 320×568 | pass | pass |
| 375×667 | pass | pass |
| 390×844 | pass | pass |
| 430×932 | pass | pass |
| 667×375 | pass | pass |
| 844×390 | pass | pass |
| 932×430 | pass | pass |
| 760×300 | **fail**: events Back and Start race below the screen | pass |
| 760×260 | **fail**: events Back and Start race below the screen | pass |
| 1280×720 | pass | pass |
| 1920×1080 | pass | pass |
| Menu size Large at 320×568, 375×667, 667×375, 760×260 | — | pass |
| Menu size Small at 320×568, 760×260 | — | pass |
| Rotation 390×844 → 844×390 keeps course, 1 canvas | pass | pass |
| Landscape hint + portrait race, pedal released on pointercancel | pass | pass |

Each run checks: no sideways scroll, every main button fully on screen, touch
targets ≥ 44×44 on touch devices, one WebGL canvas, readable control text.

## Measured change (`tools/compact-metrics.mjs`)

Car stage and scenery are the share of the screen they cover; "cut" counts
main buttons outside the viewport on home, garage and events.

| Viewport | Header (px) | Home car stage | Garage car stage | Events scenery | Start / main button (px) | Cut buttons |
| --- | --- | --- | --- | --- | --- | --- |
| 320x568 | 59 → 50 | 36 % → 45 % | 34 % → 34 % | 15 % → 37 % | 48 → 52 | 0 → 0 |
| 375x667 | 59 → 50 | 27 % → 42 % | 34 % → 40 % | 15 % → 36 % | 48 → 52 | 0 → 0 |
| 390x844 | 59 → 50 | 43 % → 54 % | 34 % → 53 % | 13 % → 45 % | 48 → 52 | 0 → 0 |
| 430x932 | 59 → 50 | 48 % → 58 % | 34 % → 57 % | 13 % → 49 % | 48 → 52 | 0 → 0 |
| 667x375 | 58 → 46 | 52 % → 53 % | 52 % → 53 % | 12 % → 36 % | 44 → 48 | 0 → 0 |
| 844x390 | 58 → 46 | 52 % → 58 % | 52 % → 58 % | 12 % → 30 % | 44 → 48 | 0 → 0 |
| 932x430 | 58 → 46 | 52 % → 58 % | 52 % → 58 % | 16 % → 33 % | 44 → 48 | 0 → 0 |
| 760x300 | 58 → 46 | 52 % → 58 % | 52 % → 58 % | 12 % → 30 % | 44 → 48 | 1 → 0 |
| 760x260 | 58 → 46 | 52 % → 58 % | 52 % → 58 % | 14 % → 26 % | 44 → 48 | 1 → 0 |
| 1280x720 | 76 → 76 | 54 % → 54 % | 54 % → 54 % | 30 % → 30 % | 44 → 44 | 0 → 0 |
| 1920x1080 | 88 → 88 | 64 % → 64 % | 64 % → 64 % | 29 % → 29 % | 44 → 44 | 0 → 0 |
Desktop is unchanged apart from the events header (Back moved up from the
footer, +15 px) and the swatch paint picker.

Also run: `npm run typecheck`, `npm run lint`, `npm test` (53 pass, including
zh-TW coverage and the new density tests).

## Not verified

- Real iOS Safari and Android Chrome: address bar collapse, notch insets,
  fullscreen and orientation lock, pinch on the garage stage. Emulation
  cannot cover these; please check on a phone with the Vercel preview.
- Frame rate on real phones (cloud only has software WebGL).
- Race HUD at each HUD size was only checked by screenshot at 390×844 and
  844×390 (auto). The race touch controls are owned by the V5.0 work.
