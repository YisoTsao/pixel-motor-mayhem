# Mobile UI Progress

## 2026-12-07 · V3.0

Done
- Shared page shell (top bar, stage, sheet, action bar) with portrait, phone
  landscape and desktop layouts (`src/mobileUI.css`, `shell()` in `src/main.ts`).
- Home: top bar with token chip and settings, car card with headline stats,
  gold Quick race, recommended course, bottom navigation.
- Club page now holds challenges, controls and credits.
- Garage tabs (Stats, Paint, Parts) with fixed actions; paint swatches show
  price or owned state and preview before buying.
- Parts shop moved into the shell; secondary tools moved off the action bar.
- Viewer: auto-rotate state, showcase mode, zoom buttons hidden on touch.
- Events portrait: swipeable large course cards, pinned Start.
- Course photos re-shot without the race HUD (`tools/course-cards.mjs`).
- Landscape suggestion on the first portrait race start.
- Portrait race HUD compacted; touch pads release on page hide and block
  long-press menus.
- `--app-height` from visualViewport; resize on rotation and fullscreen.
- Layout check at nine viewports (`npm run test:mobile-ui`).

Earlier
- 2026-12-07 PR #13: first phone layout fixes (portrait stage above panel).

Not done / follow-ups
- Real iOS Safari and Android Chrome checks (cloud has no devices).
- Course difficulty and unlock conditions: the game does not define them yet.
- Swiping the events list does not select the centred card; tap selects.
