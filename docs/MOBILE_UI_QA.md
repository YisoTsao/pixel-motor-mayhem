# Mobile UI QA

## How to run

```
npm run build
npm run test:mobile-ui        # tools/mobile-ui-check.mjs
```

In the cloud sandbox, set `CHROME_BIN=/opt/pw-browsers/chromium PMM_RENDERER=software`.
`SIZES=390x844,844x390` narrows the run. Screenshots go to
`screenshots/mobile-ui/<page>-<w>x<h>.png`, results to `reports/mobile-ui.json`.

Pages per size: home, garage (stats), garage paint, paint preview, parts shop,
events, club. Phones (≤ 932 px) run with touch and mobile emulation.

## Checks

| Check | How |
| --- | --- |
| No sideways page scroll | `scrollWidth ≤ innerWidth` on every page |
| Main controls fully visible | action bar, bottom nav, Quick race, events Start/Back, garage tabs, top-bar buttons inside the viewport |
| Touch targets | those controls ≥ 44 × 44 CSS px on coarse pointers |
| One renderer | exactly one WebGL canvas on every page |
| Rotation keeps state | events at 390×844, pick the 4th course, rotate to 844×390: same course selected, one canvas |
| Landscape suggestion | first Quick race in portrait shows it; "Keep playing in portrait" starts the race |
| No stuck keys | hold gas, fire `pointercancel`: the pedal releases |

## Results · 2026-12-07 (Chromium + SwiftShader, Playwright emulation)

| Viewport | Result |
| --- | --- |
| 320×568 | pass |
| 375×667 | pass |
| 390×844 | pass |
| 430×932 | pass |
| 667×375 | pass |
| 844×390 | pass |
| 932×430 | pass |
| 1280×720 | pass |
| 1920×1080 | pass |
| Rotation 390×844 → 844×390 | pass (course kept, 1 canvas) |
| Landscape suggestion + portrait race | pass |
| Gas pedal released on pointercancel | pass |

Also run: `npm run typecheck`, `eslint`, `npm test` (51 pass, including the
zh-TW coverage test).

## Not verified

- Real iOS Safari and Android Chrome (address bar collapse, notch insets,
  orientation lock, haptics). Emulation cannot cover these; please check on
  a phone with the Vercel preview.
- Frame rate on real phones (the cloud only has software WebGL).
- Fullscreen + orientation lock: Chromium on Android supports it; iOS Safari
  does not, so the game shows the manual rotate prompt there.
