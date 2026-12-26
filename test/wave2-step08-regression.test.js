"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Loom = require("../src/core/loom-core.js");

describe("Wave 2 Step 08 Regressions — Evidence Loom Compiler", () => {
  it("B2-W2-FA-54 & FA-78: natbib uses \\citep (zero \\parencite), BibTeX escapes \\ _ $, Typst escapes // and /*, SVG UIDs unique", () => {
    const input = {
      heading: "Study Draft",
      markdown: "See https://doi.org/10.1234/abc /* comment */ details [@smith2024, p. 14].",
      items: [
        {
          id: "c1",
          citekey: "smith2024",
          authors: [{ family: "Smith_A $100\\", given: "J." }],
          workTitle: "Paper_Title 100% \\test",
          year: "2024",
          containerTitle: "Journal_of_Studies",
        },
      ],
    };

    const texRes = Loom.compileLatex(input, { style: "apa7" });
    const tex = texRes.tex;
    assert.ok(tex.includes("\\usepackage{natbib}") && tex.includes("\\citep"));
    assert.equal(tex.includes("\\parencite"), false, "natbib compilation must not emit undefined \\parencite");

    const typRes = Loom.compileTypst(input, { style: "apa7" });
    const typ = typRes.typ;
    assert.equal(/(?<!\\)\/\//.test(typ), false, "Typst output must escape // inside URLs so it is not a comment");
    assert.equal(/(?<!\\)\/\*/.test(typ), false, "Typst output must escape /*");

    assert.ok(texRes.bib.includes("\\_"), "BibTeX escapes underscores");
    assert.ok(texRes.bib.includes("\\$"), "BibTeX escapes dollar signs");
    assert.ok(texRes.bib.includes("\\textbackslash{}"), "BibTeX escapes backslashes so trailing \\ cannot escape closing brace");

    const m1 = Loom.renderLoomLogoBentoSVG("dark");
    const m2 = Loom.renderLoomLogoBentoSVG("dark");
    assert.notEqual(m1, m2, "Loom logo bento SVG must emit unique <defs> IDs");
    const g1 = Loom.renderEpistemicReadinessGaugeSVG({ readinessScore: 82, neff: 4, distinctWorks: 5 }, { theme: "dark" });
    assert.ok(g1.includes("<svg") && g1.includes("82"));
  });
});
