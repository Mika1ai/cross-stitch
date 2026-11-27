# Cross Stitch — current project state

Living document: **how the project works now** (features, data, UI, rendering).  
Not a changelog or dated journal — when behavior changes, **rewrite** the matching sections and remove stale text.  
Open tech debt lives in the section below; remove items when done.

---

## Working rules

1. The product is a cross-stitch helper.
2. Stack: Vue 3 + TypeScript + Vite + pnpm; state — Pinia; router — `vue-router`; backend — Supabase (Auth + Postgres + Storage).
3. UI primitives — own components in `src/components/ui/` (no external UI library).
4. Styles:
   - `src/styles/variables.css` — design tokens (`--border-width`, `--control-height`, `--opacity-ghost`, `--color-text-complete`, `--color-checker-*`, `--shadow-*`; UI colors in hex; dark / light overrides)
   - colors in the `scheme` store — always `#RRGGBBAA` (opaque colors end with `ff`)
   - `src/styles/reset.css` — reset
   - `src/styles/fonts.css` — `@font-face`
   - `src/styles/main.css` — entry, globals; on `body` — `-webkit-touch-callout: none` + `user-select: none` (exceptions: `input` / `textarea` / `[contenteditable]`)
   - feature styles — in `.vue` files; border thickness, focus `outline` and `outline-offset` — `var(--border-width)`
   - `:hover` UI styles — only in `@media (hover: hover) and (pointer: fine)` (Button / Radio / Checkbox / Toggle / ColorPicker / Input clear / Select / gallery-card); on touch, feedback via Button `:active`
   - native scrollbar in `main.css` (if anything still uses it): transparent track; size `--scrollbar-size`
   - modal scroll: `UiScrollY` — vertical only (`overflow-x: hidden`, `touch-action: pan-y`; avoids iOS horizontal rubber-band); native bar hidden (width 0), thin overlay thumb only while scrolling
5. Auto-import (`unplugin-vue-components`, `directoryAsNamespace`): `ui/Button.vue` → `<UiButton>`, `icons/palette.svg` → `<IconsPalette>` (vite-svg-loader, `fill="currentColor"`).
5a. `UiButton`: prop `color` — icon/border accent (hover + `aria-pressed`; when pressed, also `surface-hover` background); optional `onHold` / `@hold` — hold for `LONG_PRESS_MS` instead of click (click after hold does not bubble; without the prop the button behaves as before).
5b. `UiCheckbox`: prop `mark` — `'check'` (default) | `'cross'` (`close.svg` when checked).
5c. `UiColorPicker` (vue-color ChromePicker): `--vc-*` panel tokens map to our `--color-*`; font/radii/borders via `:deep`.
5d. `UiLoading` — animated cross (`src/components/ui/Loading.vue` + `assets/icons/loading.svg`); used in `App.vue` boot, gallery, scheme load.
5e. `UiSelect` — custom listbox (trigger + dropdown), styled like other controls; `options: { value, label }[]`, `v-model` string. Simple: opens down, click-outside / Esc to close; no flip/portal yet.
6. Scheme catalog and progress — Supabase (`schemes`, `user_progress`). Pipeline: **image → scheme** (palette/cells); runtime loads the scheme from the server.
7. UI icons — `src/assets/icons/`; fonts — `src/assets/fonts/` (Roboto). FA glyphs on canvas — `src/data/fa-icon-map.json` (local, not in Supabase): lookup `fas/far …` → unicode. **Temporary** until scheme symbol logic is reworked — not a silver bullet; the file will likely go away.
8. i18n: `vue-i18n`, locales `src/i18n/locales/{ru,en}.json`; `locale` / `darkTheme` / `markDoneOnSingleTap` — app-global in `user_settings` (store `userSettings`), not localStorage.
9. Secrets: `.env` from `.env.example` (`VITE_SUPABASE_*`).
10. Keep this file up to date; tech debt — “Technical debt”. Short agent guide — [`AGENTS.md`](AGENTS.md).
11. **English-only codebase and docs.** Cyrillic is allowed only in `src/i18n/locales/ru.json`. Enforce with `pnpm check:cyrillic` (CI + occasional manual runs; not in pre-commit).

---

