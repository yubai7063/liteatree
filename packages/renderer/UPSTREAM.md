# Upstream: aurora-noel

- Source: https://github.com/wdaaaa/aurora-noel (MIT, see `LICENSE`)
- Imported at commit `4db1dd0a7652f74c269f4db8ba0ed29f7003b920` (2026-11-26)

## Where the upstream files went

| Upstream | Here |
|---|---|
| `src/scene.js`, `sky.js`, `tree.js`, `gallery.js`, `random.js` | `packages/renderer/src/` |
| `src/data.js` `defaultPhotos()` | `packages/renderer/src/placeholders.js` (`placeholderPhotos`) |
| `src/data.js` `dateCountdown()` | `apps/viewer/src/countdown.js` (adds ISO targets) |
| `hand.jsx`, `hand-gesture.js`, `sound.js`, `styles.css` | `apps/viewer/src/` (`src/intro.jsx` was ported too and removed on 2026-12-18) |
| `src/main.jsx` | rewritten as `apps/viewer/src/main.jsx` |
| `public/fonts`, `public/audio`, `public/favicon.png`, `scripts/copy-hands.mjs` | `apps/viewer/` |

Dropped (ARCHITECTURE §9): `share.js`, `?gift` links, Netlify/Cloudflare functions, IndexedDB/localStorage, the settings panel, the 「定制祝福」 form, and the Aurora Noël brand mark (viewer pages carry no branding).

## Changes so far (P0)

- `scene.js`: `createWorld(el, config, options)` takes a resolved `TreeConfig`; adds `world.apply(config)`. Fog, bloom strength, snow amount, tree/decor counts and colours, and gallery photos come from the config. Lite mode scales counts to the upstream `?lite` budget.
- `sound.js`: no external default track; the bundled *Silent Night · Music Box* is the `default` track.
- `intro.jsx`: removed (2026-12-18). The viewer opens on a black password gate (`gate.jsx`) and the renderer's own opening (`opening.js`: topper sketch → 星光漂浮 → tree).

## Changes in P1

- `sky.js`: the shader takes its colours from `sky.colors` (stored as raw shader values ×255, so defaults are exact) and switches between `aurora` / `starfield` (milky band) / `gradient` (horizon glow) with uniforms, so sky changes apply live. Star density drives the star cutoffs.
- `terrain.js` (new, split from `sky.js` `drawTerrain`): painters for `mountains` (upstream), `forest`, `town`, `none`, all sharing the snowfield. Secondary shades derive from `terrain.palette` by upstream ratios. Repainted only when type or palette changes.
- `tree.js`: needle palettes (`spruce` upstream, `frost`, `emerald`), garland styles (`warm` upstream, `candy`, `ice`) recoloured in place, toppers (`star` upstream, `snowflake`, `heart`) rebuilt on change.
- `scene.js`: the cool hemisphere and key lights follow the star tint (now `sky.stars.color`).

Still hard-coded: warm key / rim lights, ground glow, ornament secondary colours (cranberry, ivory, glass), gallery frame materials, the moon's size and position.

## Sky layers (2026-12-09)

- `sky.js`: the three sky modes became four layers that add up in one shader: stars (density, brightness, size, colour, optional per-star random twinkle with a rate), aurora (intensity, height), milky way (intensity, tilt; a coloured haze, a core with a dark rift and dust, drawn from `milkyWay.colors`) and horizon glow (intensity, height; three colours). Sliders map to shader values through piecewise-linear knots that put the upstream values at the default slider positions.
- The milky way of P1 only added `starColor × 0.16` and never read its three colours (`sky.colors[2..4]` fed the aurora curtains and the glow only), so the console's 「银河颜色」 had no effect, and the faint band was crushed by the shader's `pow(c, 2.45)` and the ACES toe. It now uses its own colours at a visible strength.
- The moon is a lit sphere whose sun direction follows `moonPhase()` from `@tree/config/moon` (the upstream moon was a fixed crescent). `moon.enabled` hides it.
- `scene.js`: the cool lights follow `sky.stars.color`.

## Burst ball and stardust mix (2026-12-10)

