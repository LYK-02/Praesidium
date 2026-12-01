# Praesidium — Brand & Icon Guidelines

> Concise visual identity reference aligned with [DESIGN_SYSTEM.md](../../docs/design/DESIGN_SYSTEM.md) (`D-006`).

## 1. Mark & Rationale
- **Concept:** **Bastion P** — an architectural, 45°-chamfered `P` with an open lower portal reflecting Praesidium's core promise: keeping your Markdown notes and knowledge graph protected, local-first, and portable on disk.
- **Versions:**
  - Horizontal primary lockup: `lockups/praesidium-logo-horizontal-{dark,light,black,white}.svg`
  - Stacked lockup (Welcome / About): `lockups/praesidium-logo-stacked-{dark,light}.svg`
  - Standalone symbol: `symbol/praesidium-symbol{,-light,-black,-white,-mono-9db4ff,-square,-favicon}.svg`
  - Wordmark only: `lockups/praesidium-wordmark-{dark,light}.svg`
  - Desktop app icon: `symbol/praesidium-app-icon.svg` (squircle) and `symbol/praesidium-app-icon-square.svg`, plus raster exports in `icons/`.
  - UI companion glyphs (`24×24`, `currentColor`): `elements/{node-root,node-semester,node-subject,node-note,wikilink-edge}.svg` and `elements/empty-workspace.svg` (`96×96`).

## 2. Clear Space & Optical Variants
- **Clear space:** Maintain a minimum clear zone of **1 × `s`** on every side, where `s` equals the Bastion P vertical stem width (`52 / 256` of symbol height).
- **Dark-surface optical cut:** Reversed light-on-dark masters (`-light`, `-white`, `-dark`, `-app-icon`) use strokes thinned by `~3%` (`1.5` units on the `256` grid) to counteract visual bloom on `#0a0a0b` and `#121214` surfaces.

## 3. Minimum Size
| Version | Screen minimum | Use |
|---|---|---|
| Horizontal lockup | `120 px` wide | Welcome screen, About dialog |
| Stacked lockup | `96 px` wide | Empty workspace, splash / README |
| Symbol / favicon | `16 px` (`praesidium-symbol-favicon.svg` / `favicon-16.png`) | Window icon, browser/webview favicon |
| App icon | `32 px` (`icons/32x32.png` .. `icon-1024.png`) | Linux desktop dock, AppImage, `.deb` |

## 4. Colour Tokens (from `DESIGN_SYSTEM.md`)
| Token | HEX | RGB | Use |
|---|---|---|---|
| `--bg` | `#0a0a0b` | `10 10 11` | App canvas background; primary ink on light surfaces |
| `--surface` | `#121214` | `18 18 20` | Panel surface; app icon tile fill |
| `--border` | `#26262a` | `38 38 42` | App icon inner rim (`6px` on `256` tile); UI glyph outlines |
| `--grey` | `#8a8a93` | `138 138 147` | Secondary UI element accents |
| `--text` | `#ececf0` | `236 236 240` | Reversed logo & wordmark on dark surfaces |
| `--accent` | `#9db4ff` | `157 180 255` | Focus/active symbol variant (`-mono-9db4ff`) and empty-state root node |

**Approved pairs:** `#ececf0` mark on `#0a0a0b` or `#121214` · `#0a0a0b` mark on `#ffffff` · `#ffffff` on `#000000` · `#000000` on `#ffffff` · `#9db4ff` sparingly for focus/selected states.

## 5. Typography
- Wordmark letterforms (`PRAESIDIUM`) are custom-outlined geometric sans paths (`60°` / `75°` diagonals, optical horizontal thinning, zero `<text>` dependency).
- App UI typography follows `DESIGN_SYSTEM.md` (`Inter` / `Geist` for UI, `JetBrains Mono` for code/paths).

## 6. Don'ts
Do not stretch or squash · do not recolour outside `DESIGN_SYSTEM.md` tokens · do not rotate · do not add blur, neon glow, drop shadows, or gradients · do not rearrange or resize lockup parts · do not recreate the wordmark by typing live text.
