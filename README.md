<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Evidence Loom</h1>

<img src="docs/layer-badge.svg" height="26" alt="L3.5 · DRAFTING">

<p><strong>Layer 3.5 · Manuscript Drafting &amp; Compiler Suite Plugin for Aporia Atelier</strong><br>
<sub>Obsidian (Desktop &amp; Mobile) · <code>v1.4.12</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/zotero-evidence-loom">Zotero 7–11 Edition</a></sub></p>

<p><sub><a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">L0 · Zotero Desk</a> · <a href="https://github.com/Asstrole/zotero-library-sentinel">L0 · Sentinel</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-notetaker">L1 · Note-Taker</a> · <a href="https://github.com/Asstrole/obsidian-qualitative-studio">L1.5 · Qualitative</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-constellation">L3 · Constellation</a> · <strong>L3.5 · Loom</strong> · <a href="https://github.com/Asstrole/obsidian-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/obsidian-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v1412">What's New</a> · <a href="#installation--privacy">Install</a> · <a href="#60-second-workflow">60s Demo &amp; Quick Start</a> · <a href="#key-capabilities">Features</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

</div>

<!-- AA_BETA_CALLOUTS_START -->
<table>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-beta-alert.svg" width="72" alt="Beta Alert"></td>
    <td valign="middle"><strong>ALERT:</strong> This software is in <strong>Public Beta</strong>. Core workflows are feature-complete and heavily tested, though rough edges may remain: back up your vault and Zotero library first, and press <code>F4</code> (<strong>Organon Suite Doctor</strong>) or use the built-in reporting tools to file PII-scrubbed feedback effortlessly.</td>
  </tr>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-suite-install.svg" width="72" alt="Suite Quick Install"></td>
    <td valign="middle"><strong>NOTE:</strong> Bootstrap <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage</strong> via <strong>BRAT</strong> (or a GitHub Release <code>.xpi</code> / <code>.zip</code>), then copy companion BRAT slugs in 1 click (or download Zotero <code>.xpi</code> releases) from <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage&#39;s Command Center (Cockpit Tab)</strong>. Suggestions and feedback are encouraged for future updates.</td>
  </tr>
</table>
<!-- AA_BETA_CALLOUTS_END -->

**Layer 3.5 of the Aporia Atelier Scholarly Research Suite** — a zero-CLI, pure-JS Obsidian plugin (`isDesktopOnly: false`) that warns you before drafting if a manuscript section over-relies on a single research group or one-sided claims, checks every quote through Layer 4 provenance, compiles `.md` outlines or active chapters directly into submission-ready **Word `.docx`** (with native Word margin comments and live Zotero citation fields, **without installing Pandoc**), **LaTeX `.tex`**, **Quarto `.qmd`**, **Typst `.typ`**, **BibTeX `.bib`**, and **Clean Markdown `.md`**, and imports advisor-returned `.docx` comments right back into Markdown.

![Evidence Loom Workspace — $0.00 Demo Mode & Pre-Submission Provenance Gate](docs/evidence-loom-demo-and-gate.png)

![Evidence Loom Workspace Preview](docs/preview.svg)

![Epistemic Meters, Layer 4 Pre-Submission Gate & Pure-JS Compiler](docs/meters-and-compiler.svg)

![Peer-Review R&R Rebuttal Studio & OOXML Response Compiler](docs/rebuttal-studio-preview.svg)

### What's New in v1.4.12

- **Illuminated Copper-Amber Avionics Active Workspace Channel Tabs:** Upgraded `.el-cc-tab-btn.is-active` across Outline Loom, Evidence Meters, Pre-Submission Gate, Compiler, and R&R Rebuttal Studio with a `2.5px` glowing Copper-Amber bottom rail, stage-tinted rim, and vertical gradient illumination.
- **Slim Avionics Sidebar Accordion Sync & Native Top-Tab Click-to-Fold:** Synced the `9`-way single-line sidebar accordion rack, content-aware bounded sidebar height auto-fit, dynamic `.status-bar` bottom clearance, and VS-Code-style click-to-fold on native Obsidian sidebar icon strips.

### What's New in v1.4.11

