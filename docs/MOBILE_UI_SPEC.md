# Mobile UI Spec (V3.0, 2026-12-07)

> Superseded in part by Compact Mobile UI V4.0 (docs/COMPACT_UI_SPEC.md):
> density tokens, home/garage/events compaction, paint swatches, viewer
> toolbar and the Menu / Race HUD size settings.

Phone-first layout for the club menus and the race HUD. Desktop keeps its
existing look; phones get layouts of their own rather than a scaled desktop.
The reference mockups Yiso shared are layout and mood references only: no
currencies, energy, levels, shops or event systems that the game does not
have were added.

## Layouts

One DOM per page; CSS picks the layout from orientation and available height
(`src/mobileUI.css`).

| Layout | Media query | Shape |
| --- | --- | --- |
| Portrait | `(orientation: portrait) and (max-width: 900px)` | Top bar, 3D stage, scrolling sheet, fixed action bar or bottom navigation |
| Phone landscape | `(orientation: landscape) and (max-height: 540px)` | Compact club panel on the left (≈46 %), 3D stage on the right |
| Desktop | default | Club panel on the left (≈44 %, max 660 px), 3D stage on the right |

Club pages that show a car (home, garage, parts shop) are built by
`shell(kind)` in `src/main.ts`:

```
section.club-panel.shell.<kind>
  header.shell-top   title or back button, token chip, settings
  div.stage          3D viewer region (GarageViewer frames the car inside it)
  div.sheet          page content, scrolls on its own
  footer.actions     fixed actions (home: footer.bottom-nav)
```

The viewer reads the stage rectangle every frame, so the car is always framed
in whatever space the layout gives it. The WebGL renderer is created once and
only resized.

## Viewport handling

- `--app-height` is set from `visualViewport.height` on viewport resize,
  rotation and fullscreen changes (address bar and toolbar movement), with
  `100dvh` as the fallback.
- Safe-area insets (`env(safe-area-inset-*)`) pad every edge bar.
- `body` does not scroll; only `.sheet`, the events list and long posters do,
  with `overscroll-behavior: contain`.

## Design tokens

| Token | Value |
| --- | --- |
| `--cream` (paper) | `#F3E5C8` |
| `--ink` (club blue) | `#203247` |
| `--red` (racing red) | `#B83229` |
| `--gold` (champion gold) | `#F5BB40` |
| `--garage-green` | `#326B59` |
| `--tap` | 44px minimum touch target |
| `--gap` / `--radius` | 8px / 7px |

Selected states: red fill with a gold inner outline (tabs), gold fill
(toggles, course cards). Disabled: 55–62 % opacity.

## Pages

**Home.** Top bar: club mark, title, token chip, settings. Stage: current car
on the turntable with auto-rotate. Sheet: car card (name, class, top speed,
acceleration, handling, garage link), Quick race (gold CTA), recommended
course card. Bottom navigation: Home, Events, Garage, Club. Club holds the
log, challenges, controls and credits so the home screen has no duplicate
entries.

**Garage.** Car picker, then tabs: Stats (all real values), Paint (every
colour with price or owned state; tap previews on the car, confirm buys),
Parts (opens the parts shop with the same tabs). Fixed actions: buy/fit or
race, cancel preview, test drive. Back is in the top bar.

**Parts shop.** Group and slot tabs, part cards with thumbnails, stat
comparison, compare/stock tools in the sheet; confirm, cancel preview and
test drive in the action bar. Choosing a slot turns the camera to that part.

**Vehicle viewer.** One-finger drag rotates, two-finger pinch zooms, any
manual move stops auto-rotate. Buttons: front, side, rear, auto-rotate
(shows its state), zoom (hidden on touch), reset, lights, photo, showcase
(hides the panels so the car fills the screen).

**Events.** Portrait: mode tabs, a horizontal swipe list of large course
cards (photo, name, length), details (road map, length, elevation, laps,
personal best, description) and a pinned Start button. Landscape and
desktop: course list on the left, large preview and details on the right.
Course photos are HUD-free chase stills (`tools/course-cards.mjs`).

**Race.** First race start in portrait on a touch device shows the landscape
suggestion: Play in landscape (fullscreen + orientation lock, or a manual
rotate prompt where locking is unsupported), Keep playing in portrait, Do not
remind me again (`pmm.landscapeHint = off`). Portrait HUD: rank card scaled
to 82 %, minimap 92 px, speedometer under the pause button so the road ahead
stays clear. Touch pads: multi-touch, pointer capture, release on
`pointercancel`, `lostpointercapture`, blur, rotation and page hide;
long-press menus are suppressed. Touch always accelerates by itself
(2026-12-18, the throttle setting was removed); Brake slows and reverses.