## Structure

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Short rules for AI agents; details — this file |
| `src/App.vue` | `<RouterView />` + boot |
| `src/router/` | Routes and auth guards |
| `src/pages/` | Auth, gallery, scheme page |
| `src/components/SchemeViewer.vue` | Scheme canvas, gestures, LOD |
| `src/components/scheme-viewer/` | `constants`, `types`, `routes`, `color`, `geometry` |
| `src/components/PaletteTable.vue` | Palette table in the modal (long-press active, double-tap jump, progress, exclude) |
| `src/components/ui/Loading.vue` | Loading spinner (two crosses, enter/exit) |
| `src/stores/auth.ts` | Supabase session |
| `src/stores/scheme.ts` | Current template + done/settings; LS-first sync → `user_progress` |
| `src/stores/userSettings.ts` | App-global: locale / darkTheme / markDoneOnSingleTap → `user_settings` |
| `src/lib/feature-flags.ts` | Feature flags (`NAVIGATOR_ENABLED`, etc.) |
| `src/lib/user-settings.ts` | Fetch/upsert prefs + defaults/merge |
| `src/lib/progress-local.ts` | Keys/fingerprint/dirty localStorage for progress |
| `src/lib/supabase.ts` | Client + preview URL |
| `src/types/scheme.ts` | Scheme template types (`SchemeData` / `SchemePaletteEntry`) |
| `src/types/database.ts` | Supabase row types / `user_progress.settings` / `user_settings` |
| `src/data/fa-icon-map.json` | Temporary FA lookup for canvas; goes away when scheme symbols are reworked |

Dependencies: `vue`, `pinia`, `vue-router`, `vue-i18n`, `@supabase/supabase-js`, `vue-color`, `@fortawesome/fontawesome-free@5`.

---

## Auth and routes

Guest → `/sign-in`. After sign-in → `/gallery`. Scheme → `/schemes/:schemeId`.

| Path | Access |
| --- | --- |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/confirm-email` | guests |
| `/reset-password`, `/auth/callback` | callback / recovery |
| `/gallery`, `/schemes/:id` | authenticated |

Email+password, confirm email ON. Redirect URL: `/auth/callback`.

---

## Data (Supabase)

- **`schemes`**: slug, title, `preview_path` (source pixel image + gallery preview), width/height, palette, cells. Bucket `scheme-previews` (public read).
- **`user_progress`**: `(user_id, scheme_id)` unique — `done[]`, `settings` (colors/toolbar/hiddenCodes…), `last_done_index`. Lazy upsert when opening a scheme.
- **`user_settings`**: `user_id` PK — `prefs` jsonb (`locale`, `darkTheme`, `markDoneOnSingleTap`). One row per user; RLS own `user_id` only.
- The template is **not** copied per user. App-global prefs are **not** in `user_progress` and **not** in localStorage.
- **Image-first (future):** new schemes — from image to `palette`/`cells`. Gallery preview — Storage (`scheme-previews`); no in-product preview generation.

### `user_settings` (SQL for Dashboard)

```sql
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "user_settings_select_own" on public.user_settings
  for select using (auth.uid() = user_id);
create policy "user_settings_insert_own" on public.user_settings
  for insert with check (auth.uid() = user_id);
create policy "user_settings_update_own" on public.user_settings
  for update using (auth.uid() = user_id);
```

Default prefs: `locale: "ru"`, `darkTheme: true`, `markDoneOnSingleTap: false`.  
Guest — in-memory defaults only (neither server nor LS). After login: fetch → store; change in General → upsert.

### Progress sync (localStorage-first)

Draft always lives on device; server is a rare backup across sessions/devices (free-tier limits).

| Rule | Behavior |
| --- | --- |
| LS key | `cross-stitch.progress.{userId}.{schemeId}` — accounts on one PC stay separate |
| Progress edit | immediately to LS + `dirty` (done, settings, lastDoneIndex, toolbar…) |
| Auto to server | every **10 min**, only if `dirty` |
| Manual | no separate button; save via confirm (leave / conflict / sign out). Status bottom-right: “Saved…” / “Unsaved…” / “Saving…” |
| Conflict on open | local ≠ server → modal: keep device (push) / take server / decide later |
| Leave to gallery | if `dirty` → confirm: save / discard / cancel |
| Sign out | if user has dirty drafts → confirm + optional flush of all dirty |
| Tab | `visibilitychange` (hidden) → LS + save attempt; `beforeunload` if dirty |
| Cookies | not used for progress |

Code: `src/lib/progress-local.ts`, persist in `src/stores/scheme.ts`, UI — `SchemePage` / `GalleryPage` + `UiConfirmDialog`.

---

## Deploy (GitHub Pages)

- Site: `https://mika1ai.github.io/cross-stitch/`
- Workflow: [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) — `VITE_BASE=/cross-stitch/`, SPA `404.html`
- Locally `base` = `/` (no `VITE_BASE`)
- Secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

