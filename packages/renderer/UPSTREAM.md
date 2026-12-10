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
- `scene.js`: the cool hemisphere and key lights follow the star tint (now `sky.stars.color`).

Still hard-coded: warm key / rim lights, ground glow, ornament secondary colours (cranberry, ivory, glass), gallery frame materials, the moon's size and position.

## Sky layers (2026-12-09)

- `sky.js`: the three sky modes became four layers that add up in one shader: stars (density, brightness, size, colour, optional per-star random twinkle with a rate), aurora (intensity, height), milky way (intensity, tilt; a coloured haze, a core with a dark rift and dust, drawn from `milkyWay.colors`) and horizon glow (intensity, height; three colours). Sliders map to shader values through piecewise-linear knots that put the upstream values at the default slider positions.
- The milky way of P1 only added `starColor × 0.16` and never read its three colours (`sky.colors[2..4]` fed the aurora curtains and the glow only), so the console's 「银河颜色」 had no effect, and the faint band was crushed by the shader's `pow(c, 2.45)` and the ACES toe. It now uses its own colours at a visible strength.
- The moon is a lit sphere whose sun direction follows `moonPhase()` from `@tree/config/moon` (the upstream moon was a fixed crescent). `moon.enabled` hides it.
- `scene.js`: the cool lights follow `sky.stars.color`.

## Burst ball and stardust mix (2026-12-10)

- Burst (hold to bloom) and star-float: upstream scattered the stardust over a flattened 22 × 12.9 × 13 ellipsoid that `scene.js` squeezed further on narrow screens (`burstWidth`), a flat disc on desktop and a tall sliver on phones. Ported from aurora-noel b98beb8 / adead90: a `sphere` attribute holds an offset in a ball centred on the tree (`burstCenterY`); about 68% of the particles form a dense core (radius `burstCore`), the rest a sparse outer shell out to `burstRadius`. `scene.js` sizes both from the camera distance and the visible half extents in `resize()`; phones use their own factors because the viewer frames the tree high under the message (no `portraitFit` here). Burst brightness gain 1.38 → 0.62 and point growth 3.8 + 5.1·s² → 1.6 + 3·s², so the denser ball keeps its colours. Baubles and boxes burst into the ball's middle layer; photos do not burst.
- The old ellipsoid (`introTarget`) still seeds the intro vortex (particle `drift`, ornaments' swirl), so the opening is unchanged.
- Stardust mix: the primary now has a switch, share and brightness like the accent (`stardustShares` in `@tree/config/stardust`).

## Fonts

Upstream named DM Sans first in the viewer's font stack but never shipped it, so browsers fell back to system fonts. `apps/viewer/public/fonts/dm-sans.woff2` is now bundled (Latin subset, variable weight, from `@fontsource-variable/dm-sans` 5.3.1, OFL; licence in `OFL-DM-Sans.txt`) and is the viewer's default face. CJK text still uses the system fonts. `noto-serif-headline.woff2` came from upstream and is not referenced.
