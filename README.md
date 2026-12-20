# Evidence Loom (`v1.0.0`)

**Layer 3.5 of the Asstrole Researcher Suite** — a zero-CLI, pure-JS Obsidian plugin (`isDesktopOnly: false`) that bridges coded Literature Notes and Constellation synthesis directly to submission-ready manuscripts (`.docx`, `.tex`, `.qmd`, `.typ`, `.md`) with pre-drafting epistemic meters and a Layer 4 Pre-Submission Provenance Gate.

![Evidence Loom Workspace Preview](docs/preview.svg)

## Key Capabilities

- **Zero External CLI / Mobile-Safe:** No Pandoc, no `--citeproc`, no Node built-ins, no external network calls. Runs entirely in pure JavaScript using Obsidian's vault binary API (`createBinary` / `modifyBinary`).
- **Outline Loom & Evidence Assignment:** Organize manuscript sections (`§2.1`–`§2.5` starter outline or custom sections), drag/move/assign coded quote cards (`[!tnt-1..9]`), Dialectical Pairs, and Constellation bridges, and emit clean section or manuscript Markdown.
- **Pre-Drafting Epistemic Meters:**
  - **Author/Lab Diversity:** Effective count `N_eff` via both Shannon entropy (`exp(H)`) and Inverse Simpson (`1 / sum(p_i^2)`), flagging single-author or single-lab over-reliance.
  - **Stance Ratio:** Distribution across `supporting`, `contrasting`, `methodological`, and `neutral` evidence with echo-chamber alerts.
  - **Recency Distribution:** Publication-year buckets (`0-3`, `4-7`, `8-15`, `16+` yr), median age, and interquartile range (IQR).
  - **Retraction Safety:** Flags `retracted`, `concern`, and `preprint-upgraded` sources from `tct_audit` frontmatter and Layer 4 registry data.
  - **Objective Coverage Heatmap:** Interactive Section × Objective / Taxonomy Slot `1–9` matrix using true-color circular dots (`●`).
- **Pure-JS Markdown Preprocessing & CSL Formatter:**
  - Strips wikilinks (`[[Note|Alias]]` → `Alias`, `[[Note]]` → `Note`), flattens callouts, preserves fenced/inline code, and extracts Obsidian `%% ... %%` comments with exact anchor offsets (zero regex lookbehinds).
  - Built-in **APA 7th**, **Chicago (Author-Date)**, **MLA 9th**, and **IEEE** inline citation and bibliography formatting.
- **Pure-JS OOXML `.docx` Compiler (Native Word Comments):**
  - Generates standards-compliant PKZIP + OOXML packages (`[Content_Types].xml`, `_rels/.rels`, `word/_rels/document.xml.rels`, `word/styles.xml`, `word/document.xml`, and `word/comments.xml`).
  - Converts Obsidian `%% ... %%` margin notes into native Word margin comments (`commentRangeStart` / `commentRangeEnd` / `commentReference`).
  - Optionally emits `ADDIN ZOTERO_ITEM CSL_CITATION` Word field codes for seamless Zotero live-citation round-trips.
- **Additional Emitters:** LaTeX (`.tex` + `.bib`), Quarto (`.qmd` + `.bib`), and Typst (`.typ` + `.bib`).
- **Closed-Loop Layer 4 Pre-Submission Provenance Gate:** Prior to export, invokes `window.__researcherSuiteRegistry.getPlugin("citation-provenance").auditActiveDraft(...)` (or `auditFolderDrafts(...)` when available), flags unverified quotes, wrong pages, low scores, or retracted DOIs, and supports explicit user overrides with a logged justification and optional embedded audit metadata.

![Evidence Loom Architecture](docs/architecture.svg)

## Suite Integration

Evidence Loom registers on `window.__researcherSuiteRegistry` as:
- `id`: `"evidence-loom"`
- `name`: `"Evidence Loom"`
- `layer`: `3.5`
- `version`: `"1.0.0"`
- Exports: `getHealth()`, `compileManuscript(format, opts)`, `computeMeters(opts)`, `getActions()`

It gracefully connects to `taxonomy-notetaker` (Layer 1 palette), `taxonomy-constellation` (Layer 3 bridges), and `citation-provenance` (Layer 4 gate) when installed, and works cleanly standalone if none are present.

## Development

```bash
npm install
npm run build
npm test
npm run check
```

## License

MIT — Copyright (c) 2026 Asstrole.