### PWA (test devices)

We test standalone PWA (Add to Home Screen) on:
- **iPhone 7** (iOS 15)
- **iPhone SE** (2nd generation)

- `public/manifest.webmanifest` — `display: standalone`, relative `start_url` / `scope` / icons (OK with `/cross-stitch/`)
- PNG: `public/icons/apple-touch-180.png`, `pwa-192.png`, `pwa-512.png`
- In `index.html`: apple-meta + `apple-touch-icon` + manifest link; viewport with `maximum-scale=1.0, user-scalable=no` (page pinch vs canvas); `apple-mobile-web-app-status-bar-style=default` so iOS paints a solid status-bar strip from `theme-color` (avoids the frosted `black` bar on recent iOS, and the bottom dead-band that `black-translucent` can leave). After changing this meta, re-add the Home Screen icon.
- On iPhone: Safari → Share → **Add to Home Screen** → open the icon (no Safari chrome)
- No Service Worker yet — not required for Add to Home Screen on iOS
- Gallery card preview: square via `padding-bottom: 100%` (not `aspect-ratio` — collapse fix on iPhone 7 / iOS 15)

---

## Scheme data

`schemes` row shape (types in `src/types/scheme.ts`):

```ts
{
  width: number
  height: number
  palette: { color, code, symbol, icon }[]
  cells: number[]  // palette indices, length width*height, row-major
}
```

- Template loads from the server by `id`; `(0,0)` is top-left.
- No separate `palette.json` — palette lives only inside the scheme.
- Store helpers: `threadAt(index)`, `coordsAt(index)`.

---

## Gallery

`/gallery`: scheme cards (Storage img + % progress). Equal card height per grid row (`li` + card `height: 100%`); title clamped to 2 lines. Click opens `/schemes/:id` (ensure progress). Header has settings only (`SchemeSettings` `scope="general"`). Loading spinner — centered under the header.

## Scheme screen

Scheme card fills `100svh` (with page padding); chrome **over** the canvas (`pointer-events` only on islands). After **3 s** idle it hides (opacity 0, still in layout). Shows again on canvas interaction (pointer/wheel); on touch a single tap is enough. On fine-pointer hover, island hit-targets stay active while hidden so moving the cursor over toolbar/nav areas reveals chrome (and keeps it while the pointer stays there). Stays visible while leave/conflict confirm is open. Scheme loading spinner — centered in `app-card`.

| Island | Position | Contents |
| --- | --- | --- |
| Top | one flex row no wrap (`space-between`): modes left, nav right; modes → column if they do not fit beside nav | palette/grid/navigator/compass/progress · settings + gallery |
| Sync | bottom-right | sync status only (no save button) |

**Sign out** — in **Settings → General** (visible when signed in; from gallery `scope="general"`, from scheme — full settings). Dirty confirm (save / discard / cancel) same as leave.

**Modes:**

| Button | Behavior |
| --- | --- |
| Palette | Modal with table; `aria-pressed` + `activeCodeColor` when a code is selected. Hold (`UiButton` `@hold`, `LONG_PRESS_MS`) with an active code clears `activeCode` without opening the modal |
| Grid | Toggle `showBlocks` (store, default off); color `gridColor` |
| Navigator | **Hidden from UI** until rework (`NAVIGATOR_ENABLED = false`); code and settings fields kept |
| Compass | Toggle `showCompass` (store); color `compassColor` |
| Progress | Toggle `showProgress` (persisted): on zoom out (> 32 cells along the short viewport side) done → `progressColor` in `colorCanvas`, crosses hidden; at large zoom — normal view. No separate auto flag |

Button accent/hold — see rule 5a; hold is used only on the palette button here.

---

## Palette

