"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../src/core/loom-core.js");

test("UMD exports expected EvidenceLoomCore global and API surface", () => {
  assert.equal(globalThis.EvidenceLoomCore, core);
  assert.equal(core.DEFAULT_TAXONOMY_SLOTS.length, 9);
  assert.equal(core.DEFAULT_OUTLINE_SECTIONS.length, 5);
  assert.equal(typeof core.compileDocx, "function");
  assert.equal(typeof core.computeEpistemicMeters, "function");
  assert.equal(typeof core.evaluateProvenanceGate, "function");
});

test("extractEvidenceFromMarkdown parses [!tnt-1..9], Dialectical Pairs, and Bridges", () => {
  const md = [
    "---",
    "citekey: alpha2024",
    "title: \"Structured Synthesis Methods\"",
    "authors:",
    "  - \"Rivera, Elena\"",
    "  - \"Chen, Wei\"",
    "year: 2024",
    "journal: \"Review Systems\"",
    "tct_audit: pass",
    "tct_audit_score: 97",
    "---",
    "",
    "> [!tnt-4] Finding",
    "> Empirical evidence doubled recall across coded corpora. [@alpha2024, p. 12]",
    "> - Comment: Highlight in §2.2 %% verify footnote %%",
    "",
    "> [!quote] Debate",
    "> - Plain text keeps diffs clean. [@alpha2024, p. 14]",
    "> - Editors still expect Word comments. [@beta2023, p. 8]",
    "",
    "> [!bridge] Pivot: Verification -> Export",
    "> Connecting Layer 4 checks directly to document export closes the gap.",
  ].join("\n");

  const parsed = core.extractEvidenceFromMarkdown(md, { sourcePath: "_Literature_Notes/alpha2024.md" });
  assert.equal(parsed.items.length, 3);
  assert.equal(parsed.items[0].kind, "quote");
  assert.equal(parsed.items[0].slot, 4);
  assert.equal(parsed.items[0].page, "12");
  assert.equal(parsed.items[0].stance, "supporting");
  assert.equal(parsed.items[0].auditStatus, "pass");
  assert.equal(parsed.items[1].kind, "dialectical-pair");
  assert.equal(parsed.items[1].counterCitekey, "beta2023");
  assert.equal(parsed.items[1].counterPage, "8");
  assert.equal(parsed.items[2].kind, "constellation-bridge");
  assert.equal(parsed.items[2].pivot, "Verification -> Export");
});

