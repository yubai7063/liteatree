# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

「点亮一棵树」: a one-season, invite-only platform. A buyer redeems a secret token, customises a 3D aurora Christmas tree (adapted from [aurora-noel](https://github.com/wdaaaa/aurora-noel), MIT), and publishes it at `{sub}.{domain}`. Everything runs on one Hong Kong server. Launch target is 2026-12-15; the service shuts down around the end of February 2027, and all data is destroyed then.

All decisions below were approved by the user. Treat them as binding; raise a conflict with the user rather than quietly working around it.

- `docs/ARCHITECTURE.md`: the system design. Read the matching section before building any part of it: routing, auth/token, quotas, password protection, `TreeConfig` schema, renderer refactor, export bundle, shutdown flow, DB schema, repo layout, milestones (P0–P4).
- `PRODUCT.md`: users, scope and constraints.
- `DESIGN.md` + `.impeccable/design.json`: the visual design system (tokens, components, rules). UI work follows them.
- `design/mockups/`: the approved mockups (`landing.html`, `console.html`, `ops.html`, `auth.html` for login/activation/token reset/ops login, `viewer-states.html` for the viewer's password, not-found, unpublished, taken-down and intro screens), plus shared `assets/tokens.css`. Implementations match these. `auth.html` and `viewer-states.html` switch screens with the dashed "设计稿" bar or `?view=name[:state]` (over HTTP); that bar is mockup-only.

## State

P0 (ARCHITECTURE §15) is built: pnpm monorepo, `packages/config` (TreeConfig zod schema, defaults, `resolveConfig`), `packages/renderer` (aurora-noel driven by one config; see its `UPSTREAM.md`), `apps/viewer`. P1 renderer work is built: the four themes (sky types, terrains, needles, toppers, garlands), live `apply()` updates, and the console preview protocol (ARCHITECTURE §9). P1 is done; next is **P2**, the server. Its API route list is ARCHITECTURE §16 (approved 2026-12-09), including the sensitive-word policy: block on hit, no review queue.

## Commands

- `npm i -g pnpm@9` once (Node 26 ships without corepack), then `pnpm install`.
- `pnpm test` (vitest), `pnpm typecheck`, `pnpm build`.
- `pnpm dev:viewer` → http://127.0.0.1:5173/. Without `window.__TREE__` the viewer loads `apps/viewer/public/fixtures/{name}.json` via `?fixture=name` (default `default`). Add `?lite` for the low-end path.
- Fixtures exist for each theme (`?fixture=starry-night` …). `?preview` skips the intro, as in the console iframe; `/dev/preview.html` is a dev-only harness that drives it with `postMessage`.
- Workspace packages are consumed as source (`exports` point at `src/`); there is no per-package build step.

## Conventions

- **Two "design" docs, two names.** Root `DESIGN.md` is the *visual* system, owned by the impeccable skill, which reads and overwrites any file named `DESIGN.md`. Architecture lives in `docs/ARCHITECTURE.md`. Keep that split; never create another `DESIGN.md`.
- **Chinese user-facing copy.** All UI text is Simplified Chinese. Code, identifiers and commit messages are in English. Talk to the user in Chinese.
- **Viewer pages stay clean.** `{sub}` pages carry no platform branding or links. Brand links appear only in the console and on the landing page.
- **One config schema.** `TreeConfig` is one zod schema in `packages/config`, shared by renderer, console and server. Values merge in the order defaults → theme preset → user overrides.
- **Nothing is invented.** No fake testimonials, user counts or prices anywhere in the UI (PRODUCT.md, Evidence on Hand).
- **Confirm before building.** Settle a plan or mockup with the user before building a new surface or feature, and commit at each approved milestone.

## Tooling gotchas

- `.claude/skills` is a symlink to `.agents/skills`. Skills are vendored from GitHub and pinned in `skills-lock.json`.
- **impeccable needs a browser.** This machine has no Chrome. Prefix `shot` / `first-viewport` commands with `IMPECCABLE_BROWSER="/Applications/ego lite.app/Contents/MacOS/ego lite"`.
- **Mockup query params need HTTP.** Deep links like `console.html?tab=site` and `ops.html?view=tokens` only work over HTTP: run `python3 -m http.server 4792 --bind 127.0.0.1` inside `design/mockups/`.
- **Icon sprite is inlined.** Each mockup HTML contains a copy of `assets/icons.svg` (lucide, generated from `lucide-react`'s icon nodes). When you add an icon, regenerate the sprite and update the inline copies. Production code should use `lucide-react` directly.
- **Rasters need provenance.** Every raster under `design/` carries its source via `impeccable embed-prompt`. Run `impeccable embed-prompt --scan design/mockups/assets` after adding images.
- **aurora-noel quirks.** It needs Node 22.12+. The viewer's `predev` / `prebuild` runs `scripts/copy-hands.mjs` to copy MediaPipe assets into `apps/viewer/public/mediapipe/` (gitignored).