- Full-screen modal (`UiModal`: Teleport, Esc, scroll-lock, swipe-handle down).
- Search by code (`code.includes`, digits/hyphen pattern); overall progress over **all** codes (exclude does not affect it).
- Headerless table: symbol over color swatch | code | `done/total` (completed colors default to `100%`; click toggles view, percent floors, 100% only when fully done; local state, not persisted) | “Exclude” checkbox (`hiddenCodes`, `UiCheckbox` `mark="cross"`). Active code — row long-press (`LONG_PRESS_MS`, same as canvas; move > 8 px cancels) or Enter. Double-tap (`DBL_TAP_MS`) — set that code active, close the modal, zoom to the first unfinished cell of the code (row-major via `focusFirstUndoneForCode` / `pendingViewFocus`, same `focusCells` animation as compass). Count / exclude do not trigger jump. No CSS `subgrid` (iOS 15): `tbody`/`tr` → `display: contents`.
- Active row: cell (`td`) background — `activeCodeColor` with alpha `40` (~25%); because `tr` uses `display: contents`, background is on cells, not the row.
- Order: active code **first**, completed colors (`done >= total`) — **last**, rest as in the scheme / after search filter.
- Completed color: code and count text — `--color-text-complete` (solid hex ≈ text @ 35% on surface; no opacity / color-mix for iOS 15); swatch and checkbox stay full opacity.
- Hidden code: still counted in overall progress; already in `done` stay, but crosses/progress-bake are not drawn; canvas fill color remains.
- Rows span full table width (side `--space-4` is padding on first/last cell); dividers and active highlight also full width.
- `done` per color from the store (`doneCountByColor`).
- Long-pressing the active row again clears `activeCode`.
- Long-press a scheme cell (~1 s) — toggle that code in the palette; double-tap — toggle done (if compass is off).

---

## Scheme (Canvas)

`SchemeViewer`: one canvas; world units `BASE_CELL = 8` (logical px per cell).

### Gestures

- Pan with one finger / mouse.
- Pinch-zoom; wheel-zoom on desktop.
- “Done”: double-tap by default; if `markDoneOnSingleTap` — single tap (Settings → General, `user_settings.prefs`).
- Single tap → compass (when compass mode is on; then mark is not set).
- Long-press → pick color in the palette.
- Zoom: min ≈ `1.25` schemes along the constraining axis; max — `6` cells along the short viewport side (`MAX_ZOOM_CELLS_IN_VIEW`).
- Orientation rails (ghost, same style as `UiScrollY`): right and bottom show where the window sits on the canvas; visible during pan/zoom, fade after 750 ms. Not draggable.

### “Done”

- Set of cell indices in the store (`done`), `lastDoneIndex` for the navigator.
- Drawn only at zoom `<= DONE_MARKS_CELLS_IN_VIEW` (**32** cells on the short side): `doneVeilColor` fill + white cross (~75% of diagonal). Below that — **nothing** (no veil, no cross).
- Double-tap marks/unmarks only when crosses are visible (`canMarkDone`); long-press color pick is independent of zoom.
- Cross stroke width — shared `accentStrokeWidth()` (see below).

### Accent strokes

- One formula for frames, crosses, route lines/badges:  
  `accentStrokeWidth() = max(ACCENT_STROKE_CSS_PX / scale, ACCENT_STROKE_MIN)`  
  constants in `scheme-viewer/constants.ts` (CSS px **1.5**, min **0.35**).

### Active code

- Visible cells with `activeCode`: accent underlay @ **25%** alpha + **shared island perimeter** (only edges without a same-code neighbor; neighbor is by scheme, not viewport).
- Nav/compass endpoints: full cell frames (batched by style) + same 25% underlay; on the active cell the ring is shifted outward from the perimeter.

### Block grid

- Step `gridSize` (default 10), color `gridColor`; toggled by button, **no** LOD threshold.

### Fine cell dividers

- Cell borders, color `cellDividerColor` (alpha), visible range only, at `<= 16` cells on the short side.

### Symbols

- Roboto text or FA via temporary `fa-icon-map.json` (lookup by `palette.icon`); ink black/white by contrast with cell color after wash.
- At `<= 16` cells on the short side; ink cached per palette + wash string.

### Zoom-wash

- Toggle `softenColorsOnZoom` (default on), color `washColor`.
- Alpha: 0 at 32 cells on the short side → full alpha at max zoom (6 cells), linear. Finer than that — no wash.

### Focus-veil

- When navigator is active (has a route) or compass (has from/to): translucent `veilColor` over the whole viewport.
- Focus cells are **not** cut out or redrawn — they stay under the veil; only frames and routes sit on top.

### Navigator (hidden, awaiting rework)

Toolbar button and settings section gated by `NAVIGATOR_ENABLED` in `src/lib/feature-flags.ts`. Logic in `SchemeViewer` / store still present.

- From `lastDoneIndex` — nearest unfinished cell of the same color; L-path (vertical then horizontal), labels, arrow at target.
- Colors: `navigatorColor` / `navigatorSecondaryColor`.
- Unmarking the last cell clears the path; mode stays on.

