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
  assert.match(tex.tex, /\\citep/);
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

test("v1.1.1 QA regressions: comment wikilinks stripped, Clean Markdown CSL styles, Typst/LaTeX emphasis & punctuation", () => {
  const demo = core.buildDemoWorkspace();
  const byId = new Map(demo.items.map((it) => [it.id, it]));
  const inp = { outline: demo.outline, evidenceById: byId };

  const pre = core.preprocessMarkdown("Keep [[Provenance Graphs|provenance]] %% check [[Conceptual Lineage|lineage]] rubric. %%.", {
    keepCommentTokens: false,
    calloutMode: "blockquote",
  });
  assert.doesNotMatch(pre.text, /\[\[/);
  assert.doesNotMatch(pre.text, /\.\./);
  assert.equal(pre.comments[0].text, "check lineage rubric.");

  // .docx comments strip wikilinks
  const docx = core.compileDocx(inp, { style: "apa7", includeComments: true });
  const cmtEntry = core.parseZipEntries(docx.bytes).find((e) => e.name === "word/comments.xml");
  assert.ok(cmtEntry);
  assert.doesNotMatch(core.utf8Decode(cmtEntry.data), /\[\[/);

  // Clean Markdown strips wikilinks and %% comments %%, and differs across CSL styles
  const mdApa = core.compileCleanMarkdown(inp, { style: "apa7", includeReferences: true });
  const mdChic = core.compileCleanMarkdown(inp, { style: "chicago", includeReferences: true });
  const mdMla = core.compileCleanMarkdown(inp, { style: "mla9", includeReferences: true });
  const mdIeee = core.compileCleanMarkdown(inp, { style: "ieee", includeReferences: true });
  for (const res of [mdApa, mdChic, mdMla, mdIeee]) {
    assert.doesNotMatch(res.markdown, /\[\[/);
    assert.doesNotMatch(res.markdown, /%%/);
  }
  assert.notEqual(mdApa.markdown, mdChic.markdown);
  assert.notEqual(mdChic.markdown, mdMla.markdown);
  assert.notEqual(mdMla.markdown, mdIeee.markdown);

  // LaTeX keeps comments off quote lines and avoids rubric..
  const tex = core.compileLatex(inp, { style: "apa7" });
  assert.doesNotMatch(tex.tex, /\[\[/);
  assert.doesNotMatch(tex.tex, /rubric\.\./);

  // Typst emits native emphasis and arrows without over-escaping or double periods
  const typ = core.compileTypst(inp, { style: "apa7" });
  assert.doesNotMatch(typ.typ, /\[\[/);
  assert.doesNotMatch(typ.typ, /\\\*/);
  assert.doesNotMatch(typ.typ, /-\\>/);
  assert.doesNotMatch(typ.typ, /rubric\.\./);
  assert.match(typ.typ, /\*Dialectical Pair:\*/);
  assert.match(typ.typ, /\u2192/);
});

test("v1.3.0: stripYamlFrontmatter, DEFLATE .docx advisor comment import, and [Gloss] extraction", () => {
  const zlib = require("node:zlib");
  const rawMd = [
    "---",
    "title: \"Chapter 2 Draft\"",
    "stance: contrasting",
    "---",
    "",
    "# Theoretical Framework",
    "",
    "Archival provenance shapes institutional trust across digital markets (Rivera, 2021, p. 7) %% check primary quote %%.",
  ].join("\n");

  const stripped = core.stripYamlFrontmatter(rawMd);
  assert.doesNotMatch(stripped.body, /title: "Chapter 2 Draft"/);
  assert.equal(stripped.frontmatter.stance, "contrasting");
  assert.match(stripped.body, /^# Theoretical Framework/m);

  // Compile active note markdown to .docx with existing comment, then re-pack entries using RFC-1951 DEFLATE (method 8)
  const cleanMd = stripped.body.replace(/%%[^%]+%%/g, "").replace(/\s+\./g, ".");
  const storeDocx = core.compileDocx({ markdown: rawMd, items: [], heading: "Chapter 2 Draft" }, { includeComments: true });
  const storeEntries = core.parseZipEntries(storeDocx.bytes);

  // Build a real DEFLATE (method=8) PKZIP archive as produced by Microsoft Word / LibreOffice Writer
  function buildDeflateZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const ent of entries) {
      const nameBytes = Buffer.from(ent.name, "utf8");
      const rawBuf = Buffer.from(ent.data);
      const deflated = zlib.deflateRawSync(rawBuf);
      // CRC-32 via zlib.crc32 if available or simple table
      let crc = 0xffffffff;
      for (let i = 0; i < rawBuf.length; i++) {
        crc ^= rawBuf[i];
        for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      crc = (crc ^ 0xffffffff) >>> 0;

      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(0, 6);
      lh.writeUInt16LE(8, 8); // method 8 = DEFLATE
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(deflated.length, 18);
      lh.writeUInt32LE(rawBuf.length, 22);
      lh.writeUInt16LE(nameBytes.length, 26);
      localParts.push(lh, nameBytes, deflated);

      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(8, 10);
      ch.writeUInt32LE(crc, 16);
      ch.writeUInt32LE(deflated.length, 20);
      ch.writeUInt32LE(rawBuf.length, 24);
      ch.writeUInt16LE(nameBytes.length, 28);
      ch.writeUInt32LE(offset, 42);
      centralParts.push(ch, nameBytes);
      offset += lh.length + nameBytes.length + deflated.length;
    }
    const cdBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...localParts, cdBuf, eocd]));
  }

  const deflatedDocxBytes = buildDeflateZip(storeEntries);
  const reimported = core.importDocxCommentsToMarkdown(deflatedDocxBytes, cleanMd);
  assert.ok(reimported.totalComments >= 1);
  assert.equal(reimported.matched.length, 1);
  assert.match(reimported.markdown, /%% \[.*?\]: check primary quote %%/);

  // [Gloss] separation & tnt-subcode-chip stripping
  const glossNote = [
    "---",
    "citekey: fanon1952",
    "stance: contrasting",
    "---",
    "> [!tnt-5] Concept",
    '> "L\'expérience vécue du Noir" <span class="tnt-subcode-chip" data-subcode="affect/lived">#affect/lived</span> [@fanon1952, p. 88]',
    "> - [Gloss] The lived experience of the Black person",
  ].join("\n");
  const parsedGloss = core.extractEvidenceFromMarkdown(glossNote, { sourcePath: "fanon1952.md" });
  assert.equal(parsedGloss.items.length, 1);
  assert.equal(parsedGloss.items[0].stance, "contrasting");
  assert.equal(parsedGloss.items[0].gloss, "The lived experience of the Black person");
  assert.doesNotMatch(parsedGloss.items[0].text, /tnt-subcode-chip/);
});

test("Peer-Review R&R Rebuttal Studio parses decision letters, .docx comments, and compiles valid OOXML .docx", () => {
  const decisionLetter = [
    "Reviewer #1:",
    "1. Please expand Section 2.2 to include contrasting empirical models.",
    "2. Clarify why single-file Markdown exports remain supported.",
    "",
    "Reviewer #2:",
    "R2.1: Document how retracted references are blocked before submission.",
    "R2.2: Clarify IRB pseudonymization for qualitative quotes.",
  ].join("\n");

  const parsed = core.parseReviewerDecisionText(decisionLetter);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].reviewer, "Reviewer #1");
  assert.equal(parsed[0].code, "R1.1");
  assert.equal(parsed[2].reviewer, "Reviewer #2");
  assert.equal(parsed[2].code, "R2.1");

  // Round-trip .docx Word comments -> Critique Cards
  const demo = core.buildDemoWorkspace();
  const docxWithComments = core.compileDocx(
    { outline: demo.outline, evidenceById: demo.items },
    { style: "apa7", includeComments: true, commentAuthor: "Committee Chair" }
  );
  const fromDocx = core.critiqueCardsFromDocxComments(docxWithComments.bytes);
  assert.ok(fromDocx.length >= 1);
  assert.equal(fromDocx[0].reviewer, "Committee Chair");

  // Compile sample R&R packet to both Markdown and OOXML .docx
  const sampleCards = core.buildSampleRebuttalCards();
  const mdOut = core.compileRebuttalMarkdown(sampleCards, {
    manuscriptTitle: "Provenance Synthesis in Scholarly Writing",
    journalName: "Journal of Empirical Methods",
    items: demo.items,
  });
  assert.match(mdOut.markdown, /Response to Reviewers/);
  assert.match(mdOut.markdown, /R1\.1/);
  assert.match(mdOut.markdown, /R2\.1/);
  assert.ok(mdOut.stats.references >= 2);

  const docxOut = core.compileRebuttalDocx(sampleCards, {
    manuscriptTitle: "Provenance Synthesis in Scholarly Writing",
    journalName: "Journal of Empirical Methods",
    items: demo.items,
  });
  assert.ok(docxOut.bytes instanceof Uint8Array);
  assert.equal(docxOut.bytes[0], 0x50);
  assert.equal(docxOut.bytes[1], 0x4b);
  assert.ok(docxOut.stats.tables >= 4);
  const entries = core.parseZipEntries(docxOut.bytes);
  const docXml = entries.find((e) => e.name === "word/document.xml");
  assert.ok(docXml && docXml.text.includes("<w:tbl>"));
  assert.ok(docXml.text.includes("Reviewer Comment:"));
  assert.ok(docXml.text.includes("Author Response:"));
  assert.ok(docXml.text.includes("References Cited in Response"));

  // Tab banner SVG exists for rebuttal and has valid XML entities (no bare &)
  const svg = core.renderLoomTabBannerSVG("rebuttal", "dark");
  assert.match(svg, /^<svg /);
  assert.match(svg, /R&amp;R Rebuttal Studio banner/);
  assert.doesNotMatch(svg, /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/);
});

test("L2 AI Taxonomy Summary harvester splits multi-quote [!tnt-*]+ callouts into atomic cards and infers authors/year", () => {
  const l2LimMd = [
    "---",
    'source-pdf: "[[06_Lifecycle_Audit_Run/L2_Papers/Lim_et_al_2026_Provenance_Labels_Strategic_Curation.pdf]]"',
    'citekey: "lim_et_al_2026_provenance_labels"',
    "---",
    "",
    '> [!tnt-4]+ <span style="color: #5FB236;">●</span> Green — Results, Findings (2)',
    "> **Takeaways**",
    "> - Provenance labeling exhibits an asymmetric penalty effect. ([[Lim_et_al_2026.pdf#page=1|p. 1]])",
    ">",
    "> **Verified passages**",
    '> - "The AI-generated label significantly reduced perceived effort." — [[06_Lifecycle_Audit_Run/L2_Papers/Lim_et_al_2026_Provenance_Labels_Strategic_Curation.pdf#page=1|p. 1]]',
    ">   - *[AI] Empirical result demonstrating asymmetric impact.*",
    '> - "All items loaded onto their theoretically expected factors." — [[06_Lifecycle_Audit_Run/L2_Papers/Lim_et_al_2026_Provenance_Labels_Strategic_Curation.pdf#page=10|p. 10]]',
    ">   - *[AI] Confirms convergent validity.*",
  ].join("\n");

  const lim = core.extractEvidenceFromMarkdown(l2LimMd, {
    sourcePath: "06_Lifecycle_Audit_Run/L2_Papers/Lim_et_al_2026_Provenance_Labels_Strategic_Curation AI Taxonomy Summary.md",
  });
  assert.equal(lim.items.length, 2, "Should split 2 verified passages into 2 atomic cards and skip Takeaways");
  assert.equal(lim.items[0].text, "The AI-generated label significantly reduced perceived effort.");
  assert.equal(lim.items[0].page, "1");
  assert.equal(lim.items[0].year, 2026);
  assert.equal(lim.items[0].authors[0].literal, "Lim et al.");
  assert.match(lim.items[0].comment, /\[AI\] Empirical result/);
  assert.equal(lim.items[1].text, "All items loaded onto their theoretically expected factors.");
  assert.equal(lim.items[1].page, "10");

  // 3-author underscore filename + APA 7 inline citation check
  const l2BaraMd = [
    "---",
    'source-pdf: "[[L2_Papers/Bara_Ramsey_Cross_2025_AI_Contextual_Info.pdf]]"',
    'citekey: "bara_ramsey_cross_2025_ai_contex"',
    "---",
    "> [!tnt-1]+ Yellow (1)",
    "> **Verified passages**",
    '> - "Moral acceptability dropped across all conditions." — [[L2_Papers/Bara_Ramsey_Cross_2025_AI_Contextual_Info.pdf#page=14|p. 14]]',
  ].join("\n");
  const bara = core.extractEvidenceFromMarkdown(l2BaraMd, {
    sourcePath: "L2_Papers/Bara_Ramsey_Cross_2025_AI_Contextual_Info AI Taxonomy Summary.md",
  });
  assert.equal(bara.items.length, 1);
  assert.equal(bara.items[0].year, 2025);
  assert.deepEqual(
    bara.items[0].authors.map((a) => a.family),
    ["Bara", "Ramsey", "Cross"]
  );
  const byKey = new Map([
    [lim.items[0].citekey, lim.items[0]],
    [bara.items[0].citekey, bara.items[0]],
  ]);
  const apa = core.replaceCitationsInText(
    "Results [@lim_et_al_2026_provenance_labels, p. 1] align with [@bara_ramsey_cross_2025_ai_contex, p. 14].",
    byKey,
    "apa7"
  );
  assert.match(apa.text, /\(Lim et al\., 2026, p\. 1\)/);
  assert.match(apa.text, /\(Bara et al\., 2025, p\. 14\)/);
  assert.doesNotMatch(apa.text, /Unknown|n\.d\./);

  // Title-first filename without leading author surname falls back cleanly to APA 7 short title + year
  const l2AuraMd = [
    "---",
    'source-pdf: "[[L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025.pdf]]"',
    'citekey: "from_aura_to_semi_aura_ai_art_au"',
    "---",
    "> [!tnt-5]+ Blue (1)",
    "> **Verified passages**",
    '> - "Semi-aura captures graduated authenticity in algorithmic co-creation." — [[L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025.pdf#page=8|p. 8]]',
  ].join("\n");
  const aura = core.extractEvidenceFromMarkdown(l2AuraMd, {
    sourcePath: "L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025 AI Taxonomy Summary.md",
  });
  assert.equal(aura.items.length, 1);
  assert.equal(aura.items[0].year, 2025);
  const auraKey = new Map([[aura.items[0].citekey, aura.items[0]]]);
  const auraApa = core.replaceCitationsInText("Concept [@from_aura_to_semi_aura_ai_art_au, p. 8].", auraKey, "apa7");
  assert.match(auraApa.text, /\(From Aura to, 2025, p\. 8\)/);

  // Printed journal page display label [[...#page=4|p. 6730]] takes precedence over PDF page index 4
  const printedMd = [
    "---",
    'source-pdf: "[[L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025.pdf]]"',
    'citekey: "from_aura_to_semi_aura_ai_art_au"',
    "---",
    "> [!tnt-4]+ Green (1)",
    "> **Verified passages**",
    '> - "Semi-aura bridges human provenance and algorithmic creation." — [[L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025.pdf#page=4|p. 6730]]',
  ].join("\n");
  const printed = core.extractEvidenceFromMarkdown(printedMd, {
    sourcePath: "L2_Papers/From_Aura_to_Semi_Aura_AI_Art_Authenticity_SLR_2025 AI Taxonomy Summary.md",
  });
  assert.equal(printed.items.length, 1);
  assert.equal(printed.items[0].page, "6730");
  // APA 7 §9.14 title-first bibliography entry (never "Unknown. (2025).")
  const apaBib = core.formatBibliography(printed.items, "apa7");
  assert.doesNotMatch(apaBib[0].text, /^Unknown\./);
  assert.match(apaBib[0].text, /From Aura to Semi Aura.*\(2025\)/);
});

test("autoWeaveEvidenceIntoOutline, Epistemic Readiness Gauge SVG, YAML quoted-comma authors, plain-locator stripping, and 3-arg compileDocx/Latex/Quarto/Typst", () => {
  const summaryMd = [
    "---",
    'citekey: "kato2026adjuvants"',
    'title: "Archival Provenance Ledgers"',
    'authors: ["Kato, Haruka", "Solis, Mateo"]',
    "year: 2026",
    "---",
    "> [!tnt-5]+ Blue (1)",
    "> **Verified passages**",
    '> - "Institutional provenance operates as an authenticating adjuvant." — p. 112',
    "> [!tnt-4]+ Green (1)",
    "> **Verified passages**",
    '> - "Didactic provenance labels elevated perceived agency across cohorts." — p. 113',
    "> [!tnt-2]+ Orange (1)",
    "> **Verified passages**",
    '> - "Skepticism persisted whenever token hashes lacked studio witness records." — p. sec-2',
  ].join("\n");

  const extracted = core.extractEvidenceFromMarkdown(summaryMd, { sourcePath: "_Triage_Reports/kato2026adjuvants.md" });
  assert.equal(extracted.items.length, 3);
  assert.deepEqual(
    extracted.items[0].authors.map((a) => `${a.family}, ${a.given}`),
    ["Kato, Haruka", "Solis, Mateo"]
  );
  assert.equal(extracted.items[0].text, "Institutional provenance operates as an authenticating adjuvant.");
  assert.equal(extracted.items[0].page, "112");
  assert.equal(extracted.items[2].text, "Skepticism persisted whenever token hashes lacked studio witness records.");

  const outline0 = core.createOutlineState({ heading: "Provenance Synthesis", authors: "Test Author" });
  const woven = core.autoWeaveEvidenceIntoOutline(outline0, extracted.items, { reassignAll: true });
  assert.equal(woven.assignedCount, 3);

  const md = core.emitOutlineMarkdown(woven.outline, extracted.items, { style: "apa7" });
  assert.match(md, /Institutional provenance operates as an authenticating adjuvant\." \[@kato2026adjuvants, p\. 112\]/);
  assert.doesNotMatch(md, /— p\. 112"/);

  const meters = core.computeEpistemicMeters(extracted.items, { outline: woven.outline, referenceYear: 2026 });
  const svgDark = core.renderEpistemicReadinessGaugeSVG(meters, { theme: "dark" });
  const svgLight = core.renderEpistemicReadinessGaugeSVG(meters, { theme: "light" });
  assert.ok(svgDark.startsWith("<svg") && svgDark.includes("</svg>"));
  assert.ok(svgLight.startsWith("<svg") && svgLight.includes("</svg>"));

  const docx = core.compileDocx(md, extracted.items, { title: "Provenance Synthesis", style: "apa7", embedZoteroFields: true });
  assert.ok(docx.bytes.length > 2000);
  assert.equal(docx.stats.zoteroFieldCodes, true);
  assert.equal(docx.stats.citations, 3);

  const tex = core.compileLatex(md, extracted.items, { title: "Provenance Synthesis" });
  assert.match(tex.bib, /author = \{Kato, Haruka and Solis, Mateo\}/);
  const qmd = core.compileQuarto(md, extracted.items, { title: "Provenance Synthesis" });
  assert.match(qmd.qmd, /title: "Provenance Synthesis"/);
  const typ = core.compileTypst(md, extracted.items, { title: "Provenance Synthesis" });
  assert.match(typ.typ, /#cite\(<kato2026adjuvants>/);
});

test("Wave 1: importDocxCommentsToMarkdown and critiqueCardsFromDocxComments reject Share Kit .zip and REFI-QDA .qdpx archives missing word/document.xml", () => {
  const shareKitZip = core.buildZip([
    { name: "00_START_HERE.md", data: "# Colleague Share Kit\nWelcome." },
    { name: "01_Methodology_Pack/Methodology_Pack.md", data: "# Methodology Pack" },
  ]);
  const qdpxZip = core.buildZip([
    { name: "project.qde", data: '<?xml version="1.0"?><Project xmlns="urn:QDA-XML:project:1.0"/>' },
    { name: "codebook.qdc", data: '<?xml version="1.0"?><CodeBook xmlns="urn:QDA-XML:codebook:1.0"/>' },
  ]);
  const arbitraryZip = core.buildZip([
    { name: "notes/readme.txt", data: "Not an OOXML Word manuscript." },
  ]);

  assert.throws(
    () => core.importDocxCommentsToMarkdown(shareKitZip, "# Draft\nParagraph text."),
    /missing word\/document\.xml.*Colleague Share Kit.*Command Center/i
  );
  assert.throws(
    () => core.critiqueCardsFromDocxComments(shareKitZip),
    /missing word\/document\.xml.*Colleague Share Kit.*Command Center/i
  );

  assert.throws(
    () => core.importDocxCommentsToMarkdown(qdpxZip, "# Draft\nParagraph text."),
    /missing word\/document\.xml.*REFI-QDA.*\.qdpx.*Qualitative Studio/i
  );
  assert.throws(
    () => core.critiqueCardsFromDocxComments(qdpxZip),
    /missing word\/document\.xml.*REFI-QDA.*\.qdpx.*Qualitative Studio/i
  );

  assert.throws(
    () => core.importDocxCommentsToMarkdown(arbitraryZip, "# Draft\nParagraph text."),
    /missing word\/document\.xml/i
  );
  assert.throws(
    () => core.critiqueCardsFromDocxComments(arbitraryZip),
    /missing word\/document\.xml/i
  );
});

test("Wave 1: compileCleanMarkdown matches .docx and .typ in-text citation occurrence counts across repeated citekeys", () => {
  const items = [
    core.normalizeEvidenceItem({
      id: "ev-a1",
      citekey: "alpha2025",
      workTitle: "Provenance Anchors in Qualitative Synthesis",
      authors: [{ family: "Alpha", given: "Ada" }],
      year: 2025,
      page: "12",
      text: "First passage from Alpha.",
    }),
    core.normalizeEvidenceItem({
      id: "ev-b1",
      citekey: "beta2024",
      workTitle: "Epistemic Balance Metrics",
      authors: [{ family: "Beta", given: "Bruno" }],
      year: 2024,
      page: "44",
      text: "Counterpoint from Beta.",
    }),
  ];
  const repeatedMd = [
    "# Repeated Citation Count Check",
    "",
    "Initial framing cites Alpha [@alpha2025, p. 12] alongside Beta [@beta2024, p. 44].",
    "",
    "A second paragraph revisits Alpha [@alpha2025, p. 18] and contrasts Beta [@beta2024, p. 45] before closing with Alpha [@alpha2025, p. 22].",
  ].join("\n");

  const docx = core.compileDocx(repeatedMd, items, { title: "Citation Parity", style: "apa7" });
  const typ = core.compileTypst(repeatedMd, items, { title: "Citation Parity", style: "apa7" });
  const cleanMd = core.compileCleanMarkdown(repeatedMd, items, { title: "Citation Parity", style: "apa7", includeReferences: true });

  assert.equal(docx.stats.citations, 5);
  assert.equal(typ.stats.citations, 5);
  assert.equal(cleanMd.stats.citations, docx.stats.citations, "compileCleanMarkdown must count all 5 in-text citation occurrences");
  assert.equal(cleanMd.stats.citations, typ.stats.citations, "compileCleanMarkdown must match Typst in-text citation count");
  assert.equal(cleanMd.stats.references, 2, "Unique bibliography entries remain 2");
});

test("Wave 1: EvidenceLoomPlugin Chronicle L3.5 report, Share Kit _Loom_Staging exclusion, and unchopped -response-to-reviewers slug", async () => {
  const Module = require("node:module");
  class TFile {
    constructor(p) {
      this.path = p;
      this.name = p.split("/").pop();
      this.basename = this.name.replace(/\.[^.]+$/, "");
      this.extension = this.name.split(".").pop();
    }
  }
  const notices = [];
  const writtenBin = {};
  const mockObsidian = {
    Plugin: class { constructor(app, manifest) { this.app = app; this.manifest = manifest; } },
    ItemView: class {},
    Modal: class {},
    Notice: class { constructor(m) { notices.push(m); } },
    Setting: class {},
    PluginSettingTab: class {},
    MarkdownView: class {},
    TFile,
    normalizePath: (p) => String(p || "").replace(/\/+/g, "/").replace(/^\/|\/$/g, ""),
    setIcon: () => {},
  };
  const origLoad = Module._load;
  Module._load = function (req, ...rest) {
    return req === "obsidian" ? mockObsidian : origLoad.call(this, req, ...rest);
  };
  let EvidenceLoomPlugin;
  try {
    delete require.cache[require.resolve("../src/main.js")];
    EvidenceLoomPlugin = require("../src/main.js");
  } finally {
    Module._load = origLoad;
  }

  const vaultFiles = [
    new TFile("_Manuscripts/_Loom_Staging/loom-staging-draft.md"),
    new TFile("_Manuscripts/CustomStaging/draft.md"),
    new TFile("_Manuscripts/final-manuscript.docx"),
  ];
  const app = {
    vault: {
      getFiles: () => vaultFiles,
      getAbstractFileByPath: () => true,
      createFolder: async () => {},
      createBinary: async (p, buf) => { writtenBin[p] = buf; return new TFile(p); },
      modifyBinary: async (f, buf) => { writtenBin[f.path] = buf; return f; },
    },
    workspace: { getLeavesOfType: () => [] },
  };
  const plugin = new EvidenceLoomPlugin(app, { id: "evidence-loom", version: "1.2.0" });
  plugin.settings = {
    outputFolder: "_Manuscripts",
    stagingFolder: "_Manuscripts/CustomStaging",
    defaultStyle: "apa7",
  };
  const demo = core.buildDemoWorkspace();
  plugin.state = {
    isDemoMode: false,
    outline: demo.outline,
    items: demo.items,
    evidenceById: new Map(demo.items.map((it) => [it.id, it])),
    rebuttal: {
      manuscriptTitle: "A Very Long Constructivist Qualitative Investigation of Archival Provenance Adjuvants Across Digital Milieus",
      journalName: "Qualitative Inquiry",
      cards: core.buildSampleRebuttalCards(),
    },
  };

  // 1. Chronicle L3.5 report
  const rep = plugin.getChronicleLevelReport();
  assert.equal(rep.levelCode, "L3.5");
  assert.equal(rep.hasRun, true);
  assert.equal(rep.metrics.manuscriptSections, demo.outline.sections.length);
  assert.equal(rep.metrics.evidenceCards, demo.items.length);
  assert.ok(rep.metrics.assignedCards > 0);
  assert.equal(rep.metrics.rebuttalCards, 3);
  assert.ok(rep.headline.includes("R&R cards"));

  // 2. stageExportsInShareKit excludes _Loom_Staging/ and custom stagingFolder
  let stagedPaths = null;
  globalThis.window = globalThis.window || {};
  globalThis.window.__researcherSuiteRegistry = {
    stageAssetsInShareKit: async (paths) => { stagedPaths = paths; },
  };
  await plugin.stageExportsInShareKit();
  assert.deepEqual(stagedPaths, ["_Manuscripts/final-manuscript.docx"]);

  // 3. exportRebuttalPacket preserves full -response-to-reviewers suffix on long titles
  const rebFile = await plugin.exportRebuttalPacket("docx");
  assert.ok(rebFile.path.endsWith("-response-to-reviewers.docx"), `Expected full -response-to-reviewers.docx suffix, got ${rebFile.path}`);
  delete globalThis.window.__researcherSuiteRegistry;
});

test("W2-FA-26, W2-FA-53, W2-FA-55: ZIP hardening + lazy UTF-8 decode, UTF-8 BOM frontmatter, and single-pass escapeLatex / formatBibtexEntry", () => {
  const zlib = require("node:zlib");

  // W2-FA-53: UTF-8 BOM frontmatter parsing & stripping
  const bomMd = "\uFEFF---\ntitle: \"BOM Manuscript\"\nstance: supporting\n---\n\n# Body Heading\nContent.";
  const parsedFm = core.parseFrontmatterBlock(bomMd);
  assert.equal(parsedFm.frontmatter.title, "BOM Manuscript");
  assert.equal(parsedFm.frontmatter.stance, "supporting");
  assert.match(parsedFm.body, /# Body Heading/);
  const stripped = core.stripYamlFrontmatter(bomMd);
  assert.equal(stripped.frontmatter.title, "BOM Manuscript");
  assert.doesNotMatch(stripped.body, /BOM Manuscript/);
  assert.match(stripped.body, /# Body Heading/);

  // W2-FA-55: Single-pass escapeLatex must NOT double-escape \textbackslash{}
  assert.equal(
    core.escapeLatex("C:\\dir\\file & 50% $10 #1 _a {b} ~^"),
    "C:\\textbackslash{}dir\\textbackslash{}file \\& 50\\% \\$10 \\#1 \\_a \\{b\\} \\textasciitilde{}\\textasciicircum{}"
  );
  assert.equal(core.escapeLatex("\\").includes("\\textbackslash\\{\\}"), false);

  // W2-FA-55: formatBibtexEntry escapes unbalanced braces, %, #, & while preserving balanced {NFT}
  const bib = core.formatBibtexEntry({
    citekey: "smith2026",
    authors: [{ literal: "Arts & Sciences Institute" }],
    workTitle: "{NFT} Value: 50% #1 {Unclosed & Stray}",
    containerTitle: "Journal of A & B}",
    year: 2026,
  });
  assert.match(bib, /author = \{Arts \\& Sciences Institute\}/);
  assert.match(bib, /title = \{\{NFT\} Value: 50\\% \\#1 \{Unclosed \\& Stray\}\}/);
  assert.match(bib, /journal = \{Journal of A \\& B\\\}\}/);

  const bibUnclosed = core.formatBibtexEntry({
    citekey: "unclosed2026",
    workTitle: "Open {brace only",
  });
  assert.match(bibUnclosed, /title = \{Open \\\{brace only\}/);

  // W2-FA-26: ZIP hardening + lazy UTF-8 getter
  function makeCustomZip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const ent of entries) {
      const nameBytes = Buffer.from(ent.name, "utf8");
      const compData = Buffer.from(ent.compData);
      const method = ent.method || 0;
      const uncompSize = ent.uncompSize != null ? ent.uncompSize : compData.length;
      const localOff = ent.overrideLocalOff != null ? ent.overrideLocalOff : offset;
      if (ent.overrideLocalOff == null) {
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(method, 8);
        lh.writeUInt32LE(ent.crc || 0, 14);
        lh.writeUInt32LE(compData.length, 18);
        lh.writeUInt32LE(uncompSize, 22);
        lh.writeUInt16LE(nameBytes.length, 26);
        locals.push(lh, nameBytes, compData);
        offset += lh.length + nameBytes.length + compData.length;
      }
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(method, 10);
      ch.writeUInt32LE(ent.crc || 0, 16);
      ch.writeUInt32LE(compData.length, 20);
      ch.writeUInt32LE(uncompSize, 24);
      ch.writeUInt16LE(nameBytes.length, 28);
      ch.writeUInt32LE(localOff, 42);
      centrals.push(ch, nameBytes);
    }
    const cdBuf = Buffer.concat(centrals);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...locals, cdBuf, eocd]));
  }

  // Lazy UTF-8 getter verified via property descriptor
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const validZip = makeCustomZip([
    { name: "word/media/image1.png", compData: pngBytes, crc: core.crc32(pngBytes) },
    { name: "word/document.xml", compData: Buffer.from("<w:document/>"), crc: core.crc32(Buffer.from("<w:document/>")) },
  ]);
  const parsedEntries = core.parseZipEntries(validZip);
  assert.equal(parsedEntries.length, 2);
  const imgEntry = parsedEntries.find((e) => e.name === "word/media/image1.png");
  const desc = Object.getOwnPropertyDescriptor(imgEntry, "text");
  assert.equal(typeof desc.get, "function", ".text must be a lazy getter");
  assert.equal(typeof imgEntry.getText, "function", ".getText() must exist");
  assert.equal(parsedEntries.find((e) => e.name === "word/document.xml").text, "<w:document/>");

  // ZIP-Slip rejected
  for (const badName of ["../evil.xml", "/etc/passwd", "C:\\evil.xml", "bad\u0000entry.xml"]) {
    const z = makeCustomZip([{ name: badName, compData: Buffer.from("x") }]);
    assert.throws(() => core.parseZipEntries(z), /Unsafe ZIP entry name/);
  }

  // Overlapping localOff rejected
  const overlapZip = makeCustomZip([
    { name: "a.xml", compData: Buffer.from("abc") },
    { name: "b.xml", compData: Buffer.from("abc"), overrideLocalOff: 0 },
  ]);
  assert.throws(() => core.parseZipEntries(overlapZip), /Overlapping ZIP local header/);

  // >4096 entries rejected
  const eocdMany = Buffer.alloc(22);
  eocdMany.writeUInt32LE(0x06054b50, 0);
  eocdMany.writeUInt16LE(4097, 8);
  eocdMany.writeUInt16LE(4097, 10);
  assert.throws(() => core.parseZipEntries(new Uint8Array(eocdMany)), /entry count exceeds safety limit/);

  // DEFLATE >100x expansion ratio bomb rejected
  const twoMbZeros = Buffer.alloc(2 * 1024 * 1024, 0);
  const deflatedBomb = zlib.deflateRawSync(twoMbZeros);
  const bombZip = makeCustomZip([{ name: "word/document.xml", method: 8, compData: deflatedBomb, uncompSize: 64 }]);
  assert.throws(() => core.parseZipEntries(bombZip), /compression ratio safety limit/);
});

test("Wave 2 Hardening: W2-DR-14, W2-FA-02 (fail-closed IRB), 24, 30, 36, 61, 66, 67, 80", async () => {
  const Module = require("node:module");
  const root = path.join(__dirname, "..");
  const mainSrc = fs.readFileSync(path.join(root, "src", "main.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.doesNotMatch(mainSrc, /innerHTML|outerHTML|insertAdjacentHTML|activeLeaf|\bfetch\(|\u{1F338}|Taxonomy PDF\s+Triage/u);
  assert.doesNotMatch(cssSrc, /!important/);
  assert.doesNotMatch(mainSrc, /\(\?<[=!]/, "Zero regex lookbehinds in src/main.js");

  class MockEl {
    constructor(tag, opts = {}) {
      this.tag = tag;
      this.children = [];
      this.classes = new Set(String(opts.cls || "").split(/\s+/).filter(Boolean));
      this.textContent = opts.text || "";
      this.attrs = Object.assign({}, opts.attr || {});
      this.dataset = {};
      this.listeners = {};
      this.style = { setProperty: () => {} };
      this.value = "";
      this.scrollHeight = 100;
      this.isConnected = true;
      this.parentNode = null;
      this.ownerDocument = null;
      this.classList = {
        add: (c) => this.classes.add(c),
        remove: (c) => this.classes.delete(c),
        contains: (c) => this.classes.has(c),
        toggle: (c, f) => (f ? this.classes.add(c) : this.classes.delete(c)),
      };
    }
    createEl(tag, opts) {
      const el = new MockEl(tag, opts);
      el.parentNode = this;
      el.ownerDocument = this.ownerDocument;
      this.children.push(el);
      return el;
    }
    createDiv(opts) { return this.createEl("div", opts); }
    createSpan(opts) { return this.createEl("span", opts); }
    appendChild(el) { el.parentNode = this; this.children.push(el); return el; }
    addClass(c) { this.classes.add(c); }
    removeClass(c) { this.classes.delete(c); }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === "data-setting-id") this.dataset.settingId = String(v);
    }
    getAttribute(k) { return this.attrs[k] || null; }
    removeAttribute(k) { delete this.attrs[k]; }
    empty() { this.children = []; this.textContent = ""; }
    remove() {
      this.isConnected = false;
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    }
    focus() {}
    contains(target) {
      if (target === this) return true;
      return this.children.some((c) => c.contains(target));
    }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 800 }; }
    addEventListener(n, fn) { (this.listeners[n] = this.listeners[n] || []).push(fn); }
    removeEventListener(n, fn) { this.listeners[n] = (this.listeners[n] || []).filter((f) => f !== fn); }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (sel === ".setting-item" && c.classes.has("setting-item")) out.push(c);
          else if (sel === ".setting-item[data-setting-id]" && c.classes.has("setting-item") && c.dataset.settingId) out.push(c);
          else if (sel === ".el-inline-dialog-backdrop" && c.classes.has("el-inline-dialog-backdrop")) out.push(c);
          else if (sel === ".setting-item-name" && c.classes.has("setting-item-name")) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const docListeners = {};
  const winListeners = {};
  let popRafCalls = 0;
  const mockWin = {
    addEventListener: (k, f) => { (winListeners[k] = winListeners[k] || []).push(f); },
    removeEventListener: (k, f) => { winListeners[k] = (winListeners[k] || []).filter((x) => x !== f); },
    requestAnimationFrame: (fn) => { popRafCalls++; fn(); return popRafCalls; },
  };
  const mockDoc = {
    body: new MockEl("body", { cls: "theme-dark" }),
    defaultView: mockWin,
    addEventListener: (k, f) => { (docListeners[k] = docListeners[k] || []).push(f); },
    removeEventListener: (k, f) => { docListeners[k] = (docListeners[k] || []).filter((x) => x !== f); },
    querySelectorAll: () => [],
    createElement: (tag) => new MockEl(tag),
  };

  class TFile {
    constructor(p, content = "") {
      this.path = p;
      this.name = p.split("/").pop();
      this.basename = this.name.replace(/\.[^.]+$/, "");
      this.extension = this.name.split(".").pop();
      this._content = content;
    }
  }
  const files = new Map();
  const notices = [];
  const commands = {};
  const views = {};
  let settingTab = null;
  const writtenBin = {};
  const writtenTxt = {};

  class Setting {
    constructor(parent) {
      this.settingEl = parent.createDiv({ cls: "setting-item" });
      this.nameEl = this.settingEl.createDiv({ cls: "setting-item-name" });
    }
    setName(n) { this.nameEl.textContent = n; return this; }
    setDesc() { return this; }
    setHeading() { this.settingEl.addClass("setting-item-heading"); return this; }
    addText(fn) { fn({ setPlaceholder() { return this; }, setValue() { return this; }, onChange() { return this; } }); return this; }
    addDropdown(fn) { fn({ addOption() { return this; }, setValue() { return this; }, onChange() { return this; } }); return this; }
    addToggle(fn) { fn({ setValue() { return this; }, onChange() { return this; } }); return this; }
    addSlider(fn) { fn({ setLimits() { return this; }, setValue() { return this; }, setDynamicTooltip() { return this; }, onChange() { return this; } }); return this; }
  }

  const mockObsidian = {
    Plugin: class {
      constructor(app, manifest) { this.app = app; this.manifest = manifest; }
      async loadData() { return {}; }
      async saveData() {}
      registerView(t, f) { views[t] = f; }
      addRibbonIcon() {}
      addSettingTab(t) { settingTab = t; }
      addCommand(c) { commands[c.id] = c; }
      registerEvent() {}
    },
    ItemView: class {
      constructor(leaf) {
        this.leaf = leaf;
        this.contentEl = new MockEl("div");
        this.contentEl.ownerDocument = mockDoc;
      }
      registerEvent() {}
    },
    Modal: class { constructor(app) { this.app = app; this.contentEl = new MockEl("div"); } },
    Notice: class { constructor(m) { notices.push(m); } },
    Setting,
    PluginSettingTab: class {
      constructor(app, plugin) {
        this.app = app;
        this.plugin = plugin;
        this.containerEl = new MockEl("div");
        this.containerEl.ownerDocument = mockDoc;
      }
    },
    MarkdownView: class {},
    TFile,
    normalizePath: (p) => String(p || "").replace(/\/+/g, "/").replace(/^\/|\/$/g, ""),
    setIcon: () => {},
  };

  const origLoad = Module._load;
  Module._load = (req, ...rest) => (req === "obsidian" ? mockObsidian : origLoad.call(this, req, ...rest));
  let EvidenceLoomPlugin;
  try {
    delete require.cache[require.resolve("../src/main.js")];
    EvidenceLoomPlugin = require("../src/main.js");
  } finally {
    Module._load = origLoad;
  }

  const draftNote = new TFile("Drafts/Participant_Interview_Draft.md", "Participant Jose\u0301 Garci\u0301a and Dr. Jane\nDoe plus Al also editorial notes.");
  files.set(draftNote.path, draftNote);
  const irbKeyFile = new TFile(
    "_IRB_Key_Local_Only/pseudonyms.json",
    JSON.stringify({
      schema: "aporia-irb-shield-v1",
      enabled: true,
      entries: [
        { real: "José García", pseudonym: "[P01]" },
        { real: "Dr. Jane Doe", pseudonym: "[P02]" },
        { real: "Al", pseudonym: "[P03]" },
      ],
    })
  );
  files.set(irbKeyFile.path, irbKeyFile);

  const app = {
    vault: {
      on: () => ({}),
      getFiles: () => [...files.values()],
      getMarkdownFiles: () => [...files.values()].filter((f) => f.extension === "md"),
      getAbstractFileByPath: (p) => files.get(p) || null,
      read: async (f) => f._content,
      cachedRead: async (f) => f._content,
      createFolder: async () => {},
      create: async (p, body) => { const f = new TFile(p, body); files.set(p, f); writtenTxt[p] = body; return f; },
      modify: async (f, body) => { f._content = body; writtenTxt[f.path] = body; return f; },
      createBinary: async (p, buf) => { const f = new TFile(p); files.set(p, f); writtenBin[p] = buf; return f; },
      modifyBinary: async (f, buf) => { writtenBin[f.path] = buf; return f; },
    },
    workspace: {
      on: () => ({}),
      getActiveFile: () => draftNote,
      getLeavesOfType: () => [],
      getLeaf: () => ({ setViewState: async () => {}, view: null }),
      revealLeaf: async () => {},
    },
    plugins: { plugins: {} },
  };

  const prevWin = globalThis.window;
  globalThis.window = {};
  const plugin = new EvidenceLoomPlugin(app, { id: "evidence-loom" });
  try {
    await plugin.onload();

    // W2-FA-80: Fallback version synced to 1.4.0
    const regEntry = globalThis.window.__researcherSuiteRegistry.getPlugin("evidence-loom");
    assert.equal(regEntry.version, "1.4.0");
    assert.equal(regEntry.getHealth().version, "1.4.0");

    // W2-FA-24: Commands keep IDs, trim redundant "Evidence Loom" from name
    assert.equal(commands["open-evidence-loom"].id, "open-evidence-loom");
    assert.ok(!/Evidence Loom/i.test(commands["open-evidence-loom"].name));
    assert.equal(commands["open-quick-guide"].id, "open-quick-guide");
    assert.ok(!/Evidence Loom/i.test(commands["open-quick-guide"].name));

    // W2-FA-24 & W2-FA-36: Settings tab has zero <h2> and matches 10/10 getSettingDefinitions()
    settingTab.display();
    const walk = (n, out = []) => { out.push(n); for (const c of n.children || []) walk(c, out); return out; };
    assert.equal(walk(settingTab.containerEl).some((n) => n.tag === "h2"), false, "No manual <h2> in Settings tab");
    for (const def of settingTab.getSettingDefinitions()) {
      const el = settingTab.getElementForDefinition(def);
      assert.ok(el, `Setting definition '${def.id}' ('${def.name}') must resolve`);
      assert.equal(el.dataset.settingId, def.id, `Setting '${def.id}' must match data-setting-id`);
    }

    // W2-FA-61: Command Center notice says Aporia Atelier
    notices.length = 0;
    await plugin.openCommandCenter();
    assert.ok(notices.some((n) => n.includes("Aporia Atelier Command Center")));
    assert.ok(!notices.some((n) => n.includes("Researcher Suite")));

    // W2-FA-02: Qualitative Studio unloaded -> Evidence Loom directly scrubs via irbCore!
    plugin.settings.requireProvenanceGate = false;
    plugin.state.outline.heading = "Interview with Jose\u0301 Garci\u0301a";
    plugin.state.outline.sections[0].prose = "Dr. Jane\nDoe and Al also editorial commentary.";
    const docxFile = await plugin.runGatedExport("docx");
    assert.ok(docxFile && writtenBin[docxFile.path]);
    const docXml = core.parseZipEntries(new Uint8Array(writtenBin[docxFile.path])).find((e) => e.name === "word/document.xml").text;
    assert.ok(docXml.includes("[P01]") && docXml.includes("[P02]") && docXml.includes("[P03]"), "Direct irbCore scrubbing applied to .docx export");
    assert.ok(docXml.includes("also editorial"), "Unicode word boundary preserved");
    assert.ok(!docXml.includes("Jane") && !docXml.includes("Garc"), "Zero participant real names leaked into .docx");

    const compiledMdDocx = await plugin.compileActiveMarkdownNote("docx");
    assert.ok(compiledMdDocx && writtenBin[compiledMdDocx.path]);
    const mdXml = core.parseZipEntries(new Uint8Array(writtenBin[compiledMdDocx.path])).find((e) => e.name === "word/document.xml").text;
    assert.ok(mdXml.includes("[P01]") && mdXml.includes("[P02]") && !mdXml.includes("Jane"));

    // W2-FA-02: Corrupt _IRB_Key_Local_Only/pseudonyms.json MUST fail closed!
    irbKeyFile._content = "{corrupt json!!!";
    const beforeBinCount = Object.keys(writtenBin).length;
    await assert.rejects(() => plugin.runGatedExport("docx"), /IRB Pseudonym Shield fail-closed/);
    await assert.rejects(() => plugin.compileActiveMarkdownNote("docx"), /IRB Pseudonym Shield fail-closed/);
    assert.equal(Object.keys(writtenBin).length, beforeBinCount, "No file written on fail-closed IRB error");
    irbKeyFile._content = JSON.stringify({ schema: "aporia-irb-shield-v1", enabled: true, entries: [] });
    await plugin.refreshVaultIrbStore({ throwOnError: true });

    // W2-DR-14, W2-FA-30, W2-FA-66, W2-FA-67: View activeTab getter, inline dialog keydown cleanup, pointercancel/blur/onClose split resizer, popout RAF
    const view = views["evidence-loom-workspace"]({});
    plugin.settings.activeTab = "outline";
    assert.equal(view.activeTab, "outline");
    view.render();
    assert.ok(popRafCalls > 0, "W2-FA-67: Prose height sync uses host window requestAnimationFrame");

    plugin.settings.activeTab = "compiler";
    assert.equal(view.activeTab, "compiler");

    // W2-FA-30 + B3-W2-FA-24: openAddSectionDialog binds Escape on host window capture & cleans up on re-open, render, and onClose
    view.openAddSectionDialog(() => {});
    assert.equal((winListeners.keydown || []).length, 1);
    view.openAddSectionDialog(() => {});
    assert.equal((winListeners.keydown || []).length, 1, "Re-opening dialog cleans previous keydown listener");
    view.render();
    assert.equal((winListeners.keydown || []).length, 0, "render() cleans inline dialog keydown listener");
    view.openAddSectionDialog(() => {});
    assert.equal((winListeners.keydown || []).length, 1);
    await view.onClose();
    assert.equal((winListeners.keydown || []).length, 0, "onClose() cleans inline dialog keydown listener");

    // W2-FA-66: Drag splitter binds pointercancel + win.blur and tears down on onClose()
    const handle = new MockEl("div");
    handle.ownerDocument = mockDoc;
    const split = new MockEl("div");
    split.ownerDocument = mockDoc;
    view.attachSplitResizer(handle, split, "vertical", () => {});
    handle.listeners.pointerdown[0]({ preventDefault() {} });
    assert.equal(handle.classes.has("is-dragging"), true);
    assert.equal((docListeners.pointermove || []).length, 1);
    assert.equal((docListeners.pointerup || []).length, 1);
    assert.equal((docListeners.pointercancel || []).length, 1);
    assert.equal((winListeners.blur || []).length, 1);
    docListeners.pointercancel[0]();
    assert.equal(handle.classes.has("is-dragging"), false);
    assert.equal((docListeners.pointermove || []).length, 0);
    assert.equal((winListeners.blur || []).length, 0);
    // Start another drag and verify onClose() tears it down
    handle.listeners.pointerdown[0]({ preventDefault() {} });
    assert.equal(handle.classes.has("is-dragging"), true);
    await view.onClose();
    assert.equal(handle.classes.has("is-dragging"), false);
    assert.equal((docListeners.pointermove || []).length, 0);
    assert.equal((winListeners.blur || []).length, 0);
  } finally {
    plugin.onunload();
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});
