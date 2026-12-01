# Coding Standards

## General
Prefer clear, explicit code. Keep functions and modules focused. Use typed boundaries. Do not hide expected I/O failures. Avoid unnecessary dependencies. Keep user-facing messages actionable.

## Rust
Use `snake_case` for modules/functions and `PascalCase` for types. Keep Tauri handlers thin. Validate frontend paths in Rust. Return structured errors; avoid panics for expected failures. Avoid shell invocation. Test path containment, parsing, JSON validation, and conflicts.

## TypeScript/React
Use strict TypeScript. Components `PascalCase`, functions/variables `camelCase`, hooks `useX`. Avoid `any`; validate external data. Share command payload/result types. Keep persistence out of components. Use Zustand selectors. Clean up subscriptions.

## Graph
Separate model, layout, and PixiJS renderer. Use stable node IDs. Avoid rebuilding all display objects on unrelated React updates. Stop simulations on disposal. Distinguish hierarchy and wikilink edges.

## Styling
Use design tokens. Provide focus-visible styles and reduced motion. Avoid arbitrary colours and spacing values.

## Documentation
Update docs when behaviour changes. Add examples for non-obvious contracts and formats.