- **Paired Quote Inspector Dual-Open (`[Open Note | ⧉]` + `[Open PDF | ⧉]`) & `100%` Wayland Zero-`<select>` Avionics Selectors:** Added joined `[Open Note | ⧉]` and `[Open PDF | ⧉]` pop-out window clusters matching Zotero Desktop `1:1`, replaced all native HTML `<select>` menus across Outline Weaver, Citation Style, Compiler, and R&R Rebuttal Studio with Dark/Light Avionics custom selectors (with Modal `Escape`-key popover isolation), and applied 4-Archetype de-pilling (`5.5px` keys & `4.5px` recessed LCD telemetry chips).
- **Atomic `.tmp`/`.bak` Cross-Session `[🛒]` Atelier Cart Persistence & Upgraded `[?]` Studio Guides:** Synced crash-safe `.tmp`/`.bak` Atelier Cart persistence with `6-Bay` Studio Cards & 2-way latched `● ✓ Share Kit` toggles, synced the `41`-module in-suite Organon Component Picker, and refreshed in-suite `[?]` Visual Studio Guides.

### What's New in v1.4.0

- **Interactive `$0.00` Demo Workspace (`Load Demo` / `Clear Demo`):** Load 12 synthetic evidence cards across `§2.1–§2.5` in one click (zero real vault files modified) to explore Outline Loom dragging, Epistemic Diversity Meters (`N_eff`), the Pre-Submission Provenance Gate, and `.docx`/`.tex`/`.qmd`/`.typ` compilation before harvesting your real vault.
- **Peer-Review "Revise & Resubmit (R&R)" Rebuttal Studio (`R&R Rebuttal` tab):** Parse pasted journal decision letters (`parseReviewerDecisionText`) or advisor/reviewer Word `.docx` margin comments (`critiqueCardsFromDocxComments`) into editable Critique Cards (`open` / `drafted` / `verified` / `addressed`), pull vault evidence & Dialectical Pairs in 1 click, verify citations against Layer 4 provenance, and export a publication-grade **Response to Reviewers `.docx`** (`compileRebuttalDocx` with Executive Summary table, Reviewer/Author/Before-After Revision boxes, and CSL bibliography) or `.md`.
- **Automatic IRB-Safe Pseudonymization Scrubbing:** Outlines, active Markdown notes, and R&R Rebuttal packets automatically pass through Qualitative Studio's local IRB Shield (`window.__researcherSuiteRegistry.scrubIrbText`) prior to compilation whenever armed.
- **`📜 L3.5 Study Chronicle` Telemetry, Share Kit Cart Staging & Wrong-File Import Guards:** Logs `L3.5 · DRAFTING` manuscript outline sections, `N_eff` epistemic diversity metrics, R&R critique progress, and Provenance Gate runs into the active Study Chronicle, adds 1-click **`+ Share Cart`** buttons to stage compiled manuscripts and R&R packets into 6-folder Colleague Share Kits (`/06_Study_Chronicle/`), blocks wrong-format file imports with destination hints, and supports **`F4` Organon Suite Doctor**.
- **Interactive `L3.5 · DRAFTING` Stage Pill, Aligned Top-Right Branding & 6-Tab Visual Studio Guide:** Right-aligned Aporia Atelier `[BETA] [🛒] [🩺] [?] [Orb]` header chrome, copper `.aa-edge-track` navigation, Dual-Open `[⧉]`, widened Format Cards, clickable `L3.5 DRAFTING` pipeline guide pill, and 6-tab Dark/Light SVG Visual Studio Guide with popout-safe modal routing (`openModalInHostDoc`).

### What's New in v1.3.0

- **`.docx` Advisor Comment Round-Trip Importer (`importDocxCommentsToMarkdown`):** Pure-JS RFC-1951 DEFLATE ZIP reader extracts `word/comments.xml` + `word/document.xml` anchors from advisor-annotated Word files and re-injects `%% [Author]: Comment %%` annotations into vault Markdown drafts with a dry-run diff preview (`AdvisorCommentImportModal`).
- **Active-Note `.docx` / `.tex` / `.typ` Compiler, Multi-Folder Harvest & `[Gloss]` / `stance` Support:** Compile any active Markdown chapter directly to `.docx`, `.tex`, or `.typ` without creating a Loom board first, harvest multiple folders simultaneously, and preserve frontmatter `stance` and `[Gloss]` fields cleanly.
- **Clickable Top-Right Aporia Atelier Orb:** Added the clickable `28×28` (`24px` vector emblem) top-right Orb across the Evidence Loom workspace, all modals, and Settings.