test("outline CRUD, assignment, move, reorder, and Markdown emission", () => {
  const demo = core.buildDemoWorkspace();
  const byId = new Map(demo.items.map((it) => [it.id, it]));
  let outline = core.createOutlineState();
  assert.equal(outline.sections.length, 5);

  outline = core.addSection(outline, { id: "sec-2-6", code: "§2.6", heading: "Summary", objectiveId: "OBJ-6" });
  assert.equal(outline.sections.length, 6);

  outline = core.assignEvidenceToSection(outline, "demo-1", "sec-2-1");
  outline = core.assignEvidenceToSection(outline, "demo-4", "sec-2-1");
  outline = core.assignEvidenceToSection(outline, "demo-5", "sec-2-5");
  outline = core.reorderEvidenceInSection(outline, "sec-2-1", "demo-4", 0);
  assert.deepEqual(outline.sections[0].itemIds, ["demo-4", "demo-1"]);

  outline = core.moveEvidenceBetweenSections(outline, "demo-4", "sec-2-1", "sec-2-3");
  assert.deepEqual(outline.sections[0].itemIds, ["demo-1"]);
  assert.deepEqual(outline.sections[2].itemIds, ["demo-4"]);

  const md = core.emitOutlineMarkdown(outline, byId, { style: "apa7", includeReferences: true });
  assert.match(md, /## §2\.1 Theoretical Foundations & Scope/);
  assert.match(md, /\*\*Dialectical Pair:\*\*/);
  assert.match(md, /\*\*Synthesis Bridge/);
  assert.match(md, /## References/);
  assert.match(md, /Nakamura, H\., & Sato, M\./);

  outline = core.reorderSection(outline, "sec-2-6", 0);
  assert.equal(outline.sections[0].id, "sec-2-6");
  outline = core.removeSection(outline, "sec-2-6");
  assert.equal(outline.sections.length, 5);
});

test("epistemic meters: exact Shannon/Simpson N_eff math and over-reliance alert", () => {
  const equalItems = [
    core.normalizeEvidenceItem({ id: "a", citekey: "a", lab: "Lab A", stance: "supporting", year: 2025, slot: 1, auditStatus: "pass" }),
    core.normalizeEvidenceItem({ id: "b", citekey: "b", lab: "Lab B", stance: "contrasting", year: 2023, slot: 2, auditStatus: "pass" }),
    core.normalizeEvidenceItem({ id: "c", citekey: "c", lab: "Lab C", stance: "methodological", year: 2020, slot: 6, auditStatus: "pass" }),
    core.normalizeEvidenceItem({ id: "d", citekey: "d", lab: "Lab D", stance: "neutral", year: 2015, slot: 4, auditStatus: "pass" }),
  ];
  const m = core.computeEpistemicMeters(equalItems, { referenceYear: 2026 });
  assert.equal(m.diversity.uniqueEntities, 4);
  assert.ok(Math.abs(m.diversity.shannonNeff - 4) < 0.001);
  assert.ok(Math.abs(m.diversity.simpsonNeff - 4) < 0.001);
  assert.equal(m.diversity.overReliance, false);
  assert.equal(m.diversity.status, "healthy");
  assert.equal(m.stance.counts.supporting, 1);
  assert.equal(m.stance.counts.contrasting, 1);
  assert.equal(m.stance.contrastRatio, 0.5);
  assert.equal(m.recency.buckets.last3Years, 2);
  assert.equal(m.recency.buckets.years4To7, 1);
  assert.equal(m.recency.buckets.years8To15, 1);
  assert.equal(m.recency.medianAge, 4.5);
  assert.equal(m.recency.iqrAge, 4.8);
  assert.equal(m.coverage.coveredSlots.length, 4);
  assert.equal(m.retraction.status, "safe");

  // Skewed single-lab corpus -> warning & echo chamber & retracted
  const skewed = [
    core.normalizeEvidenceItem({ id: "s1", citekey: "s1", lab: "Solo Lab", stance: "supporting", year: 2010, slot: 4, auditStatus: "retracted" }),
    core.normalizeEvidenceItem({ id: "s2", citekey: "s2", lab: "Solo Lab", stance: "supporting", year: 2011, slot: 4, auditStatus: "concern" }),
    core.normalizeEvidenceItem({ id: "s3", citekey: "s3", lab: "Solo Lab", stance: "supporting", year: 2012, slot: 4, auditStatus: "preprint-upgraded" }),
    core.normalizeEvidenceItem({ id: "s4", citekey: "s4", lab: "Other Lab", stance: "supporting", year: 2013, slot: 4, auditStatus: "pass" }),
  ];
  const ms = core.computeEpistemicMeters(skewed, { referenceYear: 2026 });
  const expectedH = -(0.75 * Math.log(0.75) + 0.25 * Math.log(0.25));
  const expectedSimpson = 1 / (0.75 * 0.75 + 0.25 * 0.25);
  assert.ok(Math.abs(ms.diversity.shannonNeff - Math.exp(expectedH)) < 0.005);
  assert.ok(Math.abs(ms.diversity.simpsonNeff - expectedSimpson) < 0.005);
  assert.equal(ms.diversity.overReliance, true);
  assert.equal(ms.stance.echoChamber, true);
  assert.equal(ms.recency.status, "warning");
  assert.equal(ms.retraction.status, "critical");
  assert.equal(ms.retraction.counts.retracted, 1);
  assert.equal(ms.retraction.counts.concern, 1);
  assert.equal(ms.retraction.counts.preprintUpgraded, 1);
});

test("markdown preprocessing strips wikilinks, flattens callouts, preserves code, extracts %% comments", () => {
  const input = [
    "Intro with [[Folder/Note Name#Heading|display alias]] and [[Plain Note]] and `[[KeepCode]]`.",
    "Embedded ![[figure.png|Caption One]] and contact user@example.org.",
    "A claim here %% check page locator %% continues.",
    "```md",
    "[[CodeFenceLink]] %% keep in code %%",
    "```",
    "> [!tnt-1] Key Idea",
    "> Callout body text.",
  ].join("\n");

  const res = core.preprocessMarkdown(input, { keepCommentTokens: true, calloutMode: "blockquote" });
  assert.equal(res.comments.length, 1);
  assert.equal(res.comments[0].text, "check page locator");
  assert.ok(res.comments[0].startOffset > 0);
  assert.ok(res.comments[0].endOffset > res.comments[0].startOffset);
  assert.match(res.text, /display alias/);
  assert.match(res.text, /Plain Note/);
  assert.match(res.text, /`\[\[KeepCode\]\]`/);
  assert.match(res.text, /\[Caption One\]/);
  assert.match(res.text, /\[\[CodeFenceLink\]\] %% keep in code %%/);
  assert.doesNotMatch(res.text, /\[!tnt-1\]/);
  assert.match(res.text, /> \*\*Key Idea\*\*/);
});

test("pure-JS CSL citation and bibliography formatter supports APA 7, Chicago, MLA 9, IEEE", () => {
  const items = [
    core.normalizeEvidenceItem({
      citekey: "zeta2024",
      authors: [{ family: "Zeta", given: "Anna" }, { family: "Beta", given: "Ben" }],
      year: 2024,
      workTitle: "Second Study",
      containerTitle: "Alpha Journal",
      volume: "5",
      issue: "2",
      pages: "10-20",
      doi: "10.5555/aj.2024.1",
    }),
    core.normalizeEvidenceItem({
      citekey: "alpha2022",
      authors: [{ family: "Alpha", given: "Carl" }, { family: "Gamma", given: "Dana" }, { family: "Delta", given: "Eli" }],
      year: 2022,
      workTitle: "First Study",
      containerTitle: "Beta Quarterly",
      volume: "8",
      pages: "33-49",
    }),
  ];
  const byKey = new Map(items.map((it) => [it.citekey, it]));
  const sample = "Evidence [@zeta2024, p. 14] builds on earlier work [@alpha2022, pp. 34-36] and user@example.org.";

  const apa = core.replaceCitationsInText(sample, byKey, "apa7");
  assert.match(apa.text, /\(Zeta & Beta, 2024, p\. 14\)/);
  assert.match(apa.text, /\(Alpha et al\., 2022, pp\. 34-36\)/);
  assert.match(apa.text, /user@example\.org/);
  const apaBib = core.formatBibliography(items, "apa7");
  assert.equal(apaBib[0].citekey, "alpha2022");
  assert.match(apaBib[1].markdown, /\*Alpha Journal\*, \*5\*\(2\), 10-20\./);

  const chicago = core.replaceCitationsInText(sample, byKey, "chicago");
  assert.match(chicago.text, /\(Zeta and Beta 2024, 14\)/);
  assert.match(core.formatBibliography(items, "chicago")[1].text, /Zeta, Anna, and Ben Beta\. 2024\./);

  const mla = core.replaceCitationsInText(sample, byKey, "mla9");
  assert.match(mla.text, /\(Zeta and Beta 14\)/);
  assert.match(core.formatBibliography(items, "mla9")[0].text, /Alpha, Carl, et al\./);

  const ieee = core.replaceCitationsInText(sample, byKey, "ieee");
  assert.match(ieee.text, /\[1, p\. 14\]/);
  assert.match(ieee.text, /\[2, pp\. 34-36\]/);
  const ieeeBib = core.formatBibliography(items, "ieee", { citationOrder: ieee.citationOrder });
  assert.equal(ieeeBib[0].citekey, "zeta2024");
  assert.match(ieeeBib[0].text, /^\[1\] A\. Zeta and B\. Beta/);
});

test("pure-JS OOXML .docx compiler produces valid PKZIP, comments.xml, and Zotero field codes", () => {
  const demo = core.buildDemoWorkspace();
  const byId = new Map(demo.items.map((it) => [it.id, it]));
  const compiled = core.compileDocx(
    { outline: demo.outline, evidenceById: byId },
    {
      style: "apa7",
      includeComments: true,
      zoteroFieldCodes: true,
      commentAuthor: "Reviewer QA",
      auditMetadata: { status: "warn", score: 86, overrideReason: "Preprint noted" },
    }
  );

  assert.ok(compiled.bytes instanceof Uint8Array);
  const entries = core.parseZipEntries(compiled.bytes);
  const byName = new Map(entries.map((e) => [e.name, e]));

  for (const req of [
    "[Content_Types].xml",
    "_rels/.rels",
    "word/_rels/document.xml.rels",
    "word/styles.xml",
    "word/document.xml",
    "word/comments.xml",
  ]) {
    assert.ok(byName.has(req), `Missing OOXML entry ${req}`);
    assert.equal(byName.get(req).crcValid, true, `CRC mismatch in ${req}`);
  }

  const ct = byName.get("[Content_Types].xml").text;
  assert.match(ct, /\/word\/comments\.xml/);
  const rels = byName.get("word/_rels/document.xml.rels").text;
  assert.match(rels, /relationships\/comments/);

  const docXml = byName.get("word/document.xml").text;
  assert.match(docXml, /<w:commentRangeStart w:id="0"\/>/);
  assert.match(docXml, /<w:commentRangeEnd w:id="0"\/>/);
  assert.match(docXml, /<w:commentReference w:id="0"\/>/);
  assert.match(docXml, /ADDIN ZOTERO_ITEM CSL_CITATION /);
  assert.doesNotMatch(docXml, /\[\[Provenance Graphs/);

  // Validate embedded Zotero field JSON unescapes cleanly
  const fieldMatch = /<w:instrText xml:space="preserve">([\s\S]*?)<\/w:instrText>/.exec(docXml);
  assert.ok(fieldMatch, "Expected Zotero instrText field");
  const unescaped = fieldMatch[1]
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
  assert.ok(unescaped.startsWith("ADDIN ZOTERO_ITEM CSL_CITATION "));
  const parsedJson = JSON.parse(unescaped.slice("ADDIN ZOTERO_ITEM CSL_CITATION ".length));
  assert.ok(Array.isArray(parsedJson.citationItems) && parsedJson.citationItems.length >= 1);

  const commentsXml = byName.get("word/comments.xml").text;
  assert.match(commentsXml, /Reviewer QA/);
  assert.match(commentsXml, /Provenance Gate: warn \(score 86\/100\)/);
  assert.ok(compiled.stats.comments >= 3);
  assert.ok(compiled.stats.references >= 4);
});

test("additional emitters generate clean .tex, .qmd, and .typ with companion .bib", () => {
  const demo = core.buildDemoWorkspace();
  const byId = new Map(demo.items.map((it) => [it.id, it]));
  const inp = { outline: demo.outline, evidenceById: byId };

  const tex = core.compileLatex(inp, { style: "apa7", auditMetadata: { status: "pass", score: 96 } });
  assert.match(tex.tex, /\\documentclass\[12pt\]\{article\}/);
  assert.match(tex.tex, /\\parencite/);
  assert.match(tex.tex, /\\begin\{quote\}/);
  assert.match(tex.bib, /@article\{nakamura2024,/);
  assert.doesNotMatch(tex.tex, /\[\[Provenance Graphs/);

  const qmd = core.compileQuarto(inp, { style: "apa7", auditMetadata: { status: "pass", score: 96 } });
  assert.match(qmd.qmd, /bibliography: references\.bib/);
  assert.match(qmd.qmd, /\[@nakamura2024, p\. 14\]/);
  assert.match(qmd.qmd, /status: "pass"/);
  assert.match(qmd.bib, /@article\{okonkwo2025,/);

  const typ = core.compileTypst(inp, { style: "apa7", auditMetadata: { status: "pass", score: 96 } });
  assert.match(typ.typ, /#quote\(block: true\)/);
  assert.match(typ.typ, /#cite\(<nakamura2024>/);
  assert.match(typ.typ, /#bibliography\("references\.bib"\)/);
  assert.match(typ.bib, /@article\{lindholm2023,/);
});

test("Pre-Submission Provenance Gate verdicts and override record", () => {
  const cleanItems = [core.normalizeEvidenceItem({ id: "ok1", citekey: "ok1", auditStatus: "pass" })];
  const passGate = core.evaluateProvenanceGate(
    { summary: { score: 95, unverified: 0, wrongPage: 0, variance: 0, missingReferences: 0 }, shield: { summary: { retracted: 0, concern: 0, erratum: 0, preprintSuperseded: 0 } } },
    cleanItems,
    { minGateScore: 80, layer4Connected: true }
  );
  assert.equal(passGate.status, "pass");
  assert.equal(passGate.canExportWithoutOverride, true);

  const retractedItems = [core.normalizeEvidenceItem({ id: "bad1", citekey: "bad1", auditStatus: "retracted" })];
  const blockGate = core.evaluateProvenanceGate(
    { summary: { score: 52, unverified: 2, wrongPage: 1, variance: 0, missingReferences: 1 }, shield: { summary: { retracted: 1, concern: 0, erratum: 0, preprintSuperseded: 1 } } },
    retractedItems,
    { minGateScore: 80, layer4Connected: true }
  );
  assert.equal(blockGate.status, "block");
  assert.equal(blockGate.canExportWithoutOverride, false);
  assert.ok(blockGate.blockers.length >= 4);

  const ovr = core.createOverrideRecord({ reason: "Historical citation retained", format: "docx", gate: blockGate });
  assert.equal(ovr.format, "docx");
  assert.equal(ovr.gateStatus, "block");
  assert.equal(ovr.reason, "Historical citation retained");
});

test("Bento SVGs conform to suite dimensions, Copper-Terracotta palette, and zero flower glyphs", () => {
  const logoDark = core.renderLoomLogoBentoSVG("dark");
  const logoLight = core.renderLoomLogoBentoSVG("light");
  assert.match(logoDark, /viewBox="0 0 76 46"/);
  assert.match(logoDark, /#fb923c/);
  assert.match(logoDark, /#c2410c/);
  assert.match(logoDark, /#0b101b/);
  assert.match(logoLight, /#f8fafc/);

  for (const tab of ["outline", "meters", "compiler", "gate"]) {
    const svg = core.renderLoomTabBannerSVG(tab, "dark");
    assert.match(svg, /viewBox="0 0 144 56"/);
    assert.doesNotMatch(svg, /\u{1F338}/u);
  }
});

test("loom-core.js purity check: zero DOM, zero Node built-ins, zero lookbehinds, zero fetch", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "core", "loom-core.js"), "utf8");
  assert.doesNotMatch(src, /\bdocument\.(?:createElement|getElement|querySelector|body|head|documentElement|addEventListener|importNode)/);
  assert.doesNotMatch(src, /\bDOMParser\b/);
  assert.doesNotMatch(src, /\brequire\(/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /\(\?<[=!]/);
  assert.doesNotMatch(src, /\u{1F338}/u);
  assert.doesNotMatch(src, /innerHTML|outerHTML/);
});