### Compass

- Tap 1 and tap 2 — two cells, L-path between them.
- After tap 2 (and when enabling the mode if both points already exist) — smooth (`FOCUS_ANIMATION_MS`) zoom/pan: path bbox fits the central `FOCUS_WINDOW_RATIO` (80%) window on both axes and is centered; scale within normal clamp. Any pointer/wheel cancels the animation.
- While compass is on, tap does not mark done; after a path the next tap starts a new measurement.
- Colors: `compassColor` / `compassSecondaryColor`.
- Number badges on segments (compass and navigator) — centered on the segment; height = `ROUTE_LABEL_VIEW_RATIO` (10%) of the short viewport side, clamped: max = shortest segment length, min = `ROUTE_LABEL_MIN_CELLS` (0.75 cell). Font/padding/radius scale with height; all badges on a path share one size.

---

## Canvas layer order (bottom → top)

1. Viewport canvas background — from CSS `.scheme-viewer` (`--color-surface-hover`)
2. Scheme fill (`colorCanvas`)
3. Zoom-wash
4. Fine grid (`<= 16` cells)
5. Block grid (if on)
6. Symbols (`<= 16` cells)
7. Done: veil + cross (`<= 32` cells; finer — empty)
8. Focus-veil (navigator/compass)
9. Frames: 25% tint + stroke (active — island perimeter; nav/compass — rect)
10. Routes (line, arrow, digits)

---

## LOD and zoom clamp (quick ref)

All thresholds are in **cells along the short viewport side** (`N = min(viewW, viewH) / (BASE_CELL * scale)`), not pixels: same on any screen. Smaller `N` → larger zoom. Constants in `scheme-viewer/constants.ts`; scale from `N` — `scaleForCellsInView()` (`geometry.ts`).

| Cells on short side | What happens |
| --- | --- |
| **min** (`fit / 1.25`) | Zoom floor: ~1.25 schemes along the constraining axis |
| more than **32** | No done crosses, mark gesture off; no wash. If `showProgress` — progress bake (done → `progressColor`) |
| **32** (`DONE_MARKS_CELLS_IN_VIEW`) | Done crosses + veil; mark; **start** of zoom-wash (alpha → 0) |
| **32…6** | Wash ramps linearly with scale |
| **16** or fewer (`DETAIL_CELLS_IN_VIEW`) | Fine cell grid (`cellDivider`) + symbols/icons |
| **6** (`MAX_ZOOM_CELLS_IN_VIEW`) | Zoom ceiling; **peak** wash (full alpha from `washColor`) |

On iPhone (~375 px) 32 / 16 / 6 ≈ former 12 / 24 / 60 px per cell.

Open start: ~`fit * 0.98` (inside `[min, max]`).

**Independent of these thresholds:** block grid (`showBlocks`), active/nav/compass frames, routes, focus-veil, long-press code pick.

---

## Settings (`SchemeSettings`)

Prop `scope`: `all` (scheme) | `general` (gallery and other non-scheme — General only).

Outer panel with border; inside `UiScrollY`; sections separated by lines (not separate cards).

**General** (store `userSettings` → `user_settings.prefs`) — language (`UiSelect`); dark theme; “mark with a single tap”; **sign out** (if session). Default prefs: `ru` / dark / off. Available outside the scheme too.

**Display**

- Soften on zoom (toggle) + wash color (`washColor`, alpha)
- Veil color (`veilColor`, alpha)
- Done color (`doneVeilColor`, alpha)
- Divider color (`cellDividerColor`, alpha)

**Active cells** — `activeCodeColor` (alpha)

**Grid** — block size + `gridColor` (alpha)

**Navigator** — hidden until rework; color fields remain in settings.  
**Compass** — primary color with alpha; secondary (badges) — no alpha

**Progress** — `progressColor` (alpha); mode itself is the toolbar button (`showProgress`)

Bottom: **Reset to defaults** → `resetSettings()` (settings fields only; does not touch done / modes / compass points).

---

## `scheme` store (brief)

Field patches go through `updateStore(partial)` (toolbar, settings, compass).  
Separate logic actions: `toggleCell`, `toggleActiveCode`, `setCodeHidden`, `focusFirstUndoneForCode` (palette jump).