## Installation & Privacy

- **Via BRAT:** Add `Asstrole/obsidian-evidence-loom` and enable **Evidence Loom** in **Settings → Community plugins**.
- **Manual:** Copy `main.js`, `manifest.json`, and `styles.css` into `<Vault>/.obsidian/plugins/evidence-loom/`.
- **100% Offline & Private:** Evidence Loom makes **zero network calls** and invokes **zero external binaries**. All epistemic statistics and PKZIP/OOXML `.docx` compilation execute locally in memory.

## 60-Second Workflow

1. **Stage Evidence (`Harvest Vault` or `Load Demo`):** Open **Evidence Loom** from the left ribbon (`layers` icon) or Command Palette. Click **`Harvest Vault`** to scan Literature Notes (`[!tnt-1..9]`), Dialectical Pairs, and Constellation synthesis bridges — or click **`Load Demo`** (or **`? Guide`**) for an instant zero-PII walkthrough.
2. **Weave Your Outline (`Outline Loom`):** Drag evidence cards from the left **Evidence Cart** (or click **`+ Assign`**) onto sections (`§2.1`–`§2.5` or **`+ Section`**) and draft framing prose using standard `[[wikilinks]]` and `%% margin comments %%`.
3. **Check Balance Before Drafting (`Evidence Meters`):** Inspect Shannon & Inverse-Simpson author/lab diversity (`N_eff`), Supporting vs. Contrasting stance ratios, publication recency IQR, retraction safety, and the 9-slot Section × Objective matrix.
4. **Gate & Export (`Pre-Submission Gate` → `Compiler & Export`):** Run the closed-loop Layer 4 **Pre-Submission Provenance Gate** (`Citation Provenance Auditor`) and compile directly to **`.docx`** (with native Word margin comments and optional Zotero live citation field codes), **`.tex`**, **`.qmd`**, **`.typ`**, or clean **`.md`**.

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
- **Additional Emitters:** LaTeX (`.tex` + `.bib`), Quarto (`.qmd` + `.bib`), Typst (`.typ` + `.bib`), standalone BibTeX (`.bib`), and Clean Markdown (`.md`).
- **Closed-Loop Layer 4 Pre-Submission Provenance Gate:** Prior to export, invokes `window.__researcherSuiteRegistry.getPlugin("citation-provenance").auditActiveDraft(...)` (or `auditFolderDrafts(...)` when available), flags unverified quotes, wrong pages, low scores, or retracted DOIs, and supports explicit user overrides with a logged justification and optional embedded audit metadata.

![Evidence Loom Architecture](docs/architecture.svg)

## Suite Integration

Evidence Loom registers on `window.__researcherSuiteRegistry` as:
- `id`: `"evidence-loom"`
- `name`: `"Evidence Loom"`
- `layer`: `3.5`
- `version`: `"1.4.12"`
- Exports: `getHealth()`, `compileManuscript(format, opts)`, `computeMeters(opts)`, `getActions()`

It gracefully connects to `taxonomy-notetaker` (Layer 1 palette), `taxonomy-constellation` (Layer 3 bridges), and `citation-provenance` (Layer 4 gate) when installed, and works cleanly standalone if none are present.

## Development

```bash
npm install
npm run build
npm test
npm run check
```

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Evidence Loom* (Version 1.4.12) [Computer software]. https://github.com/Asstrole/obsidian-evidence-loom

**BibTeX:**
```bibtex
@software{aporia_atelier_obsidian_evidence_loom_2026,
  author  = {{Aporia Atelier}},
  title   = {Evidence Loom},
  version = {1.4.12},
  year    = {2026},
  url     = {https://github.com/Asstrole/obsidian-evidence-loom},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Literature organization and quote-to-source verification were conducted locally using *Evidence Loom* (Aporia Atelier, 2026). Direct quotations and page locators were verified deterministically against local source documents prior to manuscript compilation. *(If optional LLM features were used, specify the model/provider and note that model outputs were checked against deterministic text-layer matching and researcher review; if offline mode was used, note that zero external LLM or cloud requests were executed.)*

## License

MIT — Copyright (c) 2026 Aporia Atelier.
