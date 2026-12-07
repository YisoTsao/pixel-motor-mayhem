# Compact Mobile UI Spec (V4.0, 2026-12-07)

Builds on Mobile UI V3 (`docs/MOBILE_UI_SPEC.md`, PRs #13–#15). Same American
retro motor-club look; no gameplay, currency or system was added. The race
touch controls and input code are out of scope here (they belong to the
Mobile Analog Control System V5.0 work).

## Density system

`src/uiDensity.ts` picks a density from the **usable** viewport: the visual
viewport minus the safe-area insets (read from `env(safe-area-inset-*)` via a
hidden probe), its orientation and its height. Width alone never decides.

| Density | Rule | Used for |
| --- | --- | --- |
| `ultra` | landscape and usable height ≤ 540 px | phones held sideways, toolbars showing (760×260 etc.) |
| `compact` | portrait and usable width ≤ 900 px, or the short side ≤ 480 px | phones in portrait, small tablets |
| `comfortable` | everything else | desktop, large tablets |

It writes `<html data-density data-orient data-ui-scale>` plus `--app-height`,
`--app-width`, `--ui-scale` and `--hud-scale`. It runs on start, on window
resize, `visualViewport` resize (address bar / toolbar slide),
`orientationchange` and `fullscreenchange` (same hook as V3's viewport sync in
`src/main.ts`), and when the menu or HUD size setting changes. Nothing is
rebuilt on rotation: the page, the browsed car and the chosen course stay.

## Design tokens (`src/density.css`)

| Token | Comfortable | Compact | Ultra |
| --- | --- | --- | --- |
| `--fs-title` main title | 32 | 22 | 20 |
| `--fs-h2` section title | 28 | 20 | 18 |
| `--fs-body` text | 15 | 15 (min 13) | 14 (min 13) |
| `--fs-small` helper text | 13 | 12.5 (min 12) | 12 (min 12) |
| `--lh` / `--lh-tight` | 1.3 / 1.1 | same | same |
| `--space` | 8 | 6 | 4 |
| `--pad` panel padding | 14 | 10 | 8 |
| `--gap-ui` gap | 8 | 8 | 6 |
| `--border` panel/button border | 3 | 2 | 2 |
| `--shadow` button shadow | 3 | 2 | 2 |
| `--btn-h` button | 44 | 46 | 44 |
| `--btn-primary-h` main button | 56 | 52 | 48 |
| `--header-h` | 56 | 48 | 44 |
| `--icon` | 22 | 20 | 18 |
| `--panel-radius` | 7 | 6 | 6 |
| `--touch` minimum touch target | 44 | 44 | 44 |
| `--density` | 1 | 0.85 | 0.7 |

Type and spacing tokens are multiplied by `--ui-scale`; touch tokens use
`max(44px, …)` so no size setting shrinks a target below 44×44 CSS px, and
text tokens have floors (12 px helper, 13 px body). Values in px.

### Not allowed (and not used)

- `transform: scale` on the game root or a page; no desktop layout scaled down.
- Shrinking main text below the floors or touch targets below 44 px.
- Fixed-height panels that can cut the bottom buttons: every page is a flex
  column whose action bar is `flex: none` and whose content area scrolls.

## Player settings

Settings → **Interface** (saved in `pmm.settings` with the other settings):

- **Menu size** (`uiScale`): Auto, Small (0.88), Compact (0.94), Standard (1),
  Large (1.1). Auto = 1 on every density (density tokens do the compaction).
- **Race HUD size** (`hudScale`): Auto (0.86 compact, 0.9 ultra, 1 desktop),
  Small 0.82, Standard 1, Large 1.15. Applied with the CSS `scale` property
  to the rank card, minimap and speedometer only.

Independent of both: touch control scale (V5.0 work), camera FOV and
distance (`src/camera.ts`), render scale and pixel density (Pixel resolution
setting / quality tier, `resize()` in `src/main.ts`). The renderer is sized
from `innerWidth/innerHeight` and the tier only, so menu and HUD sizes never
change the 3D view, the camera or the physics.

## Pages

**Shared.** Header 44–48 px, single-line title (two short lines for the game
name below 360 px wide and in ultra), no PMM badge on phones. The car name
plate on the 3D stage is hidden on phones because the card or picker already
shows the name.

**Home.** Car card = name, class and a one-row stat strip (top speed,
acceleration, handling). The card's extra Garage button was removed (bottom
navigation has Garage). The recommended course is one tap target (whole card
opens the course details). Portrait: the car stage takes all the remaining
height. Short portrait (≤ 640 px) and very short landscape (≤ 320 px) drop the
recommended card; ultra also drops the stat strip at ≤ 320 px.

**Garage.** Tabs Stats / Paint / Parts as before. Stats: one compact strip of
tiles (4 per row, 3 below 360 px; turbo spans two), all seven values kept; the
bar list stays on desktop. Paint: swatch picker (44 px swatches, ✓ on the
fitted colour, dot on locked colours) with a caption showing the chosen
colour's name and price or state; tap previews, the action bar confirms, all
ten paints kept. Viewer toolbar: Front, Side, Rear, Auto-rotate and **More**
(Reset, Lights, Photo, Showcase, zoom on mouse) so it never overflows. Drag
rotates, pinch zooms (unchanged). Portrait: the stage grows into the space the
sheet does not use; the sheet scrolls past 58 % of the height. Actions fixed
at the bottom.

**Parts shop.** Slot tabs are one horizontal row with a hidden scrollbar;
part cards are compact rows (thumbnail left, name, note clamped to two lines,
price). All parts, compare and stock tools kept.

**Events.** Header = Back + title. Compact mode tabs. Portrait: the selected
course card is a large scenery card that takes the free height; the course
name appears once (on the card); stats are a four-tile strip; the minimap and
description share one row; Start race is pinned at the bottom. Landscape:
list on the left, scenery, stats and Start race on the right; at heights under
380 px the description hides and the minimap sits next to the stats. Native
horizontal scrollbars are hidden.

**Settings / Club log / Challenges.** Posters fit the viewport and scroll
inside; settings keep Back and Defaults in a sticky footer.

**Landscape panel.** Ultra uses a 300–420 px (40 vw) club panel instead of
46 vw, so the car stage gets more of the screen.

## Fullscreen and viewport

Works with or without the Fullscreen API: layout reads `--app-height` from
`visualViewport`, falls back to `100dvh`, and every edge bar adds the
safe-area insets. Entering or leaving fullscreen and rotating only re-run the
density pass and `resize()`.
