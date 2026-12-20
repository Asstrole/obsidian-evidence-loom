# Changelog

## 1.0.2 (2026-12-20)

- **Root Theme Background Specificity Fix (`styles.css`):** Raised selector specificity to `.workspace-leaf-content .view-content.el-cc-root` (including `.is-oled-mode` and `.is-light-mode`, with zero `!important`) so toggling between Obsidian native, OLED `#05070a`, and Light `#f8fafc` updates the root workspace background instead of being overridden by Obsidian's `.view-content` rule.

## 1.0.1 (2026-12-20)

- **Native Obsidian Theme Consistency:** Switched default `themeMode` from `"oled"` to `"follow"` using Obsidian's native neutral theme variables (`var(--background-primary)`, `var(--background-secondary)`, `var(--background-modifier-border)`, `var(--text-normal)`) so Evidence Loom matches Command Center and sibling Obsidian plugins. Preserved optional OLED `#05070a` (`.is-oled-mode`) and Light mode via the header toggle.
- **Live Layer 4 Gate Fix:** Added direct `app.plugins.getPlugin("citation-provenance")` fallback when a legacy registry clones a subset of fields without `auditActiveDraft`, eliminating the false `WARN | Layer 4 offline` verdict.
- **Heatmap Overflow Fix:** Added `overflow-x: auto; max-width: 100%;` on `.el-cc-table-wrap` so Slot `9` never clips on narrow split panes.

## 1.0.0 (2026-12-20)

- Initial public release of **Evidence Loom** (Layer 3.5 of the Asstrole Researcher Suite).
- Added pure-JS zero-DOM core engine (`src/core/loom-core.js`):
  - Outline management and quote / Dialectical Pair / Constellation bridge assignment (`§2.1`–`§2.5` starter outline).
  - Pre-drafting epistemic meters: Shannon & Inverse Simpson `N_eff` author/lab diversity, stance ratio with echo-chamber alert, recency buckets + median/IQR age, retraction safety, and 9-slot objective coverage heatmap.
  - Zero-lookbehind Markdown preprocessor: wikilink stripping, callout flattening, and `%% ... %%` comment extraction with anchor offsets.
  - Pure-JS CSL citation and bibliography formatter for APA 7th, Chicago (Author-Date), MLA 9th, and IEEE.
  - Pure-JS PKZIP (STORE) + OOXML `.docx` compiler turning `%% ... %%` comments into native Word margin comments (`word/comments.xml`), with optional `ADDIN ZOTERO_ITEM CSL_CITATION` Word field codes.
  - Additional emitters for LaTeX (`.tex` + `.bib`), Quarto (`.qmd` + `.bib`), and Typst (`.typ` + `.bib`).
  - Pre-Submission Provenance Gate evaluator and override record logging.
- Added Obsidian adapter and Command Center Bento workspace (`src/main.js`, `styles.css`):
  - OLED `#05070a` dark default with Light toggle, `76×46` Copper-Terracotta Bento SVG logo, `144×56` accented tab banners, recessed tab tray, collapsible vertical-rail Evidence Cart and Quote Inspector drawers, draggable horizontal/vertical split resizers, and sticky-header matrix tables.
  - `window.__researcherSuiteRegistry` registration (`layer: 3.5`), Layer 1/3/4 hooks, Obsidian `1.13+` `getSettingDefinitions()`, and mobile-safe binary/text vault exports (`isDesktopOnly: false`).
- Added pure-vector documentation graphics (`docs/preview.svg`, `docs/architecture.svg`) and automated `node:test` unit suite (`test/loom-core.test.js`).
