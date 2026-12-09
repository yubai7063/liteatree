# Upstream: aurora-noel

- Source: https://github.com/wdaaaa/aurora-noel (MIT, see `LICENSE`)
- Imported at commit `4db1dd0a7652f74c269f4db8ba0ed29f7003b920` (2026-11-26)

## Where the upstream files went

| Upstream | Here |
|---|---|
| `src/scene.js`, `sky.js`, `tree.js`, `gallery.js`, `random.js` | `packages/renderer/src/` |
| `src/data.js` `defaultPhotos()` | `packages/renderer/src/placeholders.js` (`placeholderPhotos`) |
| `src/data.js` `dateCountdown()` | `apps/viewer/src/countdown.js` (adds ISO targets) |
| `src/intro.jsx`, `hand.jsx`, `hand-gesture.js`, `sound.js`, `styles.css` | `apps/viewer/src/` |
| `src/main.jsx` | rewritten as `apps/viewer/src/main.jsx` |
| `public/fonts`, `public/audio`, `public/favicon.png`, `scripts/copy-hands.mjs` | `apps/viewer/` |

Dropped (ARCHITECTURE §9): `share.js`, `?gift` links, Netlify/Cloudflare functions, IndexedDB/localStorage, the settings panel, the 「定制祝福」 form, and the Aurora Noël brand mark (viewer pages carry no branding).

## Changes so far (P0)

- `scene.js`: `createWorld(el, config, options)` takes a resolved `TreeConfig`; adds `world.apply(config)`. Fog, bloom strength, snow amount, tree/decor counts and colours, and gallery photos come from the config. Lite mode scales counts to the upstream `?lite` budget.
- `sound.js`: no external default track; the bundled *Silent Night · Music Box* is the `default` track.
- `intro.jsx`: title and enter prompt come from `config.text`; brand mark removed.

## Changes in P1

- `sky.js`: the shader takes its colours from `sky.colors` (stored as raw shader values ×255, so defaults are exact) and switches between `aurora` / `starfield` (milky band) / `gradient` (horizon glow) with uniforms, so sky changes apply live. Star density drives the star cutoffs.
- `terrain.js` (new, split from `sky.js` `drawTerrain`): painters for `mountains` (upstream), `forest`, `town`, `none`, all sharing the snowfield. Secondary shades derive from `terrain.palette` by upstream ratios. Repainted only when type or palette changes.
- `tree.js`: needle palettes (`spruce` upstream, `frost`, `emerald`), garland styles (`warm` upstream, `candy`, `ice`) recoloured in place, toppers (`star` upstream, `snowflake`, `heart`) rebuilt on change.
- `scene.js`: the cool hemisphere and key lights follow `sky.colors[5]` (star tint).

Still hard-coded: warm key / rim lights, ground glow, ornament secondary colours (cranberry, ivory, glass), gallery frame materials, the moon.

## Fonts

Upstream named DM Sans first in the viewer's font stack but never shipped it, so browsers fell back to system fonts. `apps/viewer/public/fonts/dm-sans.woff2` is now bundled (Latin subset, variable weight, from `@fontsource-variable/dm-sans` 5.3.1, OFL; licence in `OFL-DM-Sans.txt`) and is the viewer's default face. CJK text still uses the system fonts. `noto-serif-headline.woff2` came from upstream and is not referenced.