- Burst (hold to bloom) and star-float: upstream scattered the stardust over a flattened 22 × 12.9 × 13 ellipsoid that `scene.js` squeezed further on narrow screens (`burstWidth`), a flat disc on desktop and a tall sliver on phones. Ported from aurora-noel b98beb8 / adead90: a `sphere` attribute holds an offset in a ball centred on the tree (`burstCenterY`); about 68% of the particles form a dense core (radius `burstCore`), the rest a sparse outer shell out to `burstRadius`. `scene.js` sizes both from the camera distance and the visible half extents (`sizeBurst()`), after `resize()` has settled the portrait fit and view offset, and again when zooming changes the distance; with `portraitFit` in place phones use aurora-noel's factors too. `tree.burstSize` scales both by 0.9..1.8, then the core is capped to the free band (portrait) or the screen height so it stays clear of the heading, countdown and dock. Burst brightness gain 1.38 → 0.62 and point growth 3.8 + 5.1·s² → 1.6 + 3·s², so the denser ball keeps its colours. Baubles and boxes burst into the ball's middle layer; photos do not burst.
- The old ellipsoid (`introTarget`) still seeds the intro vortex (particle `drift`, ornaments' swirl), which now only replays when `tree.assemble` is switched on live or `options.opening` is false; pages open with `opening.js`. Ornaments also use it as the direction they fly in from.
- Stardust mix: the primary now has a switch and brightness like the accent. Warm white and pale blue keep a fixed 20%; `tree.colorMix` splits the coloured 80% between the primary and the accent (`stardustShares` in `@tree/config/stardust`).

## 星光漂浮 button (2026-12-13)

Upstream's float mode (`setMode('float')`) shrank the whole tree body to nothing and pushed the stardust 76% of the way out, a different animation from the hold-to-bloom burst. The button now holds the same burst as a mouse, touch or hand hold (`spread` → 1 in `scene.js`) until it is switched back, so entering and leaving match a hold and a release. The only difference is the trunk: a smoothed `floating` weight dissolves it with the foliage. Auto-rotation no longer pauses in float mode, and the galaxy theme's float-only effects (disc spread, hidden topper) are gone with it. The status chip still reports `burst` only for an actual hold.

## Fonts

Upstream named DM Sans first in the viewer's font stack but never shipped it, so browsers fell back to system fonts. `apps/viewer/public/fonts/dm-sans.woff2` is now bundled (Latin subset, variable weight, from `@fontsource-variable/dm-sans` 5.3.1, OFL; licence in `OFL-DM-Sans.txt`) and is the viewer's default face. CJK text still uses the system fonts. `noto-serif-headline.woff2` came from upstream and is not referenced.

## Gallery photo fixes (2026-12-10)

Ported from the aurora-noel fork's fixes (1da31ff, 8892df4, cdbe55c):

- `gallery.js` hover: hits land on an invisible plane on each card's group (not the thin frame box on the flipping pivot), and the mouse keeps its hover while the pointer stays within the card's original on-screen footprint (×1.1) or on the enlarged card, with a 0.15 s grace after leaving. The hovered card used to fly and flip out from under the pointer, drop the hover after 0.18 s, fly back and get hit again, so it flickered. Hand and touch paths are unchanged.
- `gallery.js` preview: `previewSpot()` places the enlarged card from the real frustum and canvas size with a 7% margin; desktop keeps the upstream spot and size unless it does not fit. Portrait phones (`<760px`, aspect `<0.9`) centre it in the band between the heading copy and the dock, at most 70% of the screen width. The spot is recomputed every frame and each card blends to it by a `focus` value, so it no longer trails the turning tree. The band comes from the viewer through `createWorld`'s `layout` option.
- `scene.js` portrait framing, ported from the fork's ec2b5fa: portrait phones (`<760px`, aspect `<0.9`) place the camera along the upstream view direction `(0, 2.71, 42)` at the nearest distance (binary search over 8–140) where the tree outline (topper tip `(0, 9.1, 0)`, gift pile front `(0, -5.95, 6.6)`, sides `(±5.8, -5.95, 0)`) fits the same `layout()` band shrunk by 12 px at the top and 10 px at the bottom and 98% of the width, then centre it there with a vertical view offset. Upstream used a fixed `h × 0.095` offset whatever the text and dock positions were, so the tree sat high with an empty strip above the dock. Below a band of 30% of the height, desktop and landscape keep the upstream framing. After the user drags or zooms, resizes only move the offset. fov and tree scale are unchanged.
