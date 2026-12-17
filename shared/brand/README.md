# Keystone's logo and icons

Keystone's own logo, as the company issued it for Keystone: the APG phoenix in a glowing gold ring, with the icons of
the systems Keystone connects around it, on its own dark olive ground (`#2a2905`). It is a square tile, edge to edge,
and is used as issued: never recoloured or redrawn, only resized and placed for each platform. Where it shows as a tile
(the sidebar, Windows, macOS, the browser), its corners are rounded (22% of its side), like every other APG system's
icon; only the plain ground at the corners goes. It heads the app's sidebar at 32 px, beside the name. The APG
phoenix itself (`shared/logo.png`) stays the company's logo on Home and the ID card; the printed documents carry the
full APG logo, the phoenix with its wordmark, made for paper (`logo-paper.png`).

| File | What it is | Used for |
|---|---|---|
| `apg-logo-horizontal.png` | The APG logo, the phoenix beside "ALPHA PREMIER GROUP", for black backgrounds (3520 px, from the website's `public/assets/images/logo-horizontal-transparent.png`) | The source of `logo-paper.png` |
| `logo-paper.png` | The same logo for white paper, 360 px tall: the wordmark black instead of white, and the phoenix one solid gold so its highlights don't vanish; `python3 scripts/brand/derive-paper-logo.py` writes it | The letterhead of every printed document (`npm run sync` copies it to `@keystone/ui/logo-paper.png`) |
| `keystone-logo.png` | The logo as issued (1932 px; the company's WebP decoded pixel for pixel) | The source of everything below |
| `keystone-mark.png` | The logo as a rounded tile: it has no separate mark | Documents, slides |
| `keystone-mark-ui.png` | The rounded tile, 160 px | The app's sidebar and sign-in (`npm run sync` copies it to `@keystone/ui/keystone-mark.png`) |
| `icon-app.png` | The rounded tile at 1024 px | Windows, Linux, the browser preview |
| `icon-macos.png` | The rounded tile at 824 px on Apple's 1024 grid, a 100 px margin | macOS (`icon.icns`) |
| `icon-ios.png` | The logo, full bleed and opaque | iOS, which rounds its own corners |
| `icon-android-fg.png` | The whole logo inside the adaptive-icon safe zone (476 px) | Android, on the logo's own `#2a2905` |
| `icon-maskable.png` | The whole logo inside the web's maskable safe zone (576 px), on its own `#2a2905` | The web app's icon on Android, which cuts it to its own shape (docs/adr/0047) |
| `icons.json` | The `tauri icon` manifest | `npm run icons` |

## Changing the logo

1. Replace `keystone-logo.png` with the new artwork, square, at least 1024 px.
2. Write the sources above from it:
   - Gold line art on black (a mark to lift off its ground): `python3 scripts/brand/derive-icons.py` (needs Pillow)
     cuts the gold out onto transparency and places it on APG's tile.
   - A finished tile, like the current logo: use it as it is, only resized, rounded and placed as the table says. The cut-out
     script would drop its white and dark details and its ground, so it is not used for one.
3. `npm run sync` copies the sidebar mark into `@keystone/ui`; `npm run icons` builds every platform's icons:
   - `apps/keystone/src-tauri/icons/`: `icon.icns` (macOS), `icon.ico` and the Store tiles (Windows), the PNG sizes
     (Linux), and `ios/` and `android/`, ready for a mobile build.
   - `apps/keystone/public/`: the web app's favicon, Apple touch icon and manifest icons, maskable ones included.
4. Look at the 16 and 32 px icons before committing; small sizes are where a logo stops reading.