| Field | Meaning |
| --- | --- |
| `done` / `lastDoneIndex` | Done cells (last — navigator start) |
| `hiddenCodes` | Codes without crosses / progress-bake and without mark (Set does not clear `done`) |
| `compassFrom` / `compassTo` | Compass points (in `settings`, survive leaving the scheme) |
| `activeCode` / `activeCodeColor` | Thread selection + marker color |
| `pendingViewFocus` | One-shot cell for camera focus (palette double-tap → `SchemeViewer`) |
| `gridSize` / `gridColor` | Block grid |
| `cellDividerColor` | Fine dividers |
| `navigator*` / `compass*` | Route and badge colors |
| `softenColorsOnZoom` / `washColor` | Zoom-wash |
| `veilColor` | Focus-veil |
| `doneVeilColor` | Done-cell dimming |
| `showBlocks` / `showNavigator` / `showCompass` | Toolbar modes (grid / navigator / compass) |
| `showProgress` / `progressColor` | Progress mode (bake on zoom out) + done color |
| `doneCountByColor` | Palette progress |

Store `userSettings`: `locale`, `darkTheme`, `markDoneOnSingleTap` — see data section above.

---

## Technical debt

The project is generally healthy; no big rewrite needed. Hot spots and gaps to revisit later:

### Hot spots

- **`SchemeViewer.vue` (~1.4k lines)** — canvas draw, gestures, rails in one SFC. Helpers already live in `scheme-viewer/`, but draw + pointer are still inside. Worth splitting into modules/composables without behavior change.
- **`scheme.ts` (~760 lines)** — scheme UI state + sync / dirty / conflict / discard in one store. Dense but coherent; later split session UI from sync/draft with the same public API.

### Gaps (not breakages)

- **`fa-icon-map.json`** — temporary FA lookup on canvas; goes away when scheme symbols are reworked (see rules above).
- **Perf on weak devices** — ink cache (A) exists; if needed next: redraw symbols less often / separate layer (B), glyph atlas instead of `fillText` (C). Target context: iPhone 7 and pan/zoom at detail LOD (`<= 16` cells).
- **Navigator rework** — currently hidden (`NAVIGATOR_ENABLED = false` in `src/lib/feature-flags.ts`): no toolbar button or settings section; route/color code not deleted. Bring UI back after UX rework (currently considered raw).
- **TEMP gallery hide** — `TEMP_SCHEME_SLUGS_VISIBLE_ONLY_TO_USERS` in `feature-flags.ts` (+ filter in `listSchemesWithProgress`): hides `alien-vs-predator` from everyone except one allowlisted user (gallery only). **Delete soon** (hardcoded one-off, not a product feature).
- **TEMP iOS top blur fix** — `.ios-top-blur-fix` in `App.vue` (standalone-only fixed strip + `background-clip: text`). Experiment against frosted status bar on recent iOS; **delete if it does nothing**.

### Automated tests (Vitest)

Goal — protect **data and zoom logic**, not UI gestures or iOS PWA. Command: `pnpm test` (watch: `pnpm test:watch`). Files: `src/**/*.test.ts`.

**Gate:** Husky `pre-commit` runs `pnpm test` and `vue-tsc -b` — failing blocks the commit (escape hatch only `git commit --no-verify`). CI runs `pnpm test` and `pnpm check:cyrillic` before the Pages build.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Sync: `progress-local`, `mergeProgressSettings` | done |
| 2 | LOD/zoom: `geometry` (+ `focusCellsTarget`) | done |
| 3 | Routes: `buildRouteBetween`, `routeLabelHeight`, `buildNavRouteFromDone` | done |
| 4 | Color: `softWashFill`, `contrastInk` / `blendOver`, `paintSchemePixels` (progress bake) | done |
| 5 | Store sync: conflict / resolve / discard / flush (`scheme.test.ts`, mocked `schemes-api`) | done |
| 5b | `formatSyncDiffMessage`, `mergeUserSettingsPrefs` | done |
| later | Gesture E2E / Auth integration — **not** near-term scope | open |

Pure compass autofocus logic — `focusCellsTarget` in `geometry.ts`; pixel bake — `paintSchemePixels` in `color.ts` (canvas wrapper untested against DOM).

Not covered yet: pinch/pan/long-press in `SchemeViewer`, Vue UI snapshots, Auth/Supabase integration.

### Optional order (value / risk)

1. Navigator rework → turn `NAVIGATOR_ENABLED` back on.
2. Split draw/pointer out of `SchemeViewer`.
3. Split UI vs sync in the `scheme` store.
