# AGENTS.md

Cross-stitch helper app. Vue 3 + TypeScript + Vite + pnpm, Pinia, vue-router, vue-i18n, Supabase (Auth + Postgres + Storage). Deploy — GitHub Pages as a PWA (no Service Worker).

**Full project description — [`PROJECT.md`](PROJECT.md).** Read the relevant section before changing that area (canvas/LOD, progress sync, settings, palette).

## Commands

- `pnpm dev` — dev server
- `pnpm build` — `vue-tsc -b && vite build`; run after changes as a type check
- `pnpm test` — Vitest (`src/**/*.test.ts`); run after sync/LOD/route changes
- `pnpm check:cyrillic` — fail if Cyrillic appears outside `src/i18n/locales/ru.json` (manual / CI; not in pre-commit)
- Pre-commit (Husky): `pnpm test` + `vue-tsc -b` — commit blocked while red
- Test coverage plan — “Automated tests” in `PROJECT.md`

## Conventions

- **English-only codebase and docs.** Cyrillic is allowed only in `src/i18n/locales/ru.json` (user-facing Russian UI strings).
- UI primitives — own components in `src/components/ui/`; do not add external UI libraries. Auto-import: `ui/Button.vue` → `<UiButton>`, `icons/x.svg` → `<IconsX>`.
- Feature styles — in `.vue` files; tokens — `src/styles/variables.css`. Borders/outline — `var(--border-width)`.
- `:hover` — only inside `@media (hover: hover) and (pointer: fine)`.
- Colors in the `scheme` store — always `#RRGGBBAA`.
- Any UI text — via i18n; keys in both `src/i18n/locales/{ru,en}.json`.
- App-global prefs (`locale`, `darkTheme`, `markDoneOnSingleTap`) — only `user_settings` on the server, not localStorage.
- Scheme progress — localStorage-first (`src/lib/progress-local.ts`, `src/stores/scheme.ts`): edit → LS + `dirty`, server every 10 min / on leave. Do not break this flow.
- LOD thresholds — in `src/components/scheme-viewer/constants.ts`; do not hardcode numbers.
- Feature flags — `src/lib/feature-flags.ts` (navigator hidden: `NAVIGATOR_ENABLED = false`).
- Target devices — iPhone 7 (iOS 15) and iPhone SE 2: avoid CSS without iOS 15 support (`subgrid`, problematic `aspect-ratio`).
- Secrets — `.env` (from `.env.example`); do not commit.

## Documentation

- After behavior changes, update the matching section in `PROJECT.md` (rewrite; do not append a changelog).
- Tech debt — “Technical debt” section in `PROJECT.md`.
