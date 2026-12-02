# Design System

## Direction
Praesidium uses a restrained grey-and-black interface: quiet, precise, spacious, and technical. The graph provides visual interest; surrounding UI stays calm and readable.

## Tokens
```css
:root {
  --bg: #0a0a0b;
  --surface: #121214;
  --raised: #1a1a1d;
  --border: #26262a;
  --border-subtle: rgba(236, 236, 240, 0.08);
  --muted: #4a4a52;
  --grey: #8a8a93;
  --light: #c9c9d0;
  --text: #ececf0;
  --accent: #9db4ff;
  --positive: #5fb88a;
  --warning: #d4aa6a;
  --danger: #df7878;
  --glow: rgba(255,255,255,0.12);
}
```
Use background for app canvas, surface for panels, raised for cards/nodes, border/border-subtle for separators/idle edges, grey for secondary text, light for active emphasis, and accent only for selected/focus states. Muted semantic tokens (`--positive`, `--warning`, `--danger`) pair with explicit text/labels so watch health, warnings, and conflicts/errors never overload `--accent` or encode status by color alone. Maintain a 4px spacing scale, nested corner radii (`--radius-xs` 4px, `--radius-sm` 6px, `--radius-md` 8px, `--radius-lg` 12px), tabular numerals (`tabular-nums`), weights 400–500 in UI chrome, and the calm ease-out curve (`cubic-bezier(0.22, 1, 0.36, 1)`).

## Typography
Inter or Geist for UI, pending packaging validation. JetBrains Mono for code and optional technical note text. Keep a restrained scale and readable line lengths.

## Graph language
Root is the visual anchor; semester/group nodes are larger; subjects medium; notes smaller. Hierarchy and wikilink edges must look different. Selected nodes get a light outline and subtle glow. Hover emphasis should not make unrelated nodes unreadable.

## Surfaces
Use layered depth (`bg → surface → raised`), subtle borders, restrained radii, and minimal shadows. Avoid excessive blur, neon, gradients, or decorative noise that harms contrast.

## Motion
Motion communicates selection, navigation, and change. Let force layout settle; avoid perpetual motion. Camera moves are interruptible. New-node ripple is brief. Respect reduced-motion preferences.

## Accessibility
Maintain contrast and visible focus. Never encode status by colour alone. Provide keyboard alternatives to dragging. Avoid flashing and rapid pulses.

## Rule
New UI uses these tokens and patterns. Record any intentional design-system change.

## Related
`UI_UX_SPECIFICATION.md`, `FEATURE_SPECIFICATIONS.md`, `APP_FLOW.md`, `PERFORMANCE_BUDGET.md`.
