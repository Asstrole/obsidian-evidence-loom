# Contributing to Evidence Loom

Thank you for contributing to **Evidence Loom** (Asstrole Researcher Suite, Layer 3.5).

## Core Engineering Rules

1. **Zero external CLI / mobile compatibility:** `src/core/loom-core.js` must remain pure JavaScript (zero DOM, zero Node built-ins, zero bare `fetch(`, zero regex lookbehinds).
2. **Obsidian Store compliance:** Keep `0` hits for `innerHTML`, `outerHTML`, `!important`, `text-decoration`, `activeLeaf`, bare `fetch(`, native `.title =`, and `U+1F338` flower glyphs. Use `ownerDocument` / `activeDocument` for pop-out window safety.
3. **Design System:** Follow the Asstrole Researcher Suite Bento & Command Center visual standard (Copper-Terracotta `#fb923c` -> `#c2410c` accent, OLED `#05070a` dark default, true-color circular dots `●`).
4. **Verification:** Run `npm run build && npm test && npm run check` before opening a pull request.
