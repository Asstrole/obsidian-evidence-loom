/* Evidence Loom Core Engine (MIT) — pure JS, zero DOM, zero Node built-ins, zero lookbehinds. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.EvidenceLoomCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  // ── Constants & Canonical Defaults ───────────────────────────────────────────

  const SENTINEL_CMT_START = "\uE001LOOMCMT:";
  const SENTINEL_CMT_END = "\uE002";
  const SENTINEL_CITE_START = "\uE003LOOMCITE:";
  const SENTINEL_CITE_END = "\uE004";
  const SENTINEL_CODE_START = "\uE005LOOMCODE:";
  const SENTINEL_CODE_END = "\uE006";

  const DEFAULT_TAXONOMY_SLOTS = [
    { num: 1, id: "yellow", hex: "#FFD400", name: "Yellow", label: "Noteworthy, Emphasis, Directives", dot: "\u25CF" },
    { num: 2, id: "orange", hex: "#F19837", name: "Orange", label: "Questions, Ethics, Conflict, Doubt", dot: "\u25CF" },
    { num: 3, id: "red", hex: "#FF6666", name: "Red", label: "Consequential Emphasis, Imperatives", dot: "\u25CF" },
    { num: 4, id: "green", hex: "#5FB236", name: "Green", label: "Results, Findings, Outcomes", dot: "\u25CF" },
    { num: 5, id: "blue", hex: "#2EA8E5", name: "Blue", label: "Framework, Theories, Concepts", dot: "\u25CF" },
    { num: 6, id: "violet", hex: "#9956BE", name: "Deep Violet", label: "Purpose, Methods, Procedures", dot: "\u25CF" },
    { num: 7, id: "magenta", hex: "#E56EEE", name: "Bright Magenta", label: "Knowledge Gaps, Further Research", dot: "\u25CF" },
    { num: 8, id: "gray", hex: "#7E8386", name: "Slate Gray", label: "Literature Context, Abstracts", dot: "\u25CF" },
    { num: 9, id: "white", hex: "#FFFFFF", name: "Pure White", label: "Standout Emphasis", dot: "\u25CF" },
  ];

  const DEFAULT_OUTLINE_SECTIONS = [
    {
      id: "sec-2-1",
      code: "\u00A72.1",
      heading: "Theoretical Foundations & Scope",
      description: "Anchor conceptual definitions, core frameworks, and analytical boundaries.",
      objectiveId: "OBJ-1",
      slotNum: 5,
      prose: "",
      itemIds: [],
    },
    {
      id: "sec-2-2",
      code: "\u00A72.2",
      heading: "Empirical Evidence & Convergent Findings",
      description: "Synthesize replicated empirical outcomes and primary evidentiary claims.",
      objectiveId: "OBJ-2",
      slotNum: 4,
      prose: "",
      itemIds: [],
    },
    {
      id: "sec-2-3",
      code: "\u00A72.3",
      heading: "Dialectical Tensions & Competing Views",
      description: "Juxtapose contradictory findings, normative debates, and boundary failures.",
      objectiveId: "OBJ-3",
      slotNum: 2,
      prose: "",
      itemIds: [],
    },
    {
      id: "sec-2-4",
      code: "\u00A72.4",
      heading: "Methodological Traditions & Limitations",
      description: "Compare study designs, sampling protocols, and instrument limitations.",
      objectiveId: "OBJ-4",
      slotNum: 6,
      prose: "",
      itemIds: [],
    },
    {
      id: "sec-2-5",
      code: "\u00A72.5",
      heading: "Open Gaps & Synthesis Bridges",
      description: "Highlight unresolved questions and structural bridges motivating this study.",
      objectiveId: "OBJ-5",
      slotNum: 7,
      prose: "",
      itemIds: [],
    },
  ];

  const AUDIT_SEVERITY = {
    retracted: 4,
    concern: 3,
    "preprint-upgraded": 2,
    warn: 1,
    pass: 0,
    unknown: -1,
  };

  const VALID_STANCES = ["supporting", "contrasting", "methodological", "neutral"];
  const VALID_KINDS = ["quote", "dialectical-pair", "constellation-bridge", "note-claim"];

  // ── Pure-JS Utilities ────────────────────────────────────────────────────────

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function roundTo(num, decimals) {
    const d = decimals == null ? 2 : decimals;
    const f = Math.pow(10, d);
    return Math.round(num * f) / f;
  }

  function cleanStr(val) {
    return val == null ? "" : String(val).replace(/\s+/g, " ").trim();
  }

  function normalizeCitekey(raw) {
    return String(raw || "")
      .trim()
      .replace(/^@+/, "")
      .replace(/[,;:\s]+$/g, "")
      .replace(/\s+/g, "_");
  }

  function parseYear(raw) {
    if (raw == null || raw === "") return null;
    if (typeof raw === "number" && Number.isFinite(raw)) {
      const y = Math.floor(raw);
      return y >= 1400 && y <= 2150 ? y : null;
    }
    const m = /(1[4-9]\d{2}|20\d{2}|21\d{2})/.exec(String(raw));
    return m ? Number(m[1]) : null;
  }

  function parseAuthorName(raw) {
    if (!raw) return null;
    if (typeof raw === "object") {
      if (raw.family || raw.given) {
        return {
          family: cleanStr(raw.family || ""),
          given: cleanStr(raw.given || ""),
          literal: cleanStr(raw.literal || ""),
        };
      }
      if (raw.literal) {
        return { family: "", given: "", literal: cleanStr(raw.literal) };
      }
      if (raw.lastName || raw.firstName) {
        return {
          family: cleanStr(raw.lastName || ""),
          given: cleanStr(raw.firstName || ""),
          literal: "",
        };
      }
      return null;
    }
    const s = cleanStr(raw).replace(/^\[\[/, "").replace(/\]\]$/, "");
    if (!s) return null;
    if (s.includes(",")) {
      const idx = s.indexOf(",");
      const family = cleanStr(s.slice(0, idx));
      const given = cleanStr(s.slice(idx + 1));
      return { family, given, literal: "" };
    }
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return { family: parts[0], given: "", literal: "" };
    }
    const family = parts[parts.length - 1];
    const given = parts.slice(0, -1).join(" ");
    return { family, given, literal: "" };
  }

  function parseAuthorList(raw) {
    if (!raw) return [];
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return [];
      if (s.includes(";")) {
        list = s.split(";");
      } else if (/\s+and\s+/i.test(s) || /\s*&\s*/.test(s)) {
        list = s.split(/\s+and\s+|\s*&\s*/i);
      } else {
        list = [s];
      }
    } else {
      list = [raw];
    }
    const out = [];
    for (const entry of list) {
      const parsed = parseAuthorName(entry);
      if (parsed && (parsed.family || parsed.literal)) out.push(parsed);
    }
    return out;
  }

  function getGivenInitials(given, withPeriods) {
    if (!given) return "";
    const parts = String(given)
      .split(/[\s]+/)
      .filter(Boolean);
    const out = [];
    for (const p of parts) {
      if (p.includes("-")) {
        const sub = p
          .split("-")
          .filter(Boolean)
          .map((seg) => seg[0].toUpperCase() + (withPeriods ? "." : ""));
        out.push(sub.join("-"));
      } else {
        out.push(p[0].toUpperCase() + (withPeriods ? "." : ""));
      }
    }
    return out.join(withPeriods ? " " : "");
  }

  function getAuthorDisplayFamily(author) {
    if (!author) return "Unknown";
    return author.family || author.literal || "Unknown";
  }

  function normalizeAuditStatus(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return "unknown";
    if (s === "retracted" || s === "retraction") return "retracted";
    if (s === "concern" || s === "erratum" || s === "expression-of-concern") return "concern";
    if (s === "preprint-upgraded" || s === "preprint-superseded" || s === "preprint") return "preprint-upgraded";
    if (s === "warn" || s === "warning" || s === "variance" || s === "wrong-page" || s === "unverified") return "warn";
    if (s === "pass" || s === "ok" || s === "verified" || s === "safe") return "pass";
    return "unknown";
  }

  function inferStanceFromSlot(slotNum) {
    const n = Number(slotNum);
    if (n === 4) return "supporting";
    if (n === 2 || n === 3) return "contrasting";
    if (n === 6) return "methodological";
    return "neutral";
  }

  function normalizeStance(raw, slotNum) {
    const s = String(raw || "").trim().toLowerCase();
    if (VALID_STANCES.includes(s)) return s;
    if (s === "support" || s === "supports" || s === "converges" || s === "corroborates") return "supporting";
    if (s === "contrast" || s === "contrasts" || s === "contradicts" || s === "friction" || s === "opposes") return "contrasting";
    if (s === "method" || s === "methods" || s === "methodology" || s === "design") return "methodological";
    if (s === "mention" || s === "mentions" || s === "background" || s === "context") return "neutral";
    return inferStanceFromSlot(slotNum);
  }

  function normalizeKind(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (VALID_KINDS.includes(s)) return s;
    if (s === "pair" || s === "dialectical" || s === "dialectical-clash" || s === "clash") return "dialectical-pair";
    if (s === "bridge" || s === "swanson" || s === "swanson-abc" || s === "gap-resolved") return "constellation-bridge";
    if (s === "claim" || s === "note") return "note-claim";
    return "quote";
  }

  function normalizeEvidenceItem(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const slotNum = src.slot != null && src.slot !== "" ? clamp(Math.floor(Number(src.slot)), 1, 9) : null;
    const slot = slotNum && Number.isFinite(slotNum) ? slotNum : null;
    const authors = parseAuthorList(src.authors || src.author || src.creators);
    const citekey = normalizeCitekey(src.citekey || src.citationKey || src.citation_key || src.id || "unknown");
    const counterCitekey = src.counterCitekey ? normalizeCitekey(src.counterCitekey) : "";
    const counterAuthors = src.counterAuthors ? parseAuthorList(src.counterAuthors) : [];
    const year = parseYear(src.year != null ? src.year : src.date);
    const kind = normalizeKind(src.kind);
    const stance = normalizeStance(src.stance, slot);
    const auditStatus = normalizeAuditStatus(src.auditStatus || src.tct_audit || src.audit);
    const auditScore = src.auditScore != null && Number.isFinite(Number(src.auditScore)) ? clamp(Math.round(Number(src.auditScore)), 0, 100) : null;
    const id = cleanStr(src.id || `${citekey}-${kind}-${String(src.page || "0").replace(/\s+/g, "")}-${Math.abs(hashSimple(String(src.text || ""))) % 9973}`);
    return {
      id,
      kind,
      text: String(src.text || "").trim(),
      counterText: String(src.counterText || "").trim(),
      citekey,
      counterCitekey,
      page: cleanStr(src.page || src.pageLabel || ""),
      counterPage: cleanStr(src.counterPage || ""),
      workTitle: cleanStr(src.workTitle || src.itemTitle || src.sourceTitle || ""),
      authors,
      counterAuthors,
      year,
      counterYear: parseYear(src.counterYear),
      containerTitle: cleanStr(src.containerTitle || src.journal || src.publicationTitle || ""),
      volume: cleanStr(src.volume || ""),
      issue: cleanStr(src.issue || ""),
      pages: cleanStr(src.pages || ""),
      publisher: cleanStr(src.publisher || ""),
      doi: cleanStr(src.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
      url: cleanStr(src.url || ""),
      type: cleanStr(src.type || (src.containerTitle || src.journal ? "article-journal" : "book")) || "article-journal",
      lab: cleanStr(src.lab || src.affiliation || src.institution || ""),
      stance,
      slot,
      objectiveId: cleanStr(src.objectiveId || src.objective || ""),
      auditStatus,
      auditScore,
      sourcePath: cleanStr(src.sourcePath || ""),
      comment: String(src.comment || "").trim(),
      pivot: cleanStr(src.pivot || ""),
      zoteroItemKey: cleanStr(src.zoteroItemKey || src.zoteroKey || ""),
    };
  }

  function hashSimple(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function unquoteYaml(val) {
    const s = String(val || "").trim();
    if ((s.startsWith("\"") && s.endsWith("\"")) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1).replace(/\\"/g, "\"").replace(/\\\\/g, "\\");
    }
    return s;
  }

  function parseFrontmatterBlock(markdown) {
    const src = String(markdown || "");
    if (!src.startsWith("---")) return { frontmatter: {}, body: src };
    const lines = src.split(/\r?\n/);
    if (lines[0].trim() !== "---") return { frontmatter: {}, body: src };
    let endIdx = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === "---" || lines[i].trim() === "...") {
        endIdx = i;
        break;
      }
    }
    if (endIdx < 0) return { frontmatter: {}, body: src };
    const fm = {};
    let currentKey = null;
    for (let i = 1; i < endIdx; i++) {
      const line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const listMatch = /^\s*-\s+(.*)$/.exec(line);
      if (listMatch && currentKey) {
        if (!Array.isArray(fm[currentKey])) fm[currentKey] = [];
        fm[currentKey].push(unquoteYaml(listMatch[1]));
        continue;
      }
      const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
      if (kv) {
        const key = kv[1];
        const rawVal = kv[2].trim();
        currentKey = key;
        if (!rawVal) {
          fm[key] = [];
        } else if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
          const inner = rawVal.slice(1, -1).trim();
          fm[key] = inner ? inner.split(",").map((x) => unquoteYaml(x)) : [];
        } else if (/^-?\d+(?:\.\d+)?$/.test(rawVal)) {
          fm[key] = Number(rawVal);
        } else if (rawVal === "true" || rawVal === "false") {
          fm[key] = rawVal === "true";
        } else {
          fm[key] = unquoteYaml(rawVal);
        }
      }
    }
    return { frontmatter: fm, body: lines.slice(endIdx + 1).join("\n") };
  }

  function extractInlinePageAndKey(line) {
    const out = { citekey: "", page: "" };
    const keyMatch = /\[@([A-Za-z0-9_.:-]+)(?:,\s*pp?\.\s*([0-9ivxlcdmIVXLCDM\-–]+))?\]/.exec(line);
    if (keyMatch) {
      out.citekey = normalizeCitekey(keyMatch[1]);
      out.page = cleanStr(keyMatch[2] || "");
      return out;
    }
    const pageMatch = /\bpp?\.\s*([0-9ivxlcdmIVXLCDM]+(?:\s*[-–]\s*[0-9ivxlcdmIVXLCDM]+)?)/i.exec(line);
    if (pageMatch) out.page = cleanStr(pageMatch[1]);
    const atMatch = /@([A-Za-z][A-Za-z0-9_.:-]*\d{4}[A-Za-z0-9_]*)/.exec(line);
    if (atMatch) out.citekey = normalizeCitekey(atMatch[1]);
    return out;
  }

  function extractEvidenceFromMarkdown(markdown, meta) {
    const parsed = parseFrontmatterBlock(markdown);
    const externalFm = meta && meta.frontmatter && typeof meta.frontmatter === "object" ? meta.frontmatter : {};
    const fm = Object.assign({}, parsed.frontmatter, externalFm);
    const sourcePath = cleanStr((meta && meta.sourcePath) || "");
    const baseName = sourcePath ? sourcePath.split("/").pop().replace(/\.md$/i, "") : "source";
    const defaultCitekey = normalizeCitekey(fm.citationKey || fm.citekey || fm.citation_key || baseName);
    const baseMeta = {
      citekey: defaultCitekey,
      workTitle: cleanStr(fm.workTitle || fm.title || baseName),
      authors: parseAuthorList(fm.authors || fm.author || fm.creators),
      year: parseYear(fm.year != null ? fm.year : fm.date),
      containerTitle: cleanStr(fm.containerTitle || fm.journal || fm.publicationTitle || ""),
      volume: cleanStr(fm.volume || ""),
      issue: cleanStr(fm.issue || ""),
      pages: cleanStr(fm.pages || ""),
      publisher: cleanStr(fm.publisher || ""),
      doi: cleanStr(fm.doi || fm.DOI || ""),
      url: cleanStr(fm.url || ""),
      type: cleanStr(fm.type || fm.itemType || ""),
      lab: cleanStr(fm.lab || fm.affiliation || fm.institution || ""),
      auditStatus: normalizeAuditStatus(fm.tct_audit || fm.auditStatus),
      auditScore: fm.tct_audit_score != null ? Number(fm.tct_audit_score) : null,
      objectiveId: cleanStr(fm.objectiveId || fm.objective || ""),
      sourcePath,
      zoteroItemKey: cleanStr(fm["zotero-key"] || fm.zotero_key || fm.zoteroKey || ""),
    };

    const lines = parsed.body.split(/\r?\n/);
    const items = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const callout = /^>\s*\[!([A-Za-z0-9_-]+)\]\s*(.*)$/.exec(line);
      if (callout) {
        const type = callout[1].toLowerCase();
        const headerRest = callout[2].trim();
        const block = [];
        let j = i + 1;
        while (j < lines.length && /^>/.test(lines[j])) {
          block.push(lines[j].replace(/^>\s?/, ""));
          j++;
        }
        const joined = block.join("\n").trim();
        const tntMatch = /^tnt-([1-9])$/.exec(type);
        if (tntMatch) {
          const slotNum = Number(tntMatch[1]);
          const bodyLines = joined.split(/\r?\n/);
          const quoteParts = [];
          const comments = [];
          let page = "";
          let citekey = defaultCitekey;
          for (const bl of bodyLines) {
            const cmt = /%%([\s\S]*?)%%/.exec(bl);
            if (cmt) comments.push(cmt[1].trim());
            const stripped = bl.replace(/%%[\s\S]*?%%/g, "").trim();
            const metaLine = extractInlinePageAndKey(stripped);
            if (metaLine.page && !page) page = metaLine.page;
            if (metaLine.citekey) citekey = metaLine.citekey;
            if (/^[-*]\s*Comment\s*:/i.test(stripped)) {
              comments.push(stripped.replace(/^[-*]\s*Comment\s*:\s*/i, "").trim());
            } else if (/^[-*]\s*(?:Source|Page|Locator)\s*:/i.test(stripped)) {
              continue;
            } else if (stripped) {
              quoteParts.push(stripped.replace(/^[-*]\s*/, ""));
            }
          }
          const hMeta = extractInlinePageAndKey(headerRest);
          if (!page && hMeta.page) page = hMeta.page;
          if (hMeta.citekey) citekey = hMeta.citekey;
          const text = quoteParts.join(" ").replace(/^["\u201C]|["\u201D]$/g, "").trim();
          if (text) {
            items.push(
              normalizeEvidenceItem(
                Object.assign({}, baseMeta, {
                  id: `${citekey}-tnt${slotNum}-L${i + 1}`,
                  kind: "quote",
                  text,
                  citekey,
                  page,
                  slot: slotNum,
                  stance: inferStanceFromSlot(slotNum),
                  comment: comments.join(" ").trim(),
                })
              )
            );
          }
        } else if (type === "quote" || type === "cite") {
          const bullets = block.filter((bl) => /^\s*[-*]\s+/.test(bl));
          if (bullets.length >= 2) {
            const b1 = bullets[0].replace(/^\s*[-*]\s+/, "").trim();
            const b2 = bullets[1].replace(/^\s*[-*]\s+/, "").trim();
            const m1 = extractInlinePageAndKey(b1);
            const m2 = extractInlinePageAndKey(b2);
            items.push(
              normalizeEvidenceItem(
                Object.assign({}, baseMeta, {
                  id: `${m1.citekey || defaultCitekey}-pair-L${i + 1}`,
                  kind: "dialectical-pair",
                  text: b1.replace(/\[@[^\]]+\]/g, "").trim(),
                  counterText: b2.replace(/\[@[^\]]+\]/g, "").trim(),
                  citekey: m1.citekey || defaultCitekey,
                  counterCitekey: m2.citekey || "",
                  page: m1.page,
                  counterPage: m2.page,
                  stance: "contrasting",
                  slot: 2,
                  comment: headerRest,
                })
              )
            );
          } else if (joined) {
            const m = extractInlinePageAndKey(headerRest + " " + joined);
            const cmt = /%%([\s\S]*?)%%/.exec(joined);
            items.push(
              normalizeEvidenceItem(
                Object.assign({}, baseMeta, {
                  id: `${m.citekey || defaultCitekey}-q-L${i + 1}`,
                  kind: "quote",
                  text: joined.replace(/%%[\s\S]*?%%/g, "").replace(/\[@[^\]]+\]/g, "").trim(),
                  citekey: m.citekey || defaultCitekey,
                  page: m.page,
                  stance: normalizeStance(fm.stance, null),
                  comment: cmt ? cmt[1].trim() : "",
                })
              )
            );
          }
        } else if (type === "bridge" || type === "swanson" || type === "constellation-bridge") {
          const m = extractInlinePageAndKey(headerRest + " " + joined);
          const pivotMatch = /pivot\s*:\s*([^\n|]+)/i.exec(headerRest + "\n" + joined);
          items.push(
            normalizeEvidenceItem(
              Object.assign({}, baseMeta, {
                id: `${m.citekey || defaultCitekey}-bridge-L${i + 1}`,
                kind: "constellation-bridge",
                text: joined.replace(/%%[\s\S]*?%%/g, "").trim() || headerRest,
                citekey: m.citekey || defaultCitekey,
                page: m.page,
                pivot: pivotMatch ? cleanStr(pivotMatch[1]) : cleanStr(headerRest),
                stance: "neutral",
                slot: 7,
              })
            )
          );
        }
        i = j;
        continue;
      }

      if (/^>\s+/.test(line)) {
        const block = [];
        let j = i;
        while (j < lines.length && /^>/.test(lines[j])) {
          block.push(lines[j].replace(/^>\s?/, ""));
          j++;
        }
        const joined = block.join(" ").trim();
        if (joined.split(/\s+/).length >= 4) {
          const m = extractInlinePageAndKey(joined);
          const cmt = /%%([\s\S]*?)%%/.exec(joined);
          items.push(
            normalizeEvidenceItem(
              Object.assign({}, baseMeta, {
                id: `${m.citekey || defaultCitekey}-bq-L${i + 1}`,
                kind: "quote",
                text: joined.replace(/%%[\s\S]*?%%/g, "").replace(/\[@[^\]]+\]/g, "").trim(),
                citekey: m.citekey || defaultCitekey,
                page: m.page,
                stance: normalizeStance(fm.stance, null),
                comment: cmt ? cmt[1].trim() : "",
              })
            )
          );
        }
        i = j;
        continue;
      }

      i++;
    }

    return { frontmatter: fm, items };
  }

  // ── Outline & Evidence Assignment ────────────────────────────────────────────

  function cloneOutline(outline) {
    const src = outline && typeof outline === "object" ? outline : {};
    return {
      heading: cleanStr(src.heading || "Literature Review Manuscript"),
      authors: cleanStr(src.authors || ""),
      sections: Array.isArray(src.sections)
        ? src.sections.map((s) => Object.assign({}, s, { itemIds: Array.isArray(s.itemIds) ? [...s.itemIds] : [] }))
        : [],
    };
  }

  function createOutlineState(opts) {
    const o = opts || {};
    const sections = Array.isArray(o.sections)
      ? o.sections.map((s) => ({
          id: cleanStr(s.id || `sec-${Math.abs(hashSimple(String(s.heading || s.code || "s"))) % 9999}`),
          code: cleanStr(s.code || ""),
          heading: cleanStr(s.heading || "Untitled Section"),
          description: cleanStr(s.description || ""),
          objectiveId: cleanStr(s.objectiveId || ""),
          slotNum: s.slotNum != null ? clamp(Number(s.slotNum), 1, 9) : null,
          prose: String(s.prose || ""),
          itemIds: Array.isArray(s.itemIds) ? [...s.itemIds] : [],
        }))
      : DEFAULT_OUTLINE_SECTIONS.map((s) => Object.assign({}, s, { itemIds: [...s.itemIds] }));
    return {
      heading: cleanStr(o.heading || "Literature Review Manuscript"),
      authors: cleanStr(o.authors || ""),
      sections,
    };
  }

  function addSection(outline, section) {
    const next = cloneOutline(outline);
    const s = section || {};
    const idx = next.sections.length + 1;
    const entry = {
      id: cleanStr(s.id || `sec-custom-${idx}-${Date.now() % 10000}`),
      code: cleanStr(s.code || `\u00A72.${idx}`),
      heading: cleanStr(s.heading || `Section ${idx}`),
      description: cleanStr(s.description || ""),
      objectiveId: cleanStr(s.objectiveId || `OBJ-${idx}`),
      slotNum: s.slotNum != null ? clamp(Number(s.slotNum), 1, 9) : null,
      prose: String(s.prose || ""),
      itemIds: Array.isArray(s.itemIds) ? [...s.itemIds] : [],
    };
    next.sections.push(entry);
    return next;
  }

  function removeSection(outline, sectionId) {
    const next = cloneOutline(outline);
    next.sections = next.sections.filter((s) => s.id !== sectionId);
    return next;
  }

  function reorderSection(outline, sectionId, targetIndex) {
    const next = cloneOutline(outline);
    const fromIdx = next.sections.findIndex((s) => s.id === sectionId);
    if (fromIdx < 0) return next;
    const [moved] = next.sections.splice(fromIdx, 1);
    const clamped = clamp(Math.floor(Number(targetIndex)), 0, next.sections.length);
    next.sections.splice(clamped, 0, moved);
    return next;
  }

  function assignEvidenceToSection(outline, itemId, sectionId, targetIndex) {
    const next = cloneOutline(outline);
    const sec = next.sections.find((s) => s.id === sectionId);
    if (!sec || !itemId) return next;
    const existing = sec.itemIds.indexOf(itemId);
    if (existing >= 0) sec.itemIds.splice(existing, 1);
    if (targetIndex == null || !Number.isFinite(Number(targetIndex))) {
      sec.itemIds.push(itemId);
    } else {
      sec.itemIds.splice(clamp(Math.floor(Number(targetIndex)), 0, sec.itemIds.length), 0, itemId);
    }
    return next;
  }

  function unassignEvidenceFromSection(outline, itemId, sectionId) {
    const next = cloneOutline(outline);
    const sec = next.sections.find((s) => s.id === sectionId);
    if (!sec) return next;
    sec.itemIds = sec.itemIds.filter((id) => id !== itemId);
    return next;
  }

  function moveEvidenceBetweenSections(outline, itemId, fromSectionId, toSectionId, targetIndex) {
    const removed = unassignEvidenceFromSection(outline, itemId, fromSectionId);
    return assignEvidenceToSection(removed, itemId, toSectionId, targetIndex);
  }

  function reorderEvidenceInSection(outline, sectionId, itemId, targetIndex) {
    return assignEvidenceToSection(outline, itemId, sectionId, targetIndex);
  }

  function lookupEvidence(evidenceById, id) {
    if (!evidenceById || !id) return null;
    if (typeof evidenceById.get === "function") return evidenceById.get(id) || null;
    return evidenceById[id] || null;
  }

  function toItemMapById(evidence) {
    const map = new Map();
    if (!evidence) return map;
    if (typeof evidence.forEach === "function" && typeof evidence.get === "function") {
      evidence.forEach((v, k) => map.set(k, v));
      return map;
    }
    if (Array.isArray(evidence)) {
      for (const item of evidence) {
        if (item && item.id) map.set(item.id, item);
      }
      return map;
    }
    if (typeof evidence === "object") {
      for (const k of Object.keys(evidence)) map.set(k, evidence[k]);
    }
    return map;
  }

  function toItemMapByCitekey(evidenceById) {
    const map = new Map();
    const idMap = toItemMapById(evidenceById);
    idMap.forEach((item) => {
      if (!item || !item.citekey) return;
      const key = normalizeCitekey(item.citekey);
      if (!map.has(key)) map.set(key, item);
      if (item.counterCitekey && !map.has(normalizeCitekey(item.counterCitekey))) {
        map.set(normalizeCitekey(item.counterCitekey), {
          citekey: normalizeCitekey(item.counterCitekey),
          authors: item.counterAuthors && item.counterAuthors.length ? item.counterAuthors : [{ family: item.counterCitekey, given: "", literal: "" }],
          year: item.counterYear || item.year,
          workTitle: item.workTitle ? `Counter-source for ${item.workTitle}` : item.counterCitekey,
          containerTitle: "",
          type: "article-journal",
        });
      }
    });
    return map;
  }

  function formatItemCitationTag(citekey, page) {
    const ck = normalizeCitekey(citekey);
    if (!ck) return "";
    return page ? `[@${ck}, p. ${page}]` : `[@${ck}]`;
  }

  function emitSectionDraft(section, evidenceById, opts) {
    const o = opts || {};
    const includeComments = o.includeComments !== false;
    const headingPrefix = o.headingLevel === 1 ? "#" : o.headingLevel === 3 ? "###" : "##";
    const lines = [];
    const label = [section.code, section.heading].filter(Boolean).join(" ").trim();
    lines.push(`${headingPrefix} ${label}`);
    lines.push("");
    if (section.prose && section.prose.trim()) {
      lines.push(section.prose.trim());
      lines.push("");
    }
    const ids = Array.isArray(section.itemIds) ? section.itemIds : [];
    for (const id of ids) {
      const item = lookupEvidence(evidenceById, id);
      if (!item) continue;
      if (item.kind === "dialectical-pair") {
        const tagA = formatItemCitationTag(item.citekey, item.page);
        const tagB = formatItemCitationTag(item.counterCitekey || item.citekey, item.counterPage);
        lines.push(`> **Dialectical Pair:** "${item.text}" ${tagA}`);
        if (item.counterText) {
          lines.push(`> **Counterpoint:** "${item.counterText}" ${tagB}`);
        }
        if (includeComments && item.comment) lines.push(`%% ${item.comment} %%`);
        lines.push("");
      } else if (item.kind === "constellation-bridge") {
        const tag = formatItemCitationTag(item.citekey, item.page);
        const pivotPrefix = item.pivot ? `**Synthesis Bridge (${item.pivot}):** ` : "**Synthesis Bridge:** ";
        lines.push(`${pivotPrefix}${item.text} ${tag}`);
        if (includeComments && item.comment) lines.push(`%% ${item.comment} %%`);
        lines.push("");
      } else if (item.kind === "note-claim") {
        const tag = formatItemCitationTag(item.citekey, item.page);
        lines.push(`${item.text} ${tag}`);
        if (includeComments && item.comment) lines.push(`%% ${item.comment} %%`);
        lines.push("");
      } else {
        const tag = formatItemCitationTag(item.citekey, item.page);
        lines.push(`> "${item.text}" ${tag}`);
        if (includeComments && item.comment) lines.push(`%% ${item.comment} %%`);
        lines.push("");
      }
    }
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function emitOutlineMarkdown(outline, evidenceById, opts) {
    const o = opts || {};
    const style = o.style || "apa7";
    const includeReferences = o.includeReferences !== false;
    const includeFrontmatter = o.includeFrontmatter === true;
    const sections = Array.isArray(outline && outline.sections) ? outline.sections : [];
    const blocks = [];

    if (includeFrontmatter) {
      blocks.push("---");
      blocks.push(`title: "${String(outline.heading || "Manuscript").replace(/"/g, '\\"')}"`);
      if (outline.authors) blocks.push(`author: "${String(outline.authors).replace(/"/g, '\\"')}"`);
      blocks.push(`csl-style: ${style}`);
      blocks.push("---");
      blocks.push("");
    }

    if (outline && outline.heading) {
      blocks.push(`# ${outline.heading}`);
      blocks.push("");
    }
    if (outline && outline.authors) {
      blocks.push(`*${outline.authors}*`);
      blocks.push("");
    }

    for (const sec of sections) {
      blocks.push(emitSectionDraft(sec, evidenceById, Object.assign({}, o, { headingLevel: 2 })));
      blocks.push("");
    }

    if (includeReferences) {
      const citedMap = toItemMapByCitekey(evidenceById);
      const assignedIds = new Set();
      const citedKeys = [];
      for (const sec of sections) {
        for (const id of sec.itemIds || []) {
          assignedIds.add(id);
          const item = lookupEvidence(evidenceById, id);
          if (!item) continue;
          if (item.citekey && !citedKeys.includes(item.citekey)) citedKeys.push(item.citekey);
          if (item.counterCitekey && !citedKeys.includes(item.counterCitekey)) citedKeys.push(item.counterCitekey);
        }
      }
      const refItems = citedKeys.map((k) => citedMap.get(k)).filter(Boolean);
      if (refItems.length) {
        const bib = formatBibliography(refItems, style, { citationOrder: citedKeys });
        blocks.push("## References");
        blocks.push("");
        for (const entry of bib) {
          blocks.push(entry.markdown);
          blocks.push("");
        }
      }
    }

    return blocks.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  // ── Pre-Drafting Epistemic Evidence Meters ───────────────────────────────────

  function quantileSorted(sorted, q) {
    if (!sorted.length) return null;
    if (sorted.length === 1) return sorted[0];
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    if (sorted[base + 1] !== undefined) {
      return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
    }
    return sorted[base];
  }

  function computeSingleMeterSet(items, opts) {
    const o = opts || {};
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    const referenceYear = o.referenceYear != null && Number.isFinite(Number(o.referenceYear)) ? Math.floor(Number(o.referenceYear)) : new Date().getFullYear();

    // 1. Author / Lab Diversity (Shannon exp(H) & Inverse Simpson 1 / sum(p_i^2))
    const entityCounts = new Map();
    for (const item of list) {
      const entity = item.lab
        ? item.lab
        : item.authors && item.authors.length
        ? getAuthorDisplayFamily(item.authors[0])
        : item.citekey || "Unknown";
      const key = entity.trim() || "Unknown";
      entityCounts.set(key, (entityCounts.get(key) || 0) + 1);
    }
    const total = list.length;
    const distribution = [];
    let shannonH = 0;
    let simpsonSumSq = 0;
    let maxShare = 0;
    let topEntity = null;
    entityCounts.forEach((count, entity) => {
      const p = total > 0 ? count / total : 0;
      if (p > 0) {
        shannonH += -p * Math.log(p);
        simpsonSumSq += p * p;
      }
      if (p > maxShare) {
        maxShare = p;
        topEntity = entity;
      }
      distribution.push({ entity, count, share: roundTo(p, 4) });
    });
    distribution.sort((a, b) => b.count - a.count || a.entity.localeCompare(b.entity));
    const shannonNeff = total > 0 ? roundTo(Math.exp(shannonH), 3) : 0;
    const simpsonNeff = total > 0 && simpsonSumSq > 0 ? roundTo(1 / simpsonSumSq, 3) : 0;
    let diversityStatus = "healthy";
    let diversityFlag = null;
    if (total === 0) {
      diversityStatus = "empty";
    } else if ((entityCounts.size === 1 && total >= 2) || (maxShare >= 0.5 && total >= 3)) {
      diversityStatus = "warning";
      diversityFlag = `Over-reliance on ${topEntity} (${Math.round(maxShare * 100)}% of evidence)`;
    } else if (maxShare >= 0.35 && total >= 4) {
      diversityStatus = "caution";
      diversityFlag = `Concentration watch: ${topEntity} accounts for ${Math.round(maxShare * 100)}%`;
    }

    // 2. Stance Ratio
    const stanceCounts = { supporting: 0, contrasting: 0, methodological: 0, neutral: 0 };
    for (const item of list) {
      const st = VALID_STANCES.includes(item.stance) ? item.stance : "neutral";
      stanceCounts[st]++;
    }
    const stanceShares = {
      supporting: total ? roundTo(stanceCounts.supporting / total, 4) : 0,
      contrasting: total ? roundTo(stanceCounts.contrasting / total, 4) : 0,
      methodological: total ? roundTo(stanceCounts.methodological / total, 4) : 0,
      neutral: total ? roundTo(stanceCounts.neutral / total, 4) : 0,
    };
    const polarizedTotal = stanceCounts.supporting + stanceCounts.contrasting;
    const contrastRatio = polarizedTotal > 0 ? roundTo(stanceCounts.contrasting / polarizedTotal, 4) : 0;
    let stanceFlag = null;
    let stanceStatus = total === 0 ? "empty" : "balanced";
    if (stanceCounts.supporting >= 4 && stanceCounts.contrasting === 0) {
      stanceStatus = "warning";
      stanceFlag = "Echo-chamber risk: 4+ supporting items with zero contrasting evidence";
    } else if (stanceCounts.supporting >= 3 && stanceCounts.contrasting === 0) {
      stanceStatus = "caution";
      stanceFlag = "No contrasting evidence assigned yet";
    }

    // 3. Recency Distribution
    const buckets = { last3Years: 0, years4To7: 0, years8To15: 0, classic16Plus: 0, unknown: 0 };
    const ages = [];
    const years = [];
    for (const item of list) {
      const y = parseYear(item.year);
      if (y == null) {
        buckets.unknown++;
        continue;
      }
      years.push(y);
      const age = Math.max(0, referenceYear - y);
      ages.push(age);
      if (age <= 3) buckets.last3Years++;
      else if (age <= 7) buckets.years4To7++;
      else if (age <= 15) buckets.years8To15++;
      else buckets.classic16Plus++;
    }
    years.sort((a, b) => a - b);
    ages.sort((a, b) => a - b);
    const medianYear = years.length ? roundTo(quantileSorted(years, 0.5), 1) : null;
    const medianAge = ages.length ? roundTo(quantileSorted(ages, 0.5), 1) : null;
    const q1Age = ages.length ? roundTo(quantileSorted(ages, 0.25), 1) : null;
    const q3Age = ages.length ? roundTo(quantileSorted(ages, 0.75), 1) : null;
    const iqrAge = q1Age != null && q3Age != null ? roundTo(q3Age - q1Age, 1) : null;
    let recencyFlag = null;
    let recencyStatus = total === 0 ? "empty" : "current";
    if (medianAge != null && medianAge > 10) {
      recencyStatus = "warning";
      recencyFlag = `Stale corpus warning: median evidence age is ${medianAge} years`;
    } else if (ages.length >= 3 && buckets.last3Years === 0) {
      recencyStatus = "caution";
      recencyFlag = "No sources from the last 3 years";
    }

    // 4. Retraction Safety
    const retCounts = { retracted: 0, concern: 0, preprintUpgraded: 0, warn: 0, pass: 0, unaudited: 0 };
    const flaggedItems = [];
    for (const item of list) {
      const st = normalizeAuditStatus(item.auditStatus);
      if (st === "retracted") {
        retCounts.retracted++;
        flaggedItems.push({ id: item.id, citekey: item.citekey, status: st, workTitle: item.workTitle });
      } else if (st === "concern") {
        retCounts.concern++;
        flaggedItems.push({ id: item.id, citekey: item.citekey, status: st, workTitle: item.workTitle });
      } else if (st === "preprint-upgraded") {
        retCounts.preprintUpgraded++;
        flaggedItems.push({ id: item.id, citekey: item.citekey, status: st, workTitle: item.workTitle });
      } else if (st === "warn") {
        retCounts.warn++;
        flaggedItems.push({ id: item.id, citekey: item.citekey, status: st, workTitle: item.workTitle });
      } else if (st === "pass") {
        retCounts.pass++;
      } else {
        retCounts.unaudited++;
      }
    }
    let retractionStatus = "safe";
    if (total === 0) retractionStatus = "empty";
    else if (retCounts.retracted > 0) retractionStatus = "critical";
    else if (retCounts.concern > 0) retractionStatus = "warning";
    else if (retCounts.preprintUpgraded > 0 || retCounts.warn > 0) retractionStatus = "caution";

    return {
      totalItems: total,
      diversity: {
        uniqueEntities: entityCounts.size,
        shannonH: roundTo(shannonH, 4),
        shannonNeff,
        simpsonIndex: roundTo(simpsonSumSq, 4),
        simpsonNeff,
        maxShare: roundTo(maxShare, 4),
        topEntity,
        overReliance: diversityStatus === "warning",
        status: diversityStatus,
        flag: diversityFlag,
        distribution,
      },
      stance: {
        counts: stanceCounts,
        shares: stanceShares,
        contrastRatio,
        echoChamber: stanceStatus === "warning",
        status: stanceStatus,
        flag: stanceFlag,
      },
      recency: {
        referenceYear,
        buckets,
        medianYear,
        medianAge,
        q1Age,
        q3Age,
        iqrAge,
        minYear: years.length ? years[0] : null,
        maxYear: years.length ? years[years.length - 1] : null,
        status: recencyStatus,
        flag: recencyFlag,
      },
      retraction: {
        counts: retCounts,
        status: retractionStatus,
        safe: retCounts.retracted === 0 && retCounts.concern === 0,
        flaggedItems,
      },
    };
  }

  function computeEpistemicMeters(items, opts) {
    const o = opts || {};
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    const outline = o.outline || null;
    const evidenceById = o.evidenceById ? toItemMapById(o.evidenceById) : toItemMapById(list);
    const slotList = Array.isArray(o.slots) && o.slots.length ? o.slots : DEFAULT_TAXONOMY_SLOTS;
    const base = computeSingleMeterSet(list, o);

    // 5. Objective / Taxonomy Slot 1-9 Coverage Heatmap
    const slotCounts = {};
    for (let s = 1; s <= 9; s++) slotCounts[s] = 0;
    const objectiveCounts = {};
    const sections = outline && Array.isArray(outline.sections) ? outline.sections : [];
    const matrix = [];
    const bySection = {};

    for (const item of list) {
      if (item.slot >= 1 && item.slot <= 9) slotCounts[item.slot]++;
      if (item.objectiveId) {
        objectiveCounts[item.objectiveId] = (objectiveCounts[item.objectiveId] || 0) + 1;
      }
    }

    for (const sec of sections) {
      const secItems = (sec.itemIds || []).map((id) => evidenceById.get(id)).filter(Boolean);
      const rowSlots = {};
      for (let s = 1; s <= 9; s++) rowSlots[s] = 0;
      for (const it of secItems) {
        if (it.slot >= 1 && it.slot <= 9) rowSlots[it.slot]++;
      }
      matrix.push({
        sectionId: sec.id,
        code: sec.code || "",
        heading: sec.heading || "",
        objectiveId: sec.objectiveId || "",
        slotNum: sec.slotNum || null,
        itemCount: secItems.length,
        slots: rowSlots,
      });
      bySection[sec.id] = computeSingleMeterSet(secItems, o);
    }

    const activeSlotNums = slotList.map((s) => Number(s.num)).filter((n) => n >= 1 && n <= 9);
    const coveredSlots = activeSlotNums.filter((n) => (slotCounts[n] || 0) > 0);
    const uncoveredSlots = activeSlotNums.filter((n) => (slotCounts[n] || 0) === 0);
    const coveragePct = activeSlotNums.length ? Math.round((coveredSlots.length / activeSlotNums.length) * 100) : 0;

    const warnings = [];
    if (base.diversity.flag) warnings.push({ kind: "diversity", severity: base.diversity.status, message: base.diversity.flag });
    if (base.stance.flag) warnings.push({ kind: "stance", severity: base.stance.status, message: base.stance.flag });
    if (base.recency.flag) warnings.push({ kind: "recency", severity: base.recency.status, message: base.recency.flag });
    if (base.retraction.counts.retracted > 0) {
      warnings.push({
        kind: "retraction",
        severity: "critical",
        message: `${base.retraction.counts.retracted} retracted source(s) present in evidence set`,
      });
    }
    if (base.retraction.counts.concern > 0) {
      warnings.push({
        kind: "retraction",
        severity: "warning",
        message: `${base.retraction.counts.concern} source(s) carry concerns or errata`,
      });
    }
    if (base.retraction.counts.preprintUpgraded > 0) {
      warnings.push({
        kind: "retraction",
        severity: "caution",
        message: `${base.retraction.counts.preprintUpgraded} preprint(s) have a published peer-reviewed version`,
      });
    }

    // Overall epistemic readiness score (0..100)
    let score = 100;
    if (list.length === 0) score = 0;
    else {
      if (base.diversity.status === "warning") score -= 18;
      else if (base.diversity.status === "caution") score -= 8;
      if (base.stance.status === "warning") score -= 15;
      else if (base.stance.status === "caution") score -= 7;
      if (base.recency.status === "warning") score -= 12;
      else if (base.recency.status === "caution") score -= 5;
      score -= base.retraction.counts.retracted * 30;
      score -= base.retraction.counts.concern * 12;
      score -= base.retraction.counts.preprintUpgraded * 5;
      score -= base.retraction.counts.warn * 4;
      if (coveragePct < 50) score -= 10;
      else if (coveragePct < 75) score -= 5;
      score = clamp(Math.round(score), 0, 100);
    }

    return Object.assign({}, base, {
      coverage: {
        slotCounts,
        objectiveCounts,
        coveredSlots,
        uncoveredSlots,
        totalSlots: activeSlotNums.length,
        coveragePct,
        matrix,
      },
      bySection,
      readinessScore: score,
      warnings,
    });
  }

  // ── Markdown Preprocessing (Zero Lookbehinds) ────────────────────────────────

  function maskCodeRegions(text) {
    const src = String(text || "");
    const stash = [];
    let out = "";
    let i = 0;
    while (i < src.length) {
      // Fenced code blocks ``` or ~~~
      if (
        (i === 0 || src[i - 1] === "\n") &&
        ((src[i] === "`" && src.slice(i, i + 3) === "```") || (src[i] === "~" && src.slice(i, i + 3) === "~~~"))
      ) {
        const fence = src.slice(i, i + 3);
        let j = src.indexOf("\n" + fence, i + 3);
        if (j >= 0) {
          const lineEnd = src.indexOf("\n", j + 1);
          const end = lineEnd >= 0 ? lineEnd : src.length;
          const idx = stash.length;
          stash.push(src.slice(i, end));
          out += `${SENTINEL_CODE_START}${idx}${SENTINEL_CODE_END}`;
          i = end;
          continue;
        }
      }
      // Inline code spans
      if (src[i] === "`") {
        let ticks = 0;
        while (src[i + ticks] === "`") ticks++;
        const closer = "`".repeat(ticks);
        const closeIdx = src.indexOf(closer, i + ticks);
        if (closeIdx >= 0) {
          const end = closeIdx + ticks;
          const idx = stash.length;
          stash.push(src.slice(i, end));
          out += `${SENTINEL_CODE_START}${idx}${SENTINEL_CODE_END}`;
          i = end;
          continue;
        }
      }
      out += src[i];
      i++;
    }
    return { text: out, stash };
  }

  function restoreCodeRegions(text, stash) {
    if (!stash || !stash.length) return text;
    return String(text || "").replace(/\uE005LOOMCODE:(\d+)\uE006/g, (_, idx) => stash[Number(idx)] || "");
  }

  function extractObsidianComments(input) {
    const masked = maskCodeRegions(input);
    const src = masked.text;
    const comments = [];
    let out = "";
    let i = 0;
    let paragraphIndex = 0;

    while (i < src.length) {
      if (src[i] === "\n" && src[i + 1] === "\n") paragraphIndex++;
      if (src[i] === "%" && src[i + 1] === "%") {
        const end = src.indexOf("%%", i + 2);
        if (end >= 0) {
          const rawComment = src.slice(i + 2, end).trim();
          const lineStart = src.lastIndexOf("\n", i - 1) + 1;
          const anchorText = cleanStr(src.slice(lineStart, i).replace(/^>\s*/, ""));
          const id = comments.length;
          comments.push({
            id,
            text: rawComment,
            startOffset: i,
            endOffset: end + 2,
            anchorText: anchorText || rawComment.slice(0, 32),
            paragraphIndex,
          });
          out += `${SENTINEL_CMT_START}${id}${SENTINEL_CMT_END}`;
          i = end + 2;
          continue;
        }
      }
      out += src[i];
      i++;
    }
    return {
      text: restoreCodeRegions(out, masked.stash),
      comments,
    };
  }

  function stripWikilinks(input) {
    const masked = maskCodeRegions(input);
    let out = masked.text;
    // Embeds ![[target|caption]] -> [caption] or stripped
    out = out.replace(/!\[\[([^\]]+)\]\]/g, (_, inner) => {
      const pipeIdx = inner.indexOf("|");
      if (pipeIdx >= 0) {
        const cap = inner.slice(pipeIdx + 1).trim();
        return cap ? `[${cap}]` : "";
      }
      return "";
    });
    // Standard wikilinks [[path/Note#Heading|Alias]] -> Alias
    out = out.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
      const pipeIdx = inner.indexOf("|");
      if (pipeIdx >= 0) {
        return inner.slice(pipeIdx + 1).trim();
      }
      let target = inner.trim();
      let section = "";
      const hashIdx = target.indexOf("#");
      if (hashIdx >= 0) {
        const frag = target.slice(hashIdx + 1).trim();
        target = target.slice(0, hashIdx).trim();
        if (frag && !frag.startsWith("^")) section = frag;
      }
      if (target.includes("/")) {
        target = target.slice(target.lastIndexOf("/") + 1);
      }
      if (target && section) return `${target} (${section})`;
      return target || section;
    });
    return restoreCodeRegions(out, masked.stash);
  }

  function flattenCallouts(input, mode) {
    const m = mode === "prose" ? "prose" : "blockquote";
    const lines = String(input || "").split(/\r?\n/);
    const out = [];
    let inCallout = false;
    for (const line of lines) {
      const head = /^>\s*\[!([A-Za-z0-9_-]+)\][+-]?\s*(.*)$/.exec(line);
      if (head) {
        inCallout = true;
        const label = head[2].trim();
        if (label) {
          out.push(m === "prose" ? `**${label}**` : `> **${label}**`);
        }
        continue;
      }
      if (inCallout && /^>/.test(line)) {
        const body = line.replace(/^>\s?/, "");
        out.push(m === "prose" ? body : `> ${body}`);
        continue;
      }
      inCallout = false;
      out.push(line);
    }
    return out.join("\n");
  }

  function preprocessMarkdown(input, opts) {
    const o = opts || {};
    const keepCommentTokens = o.keepCommentTokens !== false;
    const calloutMode = o.calloutMode || "blockquote";
    const cmtRes = extractObsidianComments(input);
    let text = cmtRes.text;
    text = flattenCallouts(text, calloutMode);
    text = stripWikilinks(text);
    if (!keepCommentTokens) {
      text = text.replace(/\uE001LOOMCMT:\d+\uE002/g, "");
    }
    return {
      text,
      comments: cmtRes.comments,
    };
  }

  // ── Pure-JS CSL Citation & Bibliography Formatter ────────────────────────────

  function formatInlineAuthors(authors, style) {
    const list = Array.isArray(authors) ? authors : [];
    if (!list.length) return "Unknown";
    if (list.length === 1) return getAuthorDisplayFamily(list[0]);
    if (list.length === 2) {
      const a = getAuthorDisplayFamily(list[0]);
      const b = getAuthorDisplayFamily(list[1]);
      if (style === "apa7") return `${a} & ${b}`;
      return `${a} and ${b}`;
    }
    return `${getAuthorDisplayFamily(list[0])} et al.`;
  }

  function formatPageLocator(page, style) {
    const p = cleanStr(page);
    if (!p) return "";
    const isRange = /[-–,]/.test(p);
    if (style === "apa7" || style === "ieee") {
      return `${isRange ? "pp." : "p."} ${p}`;
    }
    return p;
  }

  function formatInlineCitation(citationRefs, style, opts) {
    const st = String(style || "apa7").toLowerCase();
    const o = opts || {};
    const refs = Array.isArray(citationRefs) ? citationRefs.filter(Boolean) : [];
    if (!refs.length) return "";
    const numberMap = o.numberMap || null;

    if (st === "ieee") {
      const parts = refs.map((r) => {
        const num = numberMap && numberMap.get ? numberMap.get(normalizeCitekey(r.citekey)) || 1 : r.index || 1;
        const loc = formatPageLocator(r.page, "ieee");
        return loc ? `[${num}, ${loc}]` : `[${num}]`;
      });
      return parts.join(", ");
    }

    const parts = refs.map((r) => {
      const item = r.item || r;
      const authorStr = formatInlineAuthors(item.authors, st);
      const yearStr = item.year != null ? String(item.year) : "n.d.";
      const loc = formatPageLocator(r.page, st);
      if (st === "mla9") {
        return loc ? `${authorStr} ${loc}` : authorStr;
      }
      if (st === "chicago") {
        return loc ? `${authorStr} ${yearStr}, ${loc}` : `${authorStr} ${yearStr}`;
      }
      // apa7
      return loc ? `${authorStr}, ${yearStr}, ${loc}` : `${authorStr}, ${yearStr}`;
    });
    return `(${parts.join("; ")})`;
  }

  function formatBibAuthorsApa(authors) {
    const list = Array.isArray(authors) ? authors : [];
    if (!list.length) return "Unknown.";
    const formatted = list.map((a) => {
      if (!a.family && a.literal) return a.literal;
      const init = getGivenInitials(a.given, true);
      return init ? `${a.family}, ${init}` : a.family;
    });
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
    return `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
  }

  function formatBibAuthorsChicago(authors) {
    const list = Array.isArray(authors) ? authors : [];
    if (!list.length) return "Unknown";
    const fmtFirst = (a) => (a.family ? (a.given ? `${a.family}, ${a.given}` : a.family) : a.literal || "Unknown");
    const fmtRest = (a) => (a.family ? (a.given ? `${a.given} ${a.family}` : a.family) : a.literal || "Unknown");
    if (list.length === 1) return fmtFirst(list[0]);
    if (list.length === 2) return `${fmtFirst(list[0])}, and ${fmtRest(list[1])}`;
    return `${fmtFirst(list[0])}, ${list.slice(1, -1).map(fmtRest).join(", ")}, and ${fmtRest(list[list.length - 1])}`;
  }

  function formatBibAuthorsMla(authors) {
    const list = Array.isArray(authors) ? authors : [];
    if (!list.length) return "Unknown";
    const fmtFirst = (a) => (a.family ? (a.given ? `${a.family}, ${a.given}` : a.family) : a.literal || "Unknown");
    if (list.length === 1) return fmtFirst(list[0]);
    if (list.length === 2) {
      const b = list[1].family ? (list[1].given ? `${list[1].given} ${list[1].family}` : list[1].family) : list[1].literal || "Unknown";
      return `${fmtFirst(list[0])}, and ${b}`;
    }
    return `${fmtFirst(list[0])}, et al.`;
  }

  function formatBibAuthorsIeee(authors) {
    const list = Array.isArray(authors) ? authors : [];
    if (!list.length) return "Unknown";
    const fmt = (a) => {
      if (!a.family && a.literal) return a.literal;
      const init = getGivenInitials(a.given, true);
      return init ? `${init} ${a.family}` : a.family;
    };
    if (list.length === 1) return fmt(list[0]);
    if (list.length === 2) return `${fmt(list[0])} and ${fmt(list[1])}`;
    return `${list.slice(0, -1).map(fmt).join(", ")}, and ${fmt(list[list.length - 1])}`;
  }

  function runsToPlainAndMarkdown(runs) {
    let text = "";
    let markdown = "";
    for (const r of runs) {
      if (!r || !r.text) continue;
      text += r.text;
      markdown += r.italic ? `*${r.text}*` : r.text;
    }
    return { text: cleanStr(text), markdown: markdown.replace(/\s{2,}/g, " ").trim() };
  }

  function formatBibliographyEntry(item, style, index) {
    const st = String(style || "apa7").toLowerCase();
    const it = item || {};
    const title = cleanStr(it.workTitle || it.citekey || "Untitled");
    const year = it.year != null ? String(it.year) : "n.d.";
    const journal = cleanStr(it.containerTitle || "");
    const vol = cleanStr(it.volume || "");
    const issue = cleanStr(it.issue || "");
    const pages = cleanStr(it.pages || "");
    const pub = cleanStr(it.publisher || "");
    const doi = cleanStr(it.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    const runs = [];

    if (st === "chicago") {
      runs.push({ text: `${formatBibAuthorsChicago(it.authors)}. ${year}. `, italic: false });
      if (journal) {
        runs.push({ text: `"${title}." `, italic: false });
        runs.push({ text: journal, italic: true });
        if (vol) runs.push({ text: ` ${vol}`, italic: false });
        if (issue) runs.push({ text: `, no. ${issue}`, italic: false });
        if (pages) runs.push({ text: `: ${pages}`, italic: false });
        runs.push({ text: ".", italic: false });
      } else {
        runs.push({ text: title, italic: true });
        runs.push({ text: pub ? `. ${pub}.` : ".", italic: false });
      }
      if (doi) runs.push({ text: ` https://doi.org/${doi}.`, italic: false });
    } else if (st === "mla9") {
      runs.push({ text: `${formatBibAuthorsMla(it.authors)}. `, italic: false });
      if (journal) {
        runs.push({ text: `"${title}." `, italic: false });
        runs.push({ text: journal, italic: true });
        if (vol) runs.push({ text: `, vol. ${vol}`, italic: false });
        if (issue) runs.push({ text: `, no. ${issue}`, italic: false });
        runs.push({ text: `, ${year}`, italic: false });
        if (pages) runs.push({ text: `, pp. ${pages}`, italic: false });
        runs.push({ text: ".", italic: false });
      } else {
        runs.push({ text: title, italic: true });
        runs.push({ text: pub ? `, ${pub}, ${year}.` : `, ${year}.`, italic: false });
      }
      if (doi) runs.push({ text: ` https://doi.org/${doi}.`, italic: false });
    } else if (st === "ieee") {
      const n = index != null ? index : 1;
      runs.push({ text: `[${n}] ${formatBibAuthorsIeee(it.authors)}, "${title}," `, italic: false });
      if (journal) {
        runs.push({ text: journal, italic: true });
        if (vol) runs.push({ text: `, vol. ${vol}`, italic: false });
        if (issue) runs.push({ text: `, no. ${issue}`, italic: false });
        if (pages) runs.push({ text: `, pp. ${pages}`, italic: false });
        runs.push({ text: `, ${year}.`, italic: false });
      } else {
        runs.push({ text: pub ? `${pub}, ${year}.` : `${year}.`, italic: false });
      }
      if (doi) runs.push({ text: ` doi: ${doi}.`, italic: false });
    } else {
      // apa7
      runs.push({ text: `${formatBibAuthorsApa(it.authors)} (${year}). `, italic: false });
      if (journal) {
        runs.push({ text: `${title}. `, italic: false });
        runs.push({ text: journal, italic: true });
        if (vol) {
          runs.push({ text: ", ", italic: false });
          runs.push({ text: vol, italic: true });
        }
        if (issue) runs.push({ text: `(${issue})`, italic: false });
        if (pages) runs.push({ text: `, ${pages}`, italic: false });
        runs.push({ text: ".", italic: false });
      } else {
        runs.push({ text: title, italic: true });
        runs.push({ text: pub ? `. ${pub}.` : ".", italic: false });
      }
      if (doi) runs.push({ text: ` https://doi.org/${doi}`, italic: false });
    }

    const rendered = runsToPlainAndMarkdown(runs);
    return {
      citekey: normalizeCitekey(it.citekey || ""),
      runs,
      text: rendered.text,
      markdown: rendered.markdown,
    };
  }

  function sortKeyForAuthorYear(item) {
    const first = item && item.authors && item.authors.length ? getAuthorDisplayFamily(item.authors[0]) : item.citekey || "";
    const y = item && item.year != null ? String(item.year) : "9999";
    return `${first.toLowerCase()}|${y}|${String(item.workTitle || "").toLowerCase()}`;
  }

  function formatBibliography(items, style, opts) {
    const st = String(style || "apa7").toLowerCase();
    const o = opts || {};
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    const unique = [];
    const seen = new Set();
    for (const it of list) {
      const ck = normalizeCitekey(it.citekey || it.id || "");
      if (!ck || seen.has(ck)) continue;
      seen.add(ck);
      unique.push(it);
    }

    if (st === "ieee") {
      const order = Array.isArray(o.citationOrder) ? o.citationOrder.map((k) => normalizeCitekey(k)) : [];
      unique.sort((a, b) => {
        const ia = order.indexOf(normalizeCitekey(a.citekey));
        const ib = order.indexOf(normalizeCitekey(b.citekey));
        if (ia >= 0 && ib >= 0) return ia - ib;
        if (ia >= 0) return -1;
        if (ib >= 0) return 1;
        return sortKeyForAuthorYear(a).localeCompare(sortKeyForAuthorYear(b));
      });
    } else {
      unique.sort((a, b) => sortKeyForAuthorYear(a).localeCompare(sortKeyForAuthorYear(b)));
    }

    return unique.map((it, idx) => formatBibliographyEntry(it, st, idx + 1));
  }

  function parseCitationGroupContent(inner) {
    const parts = String(inner || "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const refs = [];
    for (const part of parts) {
      const m = /^@([A-Za-z0-9_.:-]+)(?:,\s*(?:pp?\.\s*)?([0-9ivxlcdmIVXLCDM]+(?:\s*[-–]\s*[0-9ivxlcdmIVXLCDM]+)?))?$/.exec(part);
      if (m) {
        refs.push({ citekey: normalizeCitekey(m[1]), page: cleanStr(m[2] || "") });
      }
    }
    return refs;
  }

  function replaceCitationsInText(input, itemByKey, style, opts) {
    const st = String(style || "apa7").toLowerCase();
    const o = opts || {};
    const emitTokens = o.emitTokens === true;
    const masked = maskCodeRegions(input);
    const src = masked.text;
    const map = itemByKey && typeof itemByKey.get === "function" ? itemByKey : toItemMapByCitekey(itemByKey);
    const citedKeys = [];
    const numberMap = new Map();
    const citationTokens = [];

    const registerKey = (ck) => {
      if (!ck) return;
      if (!citedKeys.includes(ck)) {
        citedKeys.push(ck);
        numberMap.set(ck, citedKeys.length);
      }
    };

    const resolveRef = (ref) => {
      const ck = normalizeCitekey(ref.citekey);
      registerKey(ck);
      const found = map.get(ck);
      return {
        citekey: ck,
        page: ref.page || "",
        item: found || { citekey: ck, authors: [{ family: ck, given: "", literal: "" }], year: null, workTitle: ck },
      };
    };

    // Bracketed citations: [@key, p. 12; @key2, pp. 4-5]
    let out = "";
    let i = 0;
    while (i < src.length) {
      if (src[i] === "[" && src[i + 1] === "@") {
        const closeIdx = src.indexOf("]", i + 2);
        if (closeIdx > i + 2) {
          const inner = src.slice(i + 1, closeIdx);
          const refs = parseCitationGroupContent(inner);
          if (refs.length) {
            const resolved = refs.map(resolveRef);
            const formatted = formatInlineCitation(resolved, st, { numberMap });
            if (emitTokens) {
              const id = citationTokens.length;
              citationTokens.push({ id, refs: resolved, formatted });
              out += `${SENTINEL_CITE_START}${id}${SENTINEL_CITE_END}`;
            } else {
              out += formatted;
            }
            i = closeIdx + 1;
            continue;
          }
        }
      }
      // Standalone @citekey (skip email addresses by checking preceding char without lookbehind)
      if (src[i] === "@") {
        const prev = i > 0 ? src[i - 1] : " ";
        const validPrev = /[\s(\[{;,>"'\u201C]/.test(prev) || i === 0;
        if (validPrev) {
          const m = /^@([A-Za-z][A-Za-z0-9_.:-]*)/.exec(src.slice(i));
          if (m) {
            const rawKey = m[1].replace(/[.,;:!?)]+$/g, "");
            const ck = normalizeCitekey(rawKey);
            const restAfter = src.slice(i + 1 + rawKey.length);
            const looksLikeEmailDomain = /^[a-z0-9-]+\.[a-z]{2,}/i.test(rawKey) && !map.has(ck);
            if (!looksLikeEmailDomain && map.has(ck)) {
              const resolved = [resolveRef({ citekey: ck, page: "" })];
              const formatted = formatInlineCitation(resolved, st, { numberMap });
              if (emitTokens) {
                const id = citationTokens.length;
                citationTokens.push({ id, refs: resolved, formatted });
                out += `${SENTINEL_CITE_START}${id}${SENTINEL_CITE_END}`;
              } else {
                out += formatted;
              }
              i += 1 + rawKey.length;
              continue;
            }
            void restAfter;
          }
        }
      }
      out += src[i];
      i++;
    }

    return {
      text: restoreCodeRegions(out, masked.stash),
      citedKeys,
      citationOrder: [...citedKeys],
      citationTokens,
    };
  }

  // ── Pure-JS UTF-8, CRC-32 & PKZIP (STORE) ────────────────────────────────────

  function utf8Encode(str) {
    const s = String(str || "");
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(s);
    }
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let cp = s.charCodeAt(i);
      if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) {
        const next = s.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          cp = ((cp - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
          i++;
        }
      }
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
      else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(arr);
    }
    let out = "";
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (b < 0x80) out += String.fromCharCode(b);
      else if ((b & 0xe0) === 0xc0 && i + 1 < arr.length) {
        out += String.fromCharCode(((b & 0x1f) << 6) | (arr[i + 1] & 0x3f));
        i += 1;
      } else if ((b & 0xf0) === 0xe0 && i + 2 < arr.length) {
        out += String.fromCharCode(((b & 0x0f) << 12) | ((arr[i + 1] & 0x3f) << 6) | (arr[i + 2] & 0x3f));
        i += 2;
      } else if ((b & 0xf8) === 0xf0 && i + 3 < arr.length) {
        const cp = ((b & 0x07) << 18) | ((arr[i + 1] & 0x3f) << 12) | ((arr[i + 2] & 0x3f) << 6) | (arr[i + 3] & 0x3f);
        const adj = cp - 0x10000;
        out += String.fromCharCode(0xd800 + (adj >> 10), 0xdc00 + (adj & 0x3ff));
        i += 3;
      }
    }
    return out;
  }

  const CRC32_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : utf8Encode(bytes);
    let c = 0xffffffff;
    for (let i = 0; i < arr.length; i++) {
      c = CRC32_TABLE[(c ^ arr[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function writeU16(view, offset, val) {
    view.setUint16(offset, val & 0xffff, true);
  }

  function writeU32(view, offset, val) {
    view.setUint32(offset, val >>> 0, true);
  }

  function buildZip(entries) {
    const list = Array.isArray(entries) ? entries : [];
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    // DOS timestamp for deterministic reproducible builds (2026-01-01 00:00:00)
    const dosTime = 0;
    const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

    for (const entry of list) {
      const nameBytes = utf8Encode(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : utf8Encode(String(entry.data || ""));
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + name)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(localHeader.buffer);
      writeU32(lhv, 0, 0x04034b50);
      writeU16(lhv, 4, 20); // version needed
      writeU16(lhv, 6, 0x0800); // UTF-8 filename flag
      writeU16(lhv, 8, 0); // STORE (uncompressed)
      writeU16(lhv, 10, dosTime);
      writeU16(lhv, 12, dosDate);
      writeU32(lhv, 14, crc);
      writeU32(lhv, 18, size);
      writeU32(lhv, 22, size);
      writeU16(lhv, 26, nameBytes.length);
      writeU16(lhv, 28, 0); // extra length
      localHeader.set(nameBytes, 30);

      localChunks.push(localHeader, dataBytes);

      // Central Directory Header (46 bytes + name)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(centralHeader.buffer);
      writeU32(chv, 0, 0x02014b50);
      writeU16(chv, 4, 20); // version made by
      writeU16(chv, 6, 20); // version needed
      writeU16(chv, 8, 0x0800); // UTF-8 filename flag
      writeU16(chv, 10, 0); // STORE
      writeU16(chv, 12, dosTime);
      writeU16(chv, 14, dosDate);
      writeU32(chv, 16, crc);
      writeU32(chv, 20, size);
      writeU32(chv, 24, size);
      writeU16(chv, 28, nameBytes.length);
      writeU16(chv, 30, 0); // extra length
      writeU16(chv, 32, 0); // comment length
      writeU16(chv, 34, 0); // disk number
      writeU16(chv, 36, 0); // internal attrs
      writeU32(chv, 38, 0); // external attrs
      writeU32(chv, 42, offset); // local header offset
      centralHeader.set(nameBytes, 46);
      centralChunks.push(centralHeader);

      offset += localHeader.length + dataBytes.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const c of centralChunks) centralSize += c.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    writeU32(ev, 0, 0x06054b50);
    writeU16(ev, 4, 0);
    writeU16(ev, 6, 0);
    writeU16(ev, 8, list.length);
    writeU16(ev, 10, list.length);
    writeU32(ev, 12, centralSize);
    writeU32(ev, 16, centralOffset);
    writeU16(ev, 20, 0);

    const totalSize = offset + centralSize + eocd.length;
    const result = new Uint8Array(totalSize);
    let pos = 0;
    for (const chunk of localChunks) {
      result.set(chunk, pos);
      pos += chunk.length;
    }
    for (const chunk of centralChunks) {
      result.set(chunk, pos);
      pos += chunk.length;
    }
    result.set(eocd, pos);
    return result;
  }

  function parseZipEntries(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    const view = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
    let eocdOffset = -1;
    const minOff = Math.max(0, arr.length - 65557);
    for (let i = arr.length - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) throw new Error("Invalid ZIP: EOCD signature not found");
    const entryCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const out = [];
    for (let n = 0; n < entryCount; n++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) {
        throw new Error("Invalid ZIP: Central Directory signature mismatch");
      }
      const method = view.getUint16(cdOffset + 10, true);
      const crc = view.getUint32(cdOffset + 16, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const uncompSize = view.getUint32(cdOffset + 24, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOff = view.getUint32(cdOffset + 42, true);
      const name = utf8Decode(arr.subarray(cdOffset + 46, cdOffset + 46 + nameLen));

      if (view.getUint32(localOff, true) !== 0x04034b50) {
        throw new Error(`Invalid ZIP: Local header mismatch for ${name}`);
      }
      const lhNameLen = view.getUint16(localOff + 26, true);
      const lhExtraLen = view.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
      const data = arr.subarray(dataStart, dataStart + compSize);
      const computedCrc = crc32(data);
      out.push({
        name,
        method,
        crc,
        computedCrc,
        crcValid: method !== 0 || crc === computedCrc,
        size: uncompSize,
        data,
        text: method === 0 ? utf8Decode(data) : null,
      });
      cdOffset += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }

  // ── Pure-JS OOXML (.docx) Compiler ───────────────────────────────────────────

  function xmlEscape(str) {
    return String(str == null ? "" : str)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function buildZoteroFieldInstr(citationRefs, formattedText) {
    const refs = Array.isArray(citationRefs) ? citationRefs : [];
    const citationItems = refs.map((r, idx) => {
      const it = r.item || r;
      const cslAuthors = (it.authors || []).map((a) =>
        a.family ? { family: a.family, given: a.given || "" } : { literal: a.literal || "Unknown" }
      );
      const itemData = {
        id: it.citekey || `item-${idx + 1}`,
        type: it.type || (it.containerTitle ? "article-journal" : "book"),
        title: it.workTitle || it.citekey || "Untitled",
      };
      if (cslAuthors.length) itemData.author = cslAuthors;
      if (it.year != null) itemData.issued = { "date-parts": [[Number(it.year)]] };
      if (it.containerTitle) itemData["container-title"] = it.containerTitle;
      if (it.volume) itemData.volume = it.volume;
      if (it.issue) itemData.issue = it.issue;
      if (it.pages) itemData.page = it.pages;
      if (it.publisher) itemData.publisher = it.publisher;
      if (it.doi) itemData.DOI = it.doi;
      const entry = {
        id: itemData.id,
        uris: [`http://zotero.org/users/local/${itemData.id}`],
        itemData,
      };
      if (r.page) entry.locator = String(r.page);
      return entry;
    });
    const payload = {
      citationID: `loom_${Math.abs(hashSimple(formattedText + citationItems.length)) % 999999}`,
      properties: {
        formattedCitation: String(formattedText || ""),
        plainCitation: String(formattedText || ""),
      },
      citationItems,
      schema: "https://github.com/citation-style-language/schema/raw/master/csl-citation.json",
    };
    return ` ADDIN ZOTERO_ITEM CSL_CITATION ${JSON.stringify(payload)} `;
  }

  function buildDocxRun(text, fmt) {
    const f = fmt || {};
    const rPr = [];
    if (f.bold) rPr.push("<w:b/>");
    if (f.italic) rPr.push("<w:i/>");
    if (f.code) rPr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
    const rPrXml = rPr.length ? `<w:rPr>${rPr.join("")}</w:rPr>` : "";
    return `<w:r>${rPrXml}<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
  }

  function buildZoteroFieldXml(token) {
    const instr = buildZoteroFieldInstr(token.refs, token.formatted);
    return [
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>',
      `<w:r><w:instrText xml:space="preserve">${xmlEscape(instr)}</w:instrText></w:r>`,
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>',
      buildDocxRun(token.formatted, {}),
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>',
    ].join("");
  }

  function parseInlineSegments(text, citationTokens, opts) {
    const useZoteroFields = Boolean(opts && opts.zoteroFieldCodes);
    const segments = [];
    const tokenRe = /(\uE001LOOMCMT:\d+\uE002|\uE003LOOMCITE:\d+\uE004|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
    let last = 0;
    let m;
    while ((m = tokenRe.exec(text))) {
      if (m.index > last) {
        segments.push({ kind: "text", text: text.slice(last, m.index) });
      }
      const tok = m[0];
      if (tok.startsWith(SENTINEL_CMT_START)) {
        const id = Number(tok.slice(SENTINEL_CMT_START.length, -1));
        segments.push({ kind: "comment", id });
      } else if (tok.startsWith(SENTINEL_CITE_START)) {
        const id = Number(tok.slice(SENTINEL_CITE_START.length, -1));
        const ct = citationTokens[id];
        if (ct) {
          if (useZoteroFields) segments.push({ kind: "zotero-cite", token: ct });
          else segments.push({ kind: "text", text: ct.formatted });
        }
      } else if (tok.startsWith("**") && tok.endsWith("**")) {
        segments.push({ kind: "text", text: tok.slice(2, -2), bold: true });
      } else if (tok.startsWith("*") && tok.endsWith("*")) {
        segments.push({ kind: "text", text: tok.slice(1, -1), italic: true });
      } else if (tok.startsWith("`") && tok.endsWith("`")) {
        segments.push({ kind: "text", text: tok.slice(1, -1), code: true });
      }
      last = m.index + tok.length;
    }
    if (last < text.length) {
      segments.push({ kind: "text", text: text.slice(last) });
    }
    return segments;
  }

  function buildDocxParagraph(segments, styleId, activeCommentIds) {
    const pPr = styleId ? `<w:pPr><w:pStyle w:val="${xmlEscape(styleId)}"/></w:pPr>` : "";
    const bodyParts = [];
    const inlineComments = [];
    for (const seg of segments) {
      if (seg.kind === "comment") {
        inlineComments.push(seg.id);
        activeCommentIds.add(seg.id);
      } else if (seg.kind === "zotero-cite") {
        bodyParts.push(buildZoteroFieldXml(seg.token));
      } else if (seg.text) {
        bodyParts.push(buildDocxRun(seg.text, seg));
      }
    }
    const starts = inlineComments.map((id) => `<w:commentRangeStart w:id="${id}"/>`).join("");
    const ends = inlineComments
      .map(
        (id) =>
          `<w:commentRangeEnd w:id="${id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${id}"/></w:r>`
      )
      .join("");
    return `<w:p>${pPr}${starts}${bodyParts.join("")}${ends}</w:p>`;
  }

  function buildDocxStylesXml() {
    return [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="22"/></w:rPr></w:style>',
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="280" w:after="120"/><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="1E293B"/></w:rPr></w:style>',
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="80"/><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="334155"/></w:rPr></w:style>',
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="180" w:after="60"/><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/><w:color w:val="475569"/></w:rPr></w:style>',
      '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720" w:right="360"/><w:spacing w:before="80" w:after="80"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="12" w:color="C2410C"/></w:pBdr></w:pPr><w:rPr><w:i/><w:color w:val="334155"/></w:rPr></w:style>',
      '<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="Bibliography"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720" w:hanging="720"/><w:spacing w:after="100"/></w:pPr></w:style>',
      '<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/><w:vertAlign w:val="superscript"/></w:rPr></w:style>',
      "</w:styles>",
    ].join("");
  }

  function buildDocxCommentsXml(comments, author, dateIso) {
    const a = xmlEscape(author || "Evidence Loom");
    const d = xmlEscape(dateIso || new Date().toISOString());
    const init = xmlEscape((author || "EL").slice(0, 2).toUpperCase());
    const items = comments
      .map(
        (c) =>
          `<w:comment w:id="${c.id}" w:author="${a}" w:date="${d}" w:initials="${init}"><w:p><w:r><w:t xml:space="preserve">${xmlEscape(c.text)}</w:t></w:r></w:p></w:comment>`
      )
      .join("");
    return [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
      items,
      "</w:comments>",
    ].join("");
  }

  function buildInputMarkdownAndItems(input) {
    const inp = input || {};
    if (inp.outline) {
      const idMap = toItemMapById(inp.evidenceById || inp.items || []);
      const md = emitOutlineMarkdown(inp.outline, idMap, { includeReferences: false, includeComments: true });
      const citedMap = toItemMapByCitekey(idMap);
      return { markdown: md, itemMap: citedMap, allItems: [...idMap.values()] };
    }
    const items = Array.isArray(inp.items) ? inp.items : [];
    const md = String(inp.markdown || "");
    const header = [];
    if (inp.heading && !/^#\s+/.test(md.trim())) header.push(`# ${inp.heading}`);
    if (inp.authors && header.length) header.push(`*${inp.authors}*`);
    const fullMd = header.length ? `${header.join("\n\n")}\n\n${md}` : md;
    return { markdown: fullMd, itemMap: toItemMapByCitekey(items), allItems: items };
  }

  function compileDocx(input, opts) {
    const o = opts || {};
    const style = String(o.style || "apa7").toLowerCase();
    const includeComments = o.includeComments !== false;
    const zoteroFieldCodes = Boolean(o.zoteroFieldCodes);
    const embedAuditMetadata = o.auditMetadata || null;
    const commentAuthor = cleanStr(o.commentAuthor || "Evidence Loom");
    const dateIso = cleanStr(o.dateIso || new Date().toISOString());

    const built = buildInputMarkdownAndItems(input);
    const pre = preprocessMarkdown(built.markdown, { keepCommentTokens: includeComments, calloutMode: "blockquote" });
    const comments = includeComments ? [...pre.comments] : [];

    const citeRes = replaceCitationsInText(pre.text, built.itemMap, style, { emitTokens: true });
    const citedItems = citeRes.citedKeys.map((k) => built.itemMap.get(k)).filter(Boolean);
    const bib = formatBibliography(citedItems, style, { citationOrder: citeRes.citationOrder });

    const paragraphs = [];
    const attachedCommentIds = new Set();
    let pendingStandaloneComments = [];
    const rawLines = citeRes.text.split(/\r?\n/);

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Pure comment line attaches to next paragraph
      const onlyCmt = /^(?:\uE001LOOMCMT:(\d+)\uE002\s*)+$/.exec(line);
      if (onlyCmt) {
        const re = /\uE001LOOMCMT:(\d+)\uE002/g;
        let cm;
        while ((cm = re.exec(line))) pendingStandaloneComments.push(Number(cm[1]));
        continue;
      }

      let styleId = "Normal";
      let content = line;
      if (line.startsWith("### ")) {
        styleId = "Heading3";
        content = line.slice(4).trim();
      } else if (line.startsWith("## ")) {
        styleId = "Heading2";
        content = line.slice(3).trim();
      } else if (line.startsWith("# ")) {
        styleId = "Heading1";
        content = line.slice(2).trim();
      } else if (line.startsWith(">")) {
        styleId = "Quote";
        content = line.replace(/^>\s?/, "").trim();
      }

      const segs = parseInlineSegments(content, citeRes.citationTokens, { zoteroFieldCodes });
      if (pendingStandaloneComments.length) {
        for (const cid of pendingStandaloneComments) segs.push({ kind: "comment", id: cid });
        pendingStandaloneComments = [];
      }
      paragraphs.push(buildDocxParagraph(segs, styleId, attachedCommentIds));
    }

    // Any trailing standalone comments
    if (pendingStandaloneComments.length) {
      const segs = [{ kind: "text", text: "Manuscript Note" }];
      for (const cid of pendingStandaloneComments) segs.push({ kind: "comment", id: cid });
      paragraphs.push(buildDocxParagraph(segs, "Normal", attachedCommentIds));
    }

    // Optional embedded provenance audit metadata comment
    if (embedAuditMetadata && typeof embedAuditMetadata === "object") {
      const cid = comments.length;
      const summaryLine = `Provenance Gate: ${embedAuditMetadata.status || "unknown"} (score ${embedAuditMetadata.score != null ? embedAuditMetadata.score : "n/a"}/100)${embedAuditMetadata.overrideReason ? ` | Override: ${embedAuditMetadata.overrideReason}` : ""}`;
      comments.push({ id: cid, text: summaryLine, anchorText: "Provenance Audit Metadata", paragraphIndex: 0 });
      const auditSegs = [
        { kind: "text", text: "[Provenance Audit Attached]", bold: true },
        { kind: "comment", id: cid },
      ];
      paragraphs.unshift(buildDocxParagraph(auditSegs, "Normal", attachedCommentIds));
    }

    // Bibliography section
    if (bib.length) {
      paragraphs.push(buildDocxParagraph([{ kind: "text", text: "References" }], "Heading2", attachedCommentIds));
      for (const entry of bib) {
        const segs = entry.runs.map((r) => ({ kind: "text", text: r.text, italic: r.italic }));
        paragraphs.push(buildDocxParagraph(segs, "Bibliography", attachedCommentIds));
      }
    }

    const hasComments = comments.length > 0;
    const documentXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
      "<w:body>",
      paragraphs.join(""),
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>',
      "</w:body></w:document>",
    ].join("");

    const contentTypesXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
      hasComments
        ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>'
        : "",
      "</Types>",
    ].join("");

    const rootRelsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
      "</Relationships>",
    ].join("");

    const docRelsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
      hasComments
        ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>'
        : "",
      "</Relationships>",
    ].join("");

    const files = [
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      { name: "word/styles.xml", data: buildDocxStylesXml() },
      { name: "word/document.xml", data: documentXml },
    ];
    if (hasComments) {
      files.push({ name: "word/comments.xml", data: buildDocxCommentsXml(comments, commentAuthor, dateIso) });
    }

    const bytes = buildZip(files);
    return {
      bytes,
      files: files.map((f) => f.name),
      stats: {
        paragraphs: paragraphs.length,
        comments: comments.length,
        citations: citeRes.citationTokens.length,
        references: bib.length,
        zoteroFieldCodes,
        style,
        byteLength: bytes.length,
      },
    };
  }

  // ── Additional Emitters: LaTeX (.tex), Quarto (.qmd), Typst (.typ) ──────────

  function escapeLatex(str) {
    return String(str == null ? "" : str)
      .replace(/\\/g, "\\textbackslash{}")
      .replace(/([&%$#_{}])/g, "\\$1")
      .replace(/~/g, "\\textasciitilde{}")
      .replace(/\^/g, "\\textasciicircum{}");
  }

  function escapeTypst(str) {
    return String(str == null ? "" : str)
      .replace(/\\/g, "\\\\")
      .replace(/([#*_\[\]$@<>`])/g, "\\$1");
  }

  function formatBibtexEntry(item) {
    const it = item || {};
    const key = normalizeCitekey(it.citekey || "ref");
    const entryType = it.containerTitle ? "article" : "book";
    const authors = (it.authors || [])
      .map((a) => (a.family ? (a.given ? `${a.family}, ${a.given}` : a.family) : a.literal || "Unknown"))
      .join(" and ");
    const fields = [];
    if (authors) fields.push(`  author = {${authors}}`);
    if (it.workTitle) fields.push(`  title = {${it.workTitle}}`);
    if (it.year != null) fields.push(`  year = {${it.year}}`);
    if (it.containerTitle) fields.push(`  journal = {${it.containerTitle}}`);
    if (it.volume) fields.push(`  volume = {${it.volume}}`);
    if (it.issue) fields.push(`  number = {${it.issue}}`);
    if (it.pages) fields.push(`  pages = {${it.pages}}`);
    if (it.publisher) fields.push(`  publisher = {${it.publisher}}`);
    if (it.doi) fields.push(`  doi = {${it.doi}}`);
    return `@${entryType}{${key},\n${fields.join(",\n")}\n}`;
  }

  function buildBibFile(items) {
    const unique = [];
    const seen = new Set();
    for (const it of items) {
      if (!it || !it.citekey) continue;
      const ck = normalizeCitekey(it.citekey);
      if (seen.has(ck)) continue;
      seen.add(ck);
      unique.push(it);
    }
    return unique.map(formatBibtexEntry).join("\n\n") + (unique.length ? "\n" : "");
  }

  function compileLatex(input, opts) {
    const o = opts || {};
    const bibName = cleanStr(o.bibName || "references").replace(/\.bib$/i, "");
    const style = String(o.style || "apa7").toLowerCase();
    const built = buildInputMarkdownAndItems(input);
    const pre = preprocessMarkdown(built.markdown, { keepCommentTokens: true, calloutMode: "blockquote" });
    const citeRes = replaceCitationsInText(pre.text, built.itemMap, style, { emitTokens: true });
    const citedItems = citeRes.citedKeys.map((k) => built.itemMap.get(k)).filter(Boolean);

    const lines = [
      "\\documentclass[12pt]{article}",
      "\\usepackage[utf8]{inputenc}",
      "\\usepackage[T1]{fontenc}",
      "\\usepackage{csquotes}",
      "\\usepackage{hyperref}",
      "\\usepackage{natbib}",
      "\\begin{document}",
      "",
    ];

    if (o.auditMetadata && o.auditMetadata.status) {
      lines.push(`% Provenance Gate: ${o.auditMetadata.status} (score ${o.auditMetadata.score != null ? o.auditMetadata.score : "n/a"}/100)`);
      if (o.auditMetadata.overrideReason) lines.push(`% Override Reason: ${o.auditMetadata.overrideReason}`);
      lines.push("");
    }

    const convertLine = (raw) => {
      let s = escapeLatex(raw);
      s = s.replace(/\uE001LOOMCMT:(\d+)\uE002/g, (_, id) => {
        const c = pre.comments[Number(id)];
        return c ? ` % ${c.text.replace(/\r?\n/g, " ")}` : "";
      });
      s = s.replace(/\uE003LOOMCITE:(\d+)\uE004/g, (_, id) => {
        const tok = citeRes.citationTokens[Number(id)];
        if (!tok) return "";
        const keys = tok.refs.map((r) => r.citekey).join(",");
        const page = tok.refs.length === 1 && tok.refs[0].page ? `[p.~${escapeLatex(tok.refs[0].page)}]` : "";
        return `\\parencite${page}{${keys}}`;
      });
      s = s.replace(/\*\*([^*]+)\*\*/g, "\\textbf{$1}").replace(/\*([^*]+)\*/g, "\\textit{$1}");
      return s;
    };

    for (const rawLine of citeRes.text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) {
        lines.push("");
        continue;
      }
      if (line.startsWith("# ")) lines.push(`\\section{${convertLine(line.slice(2).trim())}}`);
      else if (line.startsWith("## ")) lines.push(`\\subsection{${convertLine(line.slice(3).trim())}}`);
      else if (line.startsWith("### ")) lines.push(`\\subsubsection{${convertLine(line.slice(4).trim())}}`);
      else if (line.startsWith(">")) lines.push(`\\begin{quote}\n${convertLine(line.replace(/^>\s?/, "").trim())}\n\\end{quote}`);
      else if (/^\uE001LOOMCMT:(\d+)\uE002$/.test(line)) {
        const m = /^\uE001LOOMCMT:(\d+)\uE002$/.exec(line);
        const c = pre.comments[Number(m[1])];
        if (c) lines.push(`% ${c.text.replace(/\r?\n/g, " ")}`);
      } else {
        lines.push(convertLine(line));
      }
    }

    lines.push("", `\\bibliographystyle{plainnat}`, `\\bibliography{${bibName}}`, "", "\\end{document}", "");

    return {
      tex: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
      bib: buildBibFile(citedItems),
      stats: {
        citations: citeRes.citationTokens.length,
        references: citedItems.length,
        comments: pre.comments.length,
      },
    };
  }

  function compileQuarto(input, opts) {
    const o = opts || {};
    const bibFile = cleanStr(o.bibFile || "references.bib");
    const style = String(o.style || "apa7").toLowerCase();
    const built = buildInputMarkdownAndItems(input);
    const pre = preprocessMarkdown(built.markdown, { keepCommentTokens: true, calloutMode: "blockquote" });
    const citeRes = replaceCitationsInText(pre.text, built.itemMap, style, { emitTokens: true });
    const citedItems = citeRes.citedKeys.map((k) => built.itemMap.get(k)).filter(Boolean);

    const heading = (input && input.outline && input.outline.heading) || (input && input.heading) || "Manuscript";
    const authors = (input && input.outline && input.outline.authors) || (input && input.authors) || "";
    const fm = ["---", `title: "${String(heading).replace(/"/g, '\\"')}"`];
    if (authors) fm.push(`author: "${String(authors).replace(/"/g, '\\"')}"`);
    fm.push(`bibliography: ${bibFile}`);
    fm.push(`format: pdf`);
    if (o.auditMetadata && o.auditMetadata.status) {
      fm.push("provenance-audit:");
      fm.push(`  status: "${o.auditMetadata.status}"`);
      if (o.auditMetadata.score != null) fm.push(`  score: ${o.auditMetadata.score}`);
      if (o.auditMetadata.overrideReason) fm.push(`  override-reason: "${String(o.auditMetadata.overrideReason).replace(/"/g, '\\"')}"`);
    }
    fm.push("---", "");

    let body = citeRes.text.replace(/\uE001LOOMCMT:(\d+)\uE002/g, (_, id) => {
      const c = pre.comments[Number(id)];
      return c ? `<!-- ${c.text.replace(/-->/g, "-- >")} -->` : "";
    });
    body = body.replace(/\uE003LOOMCITE:(\d+)\uE004/g, (_, id) => {
      const tok = citeRes.citationTokens[Number(id)];
      if (!tok) return "";
      const parts = tok.refs.map((r) => (r.page ? `@${r.citekey}, p. ${r.page}` : `@${r.citekey}`));
      return `[${parts.join("; ")}]`;
    });

    return {
      qmd: fm.join("\n") + "\n" + body.replace(/\n{3,}/g, "\n\n").trim() + "\n",
      bib: buildBibFile(citedItems),
      stats: {
        citations: citeRes.citationTokens.length,
        references: citedItems.length,
        comments: pre.comments.length,
      },
    };
  }

  function compileTypst(input, opts) {
    const o = opts || {};
    const bibFile = cleanStr(o.bibFile || "references.bib");
    const style = String(o.style || "apa7").toLowerCase();
    const built = buildInputMarkdownAndItems(input);
    const pre = preprocessMarkdown(built.markdown, { keepCommentTokens: true, calloutMode: "blockquote" });
    const citeRes = replaceCitationsInText(pre.text, built.itemMap, style, { emitTokens: true });
    const citedItems = citeRes.citedKeys.map((k) => built.itemMap.get(k)).filter(Boolean);

    const lines = [
      '#set page(paper: "us-letter", margin: 1in)',
      '#set text(font: "Linux Libertine", size: 11pt)',
      "",
    ];
    if (o.auditMetadata && o.auditMetadata.status) {
      lines.push(`// Provenance Gate: ${o.auditMetadata.status} (score ${o.auditMetadata.score != null ? o.auditMetadata.score : "n/a"}/100)`);
      if (o.auditMetadata.overrideReason) lines.push(`// Override Reason: ${o.auditMetadata.overrideReason}`);
      lines.push("");
    }

    const convertTypst = (raw) => {
      let s = escapeTypst(raw);
      s = s.replace(/\uE001LOOMCMT:(\d+)\uE002/g, (_, id) => {
        const c = pre.comments[Number(id)];
        return c ? ` // ${c.text.replace(/\r?\n/g, " ")}` : "";
      });
      s = s.replace(/\uE003LOOMCITE:(\d+)\uE004/g, (_, id) => {
        const tok = citeRes.citationTokens[Number(id)];
        if (!tok) return "";
        return tok.refs
          .map((r) => (r.page ? `#cite(<${r.citekey}>, supplement: [p. ${escapeTypst(r.page)}])` : `#cite(<${r.citekey}>)`))
          .join(" ");
      });
      return s;
    };

    for (const rawLine of citeRes.text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) {
        lines.push("");
        continue;
      }
      if (line.startsWith("# ")) lines.push(`= ${convertTypst(line.slice(2).trim())}`);
      else if (line.startsWith("## ")) lines.push(`== ${convertTypst(line.slice(3).trim())}`);
      else if (line.startsWith("### ")) lines.push(`=== ${convertTypst(line.slice(4).trim())}`);
      else if (line.startsWith(">")) lines.push(`#quote(block: true)[${convertTypst(line.replace(/^>\s?/, "").trim())}]`);
      else if (/^\uE001LOOMCMT:(\d+)\uE002$/.test(line)) {
        const m = /^\uE001LOOMCMT:(\d+)\uE002$/.exec(line);
        const c = pre.comments[Number(m[1])];
        if (c) lines.push(`// ${c.text.replace(/\r?\n/g, " ")}`);
      } else {
        lines.push(convertTypst(line));
      }
    }

    lines.push("", `#bibliography("${bibFile}")`, "");

    return {
      typ: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
      bib: buildBibFile(citedItems),
      stats: {
        citations: citeRes.citationTokens.length,
        references: citedItems.length,
        comments: pre.comments.length,
      },
    };
  }

  // ── Pre-Submission Provenance Gate ───────────────────────────────────────────

  function evaluateProvenanceGate(auditResult, items, opts) {
    const o = opts || {};
    const minGateScore = o.minGateScore != null ? Number(o.minGateScore) : 80;
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    const layer4Connected = Boolean(o.layer4Connected || auditResult);
    const blockers = [];
    const warnings = [];
    const findings = [];

    const summary = auditResult && auditResult.summary ? auditResult.summary : null;
    const score = summary && summary.score != null ? Number(summary.score) : null;

    if (summary) {
      if ((summary.unverified || 0) > 0) {
        blockers.push(`${summary.unverified} unverified quote(s) detected by Layer 4 audit`);
        findings.push({ severity: "block", label: "Unverified quotes", count: summary.unverified, detail: "Verify verbatim wording against primary source before submission." });
      }
      if ((summary.wrongPage || 0) > 0) {
        blockers.push(`${summary.wrongPage} quote(s) have shifted or wrong page locators`);
        findings.push({ severity: "block", label: "Wrong page locators", count: summary.wrongPage, detail: "Correct page numbers to match source PDF labels." });
      }
      if ((summary.variance || 0) > 0) {
        warnings.push(`${summary.variance} minor punctuation/case variance(s)`);
        findings.push({ severity: "warn", label: "Minor variance", count: summary.variance, detail: "Review punctuation/casing diffs." });
      }
      if ((summary.missingReferences || 0) > 0) {
        warnings.push(`${summary.missingReferences} missing reference entry/entries`);
        findings.push({ severity: "warn", label: "Missing references", count: summary.missingReferences, detail: "Add missing bibliography entries." });
      }
      if (score != null && score < minGateScore) {
        blockers.push(`Audit score ${score}/100 is below gate threshold (${minGateScore}/100)`);
        findings.push({ severity: "block", label: "Score below threshold", count: score, detail: `Minimum required score: ${minGateScore}/100.` });
      }
    }

    const shieldSummary = auditResult && auditResult.shield && auditResult.shield.summary ? auditResult.shield.summary : null;
    if (shieldSummary) {
      if ((shieldSummary.retracted || 0) > 0) {
        blockers.push(`${shieldSummary.retracted} retracted work(s) flagged by DOI shield`);
        findings.push({ severity: "block", label: "Retracted DOI(s)", count: shieldSummary.retracted, detail: "Remove or explicitly annotate retracted citations." });
      }
      if ((shieldSummary.concern || 0) + (shieldSummary.erratum || 0) > 0) {
        const cnt = (shieldSummary.concern || 0) + (shieldSummary.erratum || 0);
        warnings.push(`${cnt} work(s) carry concerns or errata`);
        findings.push({ severity: "warn", label: "Concern / erratum", count: cnt, detail: "Inspect publisher notices before submission." });
      }
      if ((shieldSummary.preprintSuperseded || 0) > 0) {
        warnings.push(`${shieldSummary.preprintSuperseded} preprint(s) upgraded to peer-reviewed versions`);
        findings.push({ severity: "warn", label: "Preprint upgraded", count: shieldSummary.preprintSuperseded, detail: "Consider citing the published version." });
      }
    }

    // Local tct_audit frontmatter flags on evidence cards
    let localRetracted = 0;
    let localConcern = 0;
    let localPreprint = 0;
    for (const it of list) {
      const st = normalizeAuditStatus(it.auditStatus);
      if (st === "retracted") localRetracted++;
      else if (st === "concern") localConcern++;
      else if (st === "preprint-upgraded") localPreprint++;
    }
    if (localRetracted > 0) {
      blockers.push(`${localRetracted} assigned card(s) marked retracted in tct_audit`);
      findings.push({ severity: "block", label: "Retracted card (local tct_audit)", count: localRetracted, detail: "Remove retracted evidence or log an override." });
    }
    if (localConcern > 0) {
      warnings.push(`${localConcern} assigned card(s) marked concern/erratum in tct_audit`);
      findings.push({ severity: "warn", label: "Concern card (local tct_audit)", count: localConcern, detail: "Verify errata before finalizing." });
    }
    if (localPreprint > 0) {
      warnings.push(`${localPreprint} assigned card(s) marked preprint-upgraded in tct_audit`);
      findings.push({ severity: "warn", label: "Preprint upgraded (local tct_audit)", count: localPreprint, detail: "Update reference metadata to published edition." });
    }

    if (!layer4Connected && blockers.length === 0) {
      warnings.push("Layer 4 (Citation Provenance Auditor) is not connected; checked local tct_audit metadata only.");
      findings.push({ severity: "warn", label: "Layer 4 offline", count: 1, detail: "Install or enable Citation Provenance Auditor for live verbatim verification." });
    }

    const status = blockers.length > 0 ? "block" : warnings.length > 0 ? "warn" : "pass";
    return {
      status,
      score,
      minGateScore,
      blockers,
      warnings,
      findings,
      layer4Connected,
      canExportWithoutOverride: status !== "block",
    };
  }

  function createOverrideRecord(opts) {
    const o = opts || {};
    return {
      id: `ovr-${Date.now()}-${Math.abs(hashSimple(String(o.reason || ""))) % 9999}`,
      timestamp: new Date().toISOString(),
      format: cleanStr(o.format || "docx"),
      reason: cleanStr(o.reason || "Explicit user override"),
      gateStatus: o.gate ? o.gate.status : "block",
      gateScore: o.gate ? o.gate.score : null,
      blockers: o.gate && Array.isArray(o.gate.blockers) ? [...o.gate.blockers] : [],
    };
  }

  // ── Synthetic Demo Workspace (100% PII-Free) ─────────────────────────────────

  function buildDemoWorkspace() {
    const rawItems = [
      {
        id: "demo-1",
        kind: "quote",
        citekey: "nakamura2024",
        page: "14",
        workTitle: "Provenance Graphs in Collaborative Humanities Workflows",
        authors: [{ family: "Nakamura", given: "Haruto" }, { family: "Sato", given: "Mei" }],
        year: 2024,
        containerTitle: "Journal of Digital Scholarship",
        volume: "19",
        issue: "2",
        pages: "1-24",
        doi: "10.5555/jds.2024.0192",
        lab: "Kyoto Media Lab",
        stance: "supporting",
        slot: 5,
        objectiveId: "OBJ-1",
        auditStatus: "pass",
        auditScore: 98,
        text: "Traceable evidence graphs preserve the interpretive lineage connecting archival excerpts to finished prose.",
        comment: "Strong opening definition for Section 2.1 — pair with [[Conceptual Lineage|lineage framing]].",
      },
      {
        id: "demo-2",
        kind: "quote",
        citekey: "okonkwo2025",
        page: "312",
        workTitle: "Measuring Epistemic Concentration in Systematic Reviews",
        authors: [{ family: "Okonkwo", given: "Chidi" }],
        year: 2025,
        containerTitle: "Research Synthesis Quarterly",
        volume: "12",
        issue: "1",
        pages: "305-329",
        doi: "10.5555/rsq.2025.0305",
        lab: "Lagos Synthesis Group",
        stance: "supporting",
        slot: 4,
        objectiveId: "OBJ-2",
        auditStatus: "pass",
        auditScore: 96,
        text: "When a single research team supplies more than half of coded claims, effective diversity collapses below two independent voices.",
        comment: "Cite alongside Shannon effective count formula.",
      },
      {
        id: "demo-3",
        kind: "quote",
        citekey: "lindholm2023",
        page: "88",
        workTitle: "Automated Citation Pipelines and Silent Locator Drift",
        authors: [{ family: "Lindholm", given: "Astrid" }, { family: "Berg", given: "Jonas" }],
        year: 2023,
        containerTitle: "Information Integrity Review",
        volume: "7",
        issue: "4",
        pages: "75-99",
        doi: "10.5555/iir.2023.0088",
        lab: "Uppsala Verification Lab",
        stance: "methodological",
        slot: 6,
        objectiveId: "OBJ-4",
        auditStatus: "pass",
        auditScore: 94,
        text: "Offset-preserving preprocessing reduced undetected pagination errors by sixty-four percent across multi-author drafts.",
      },
      {
        id: "demo-4",
        kind: "dialectical-pair",
        citekey: "delgado2021",
        counterCitekey: "ferreira2024",
        page: "42",
        counterPage: "119",
        workTitle: "Markdown Portability vs. Word Review Culture",
        authors: [{ family: "Delgado", given: "Sofia" }],
        counterAuthors: [{ family: "Ferreira", given: "Tiago" }],
        year: 2021,
        counterYear: 2024,
        containerTitle: "Scholarly Publishing Perspectives",
        volume: "4",
        issue: "3",
        pages: "38-55",
        doi: "10.5555/spp.2021.0042",
        lab: "Madrid Publishing Studio",
        stance: "contrasting",
        slot: 2,
        objectiveId: "OBJ-3",
        auditStatus: "pass",
        auditScore: 92,
        text: "Plain-text drafting eliminates vendor lock-in for solo scholars.",
        counterText: "Editorial teams still mandate native Word margin comments during final copyediting.",
        comment: "Central tension justifying native OOXML comment export.",
      },
      {
        id: "demo-5",
        kind: "constellation-bridge",
        citekey: "haddad2025",
        page: "19",
        workTitle: "Cross-Layer Integrity Audits Before Submission",
        authors: [{ family: "Haddad", given: "Nadia" }],
        year: 2025,
        containerTitle: "Open Science Systems",
        volume: "3",
        issue: "2",
        pages: "10-28",
        doi: "10.5555/oss.2025.0019",
        lab: "Montreal Open Methods",
        stance: "neutral",
        slot: 7,
        objectiveId: "OBJ-5",
        auditStatus: "preprint-upgraded",
        auditScore: 84,
        pivot: "Verification Gate -> Manuscript Export",
        text: "Linking pre-submission quote audits directly to document compilation closes the gap between note-taking tools and peer review.",
        comment: "Check whether published journal pagination shifted from preprint.",
      },
      {
        id: "demo-6",
        kind: "quote",
        citekey: "kowalski2019",
        page: "55",
        workTitle: "Legacy Heuristic Verification Claims (Withdrawn)",
        authors: [{ family: "Kowalski", given: "Piotr" }],
        year: 2019,
        containerTitle: "Archival Computing Notes",
        volume: "11",
        issue: "1",
        pages: "50-61",
        doi: "10.5555/acn.2019.0055",
        lab: "Gdansk Testbed",
        stance: "contrasting",
        slot: 3,
        objectiveId: "OBJ-3",
        auditStatus: "retracted",
        auditScore: 22,
        text: "Manual spot-checking catches virtually all formatting and citation defects without automated checks.",
        comment: "Retracted example included to demonstrate the Layer 4 Provenance Gate.",
      },
      {
        id: "demo-7",
        kind: "quote",
        citekey: "nakamura2024",
        page: "18",
        workTitle: "Provenance Graphs in Collaborative Humanities Workflows",
        authors: [{ family: "Nakamura", given: "Haruto" }, { family: "Sato", given: "Mei" }],
        year: 2024,
        containerTitle: "Journal of Digital Scholarship",
        volume: "19",
        issue: "2",
        pages: "1-24",
        doi: "10.5555/jds.2024.0192",
        lab: "Kyoto Media Lab",
        stance: "supporting",
        slot: 1,
        objectiveId: "OBJ-1",
        auditStatus: "pass",
        auditScore: 98,
        text: "Authors retain conceptual ownership when every paragraph links directly back to coded source cards.",
      },
      {
        id: "demo-8",
        kind: "quote",
        citekey: "lindholm2023",
        page: "91",
        workTitle: "Automated Citation Pipelines and Silent Locator Drift",
        authors: [{ family: "Lindholm", given: "Astrid" }, { family: "Berg", given: "Jonas" }],
        year: 2023,
        containerTitle: "Information Integrity Review",
        volume: "7",
        issue: "4",
        pages: "75-99",
        doi: "10.5555/iir.2023.0088",
        lab: "Uppsala Verification Lab",
        stance: "supporting",
        slot: 4,
        objectiveId: "OBJ-2",
        auditStatus: "pass",
        auditScore: 94,
        text: "Structured margin comments allow reviewers to inspect provenance metadata without cluttering main text.",
      },
      {
        id: "demo-9",
        kind: "quote",
        citekey: "okonkwo2025",
        page: "320",
        workTitle: "Measuring Epistemic Concentration in Systematic Reviews",
        authors: [{ family: "Okonkwo", given: "Chidi" }],
        year: 2025,
        containerTitle: "Research Synthesis Quarterly",
        volume: "12",
        issue: "1",
        pages: "305-329",
        doi: "10.5555/rsq.2025.0305",
        lab: "Lagos Synthesis Group",
        stance: "methodological",
        slot: 6,
        objectiveId: "OBJ-4",
        auditStatus: "pass",
        auditScore: 96,
        text: "Reporting both Shannon exponential entropy and inverse Simpson counts exposes tail dominance that raw paper counts conceal.",
      },
      {
        id: "demo-10",
        kind: "quote",
        citekey: "delgado2021",
        page: "47",
        workTitle: "Markdown Portability vs. Word Review Culture",
        authors: [{ family: "Delgado", given: "Sofia" }],
        year: 2021,
        containerTitle: "Scholarly Publishing Perspectives",
        volume: "4",
        issue: "3",
        pages: "38-55",
        doi: "10.5555/spp.2021.0042",
        lab: "Madrid Publishing Studio",
        stance: "neutral",
        slot: 8,
        objectiveId: "OBJ-1",
        auditStatus: "pass",
        auditScore: 92,
        text: "Earlier plain-text workflows relied on fragile external command-line converters unsuitable for mobile tablets.",
      },
      {
        id: "demo-11",
        kind: "dialectical-pair",
        citekey: "nakamura2024",
        counterCitekey: "delgado2021",
        page: "21",
        counterPage: "49",
        workTitle: "Provenance Graphs in Collaborative Humanities Workflows",
        authors: [{ family: "Nakamura", given: "Haruto" }, { family: "Sato", given: "Mei" }],
        counterAuthors: [{ family: "Delgado", given: "Sofia" }],
        year: 2024,
        counterYear: 2021,
        containerTitle: "Journal of Digital Scholarship",
        volume: "19",
        issue: "2",
        pages: "1-24",
        doi: "10.5555/jds.2024.0192",
        lab: "Kyoto Media Lab",
        stance: "contrasting",
        slot: 2,
        objectiveId: "OBJ-3",
        auditStatus: "pass",
        auditScore: 97,
        text: "Structured XML export preserves full fidelity for committee reviewers.",
        counterText: "Minimalist writers prefer single-file Markdown exports with zero post-processing.",
      },
      {
        id: "demo-12",
        kind: "quote",
        citekey: "haddad2025",
        page: "24",
        workTitle: "Cross-Layer Integrity Audits Before Submission",
        authors: [{ family: "Haddad", given: "Nadia" }],
        year: 2025,
        containerTitle: "Open Science Systems",
        volume: "3",
        issue: "2",
        pages: "10-28",
        doi: "10.5555/oss.2025.0019",
        lab: "Montreal Open Methods",
        stance: "supporting",
        slot: 9,
        objectiveId: "OBJ-5",
        auditStatus: "preprint-upgraded",
        auditScore: 84,
        text: "Explicit override logs maintain accountability when scholars intentionally cite disputed or historical works.",
      },
    ];

    const items = rawItems.map(normalizeEvidenceItem);
    const outline = createOutlineState({
      heading: "From Coded Literature Notes to Submission-Ready Manuscripts",
      authors: "Synthetic Demo Corpus",
      sections: [
        {
          id: "sec-2-1",
          code: "\u00A72.1",
          heading: "Theoretical Foundations & Scope",
          description: "Anchor conceptual definitions, core frameworks, and analytical boundaries.",
          objectiveId: "OBJ-1",
          slotNum: 5,
          prose: "Recent scholarship emphasizes keeping [[Provenance Graphs|interpretive provenance]] intact across synthesis stages %% Double-check framing against reviewer rubric. %%.",
          itemIds: ["demo-1", "demo-7", "demo-10"],
        },
        {
          id: "sec-2-2",
          code: "\u00A72.2",
          heading: "Empirical Evidence & Convergent Findings",
          description: "Synthesize replicated empirical outcomes and primary evidentiary claims.",
          objectiveId: "OBJ-2",
          slotNum: 4,
          prose: "Empirical audits demonstrate how concentration metrics and automated comment preservation improve synthesis rigor.",
          itemIds: ["demo-2", "demo-8"],
        },
        {
          id: "sec-2-3",
          code: "\u00A72.3",
          heading: "Dialectical Tensions & Competing Views",
          description: "Juxtapose contradictory findings, normative debates, and boundary failures.",
          objectiveId: "OBJ-3",
          slotNum: 2,
          prose: "Two persistent tensions shape scholarly drafting tools.",
          itemIds: ["demo-4", "demo-11"],
        },
        {
          id: "sec-2-4",
          code: "\u00A72.4",
          heading: "Methodological Traditions & Limitations",
          description: "Compare study designs, sampling protocols, and instrument limitations.",
          objectiveId: "OBJ-4",
          slotNum: 6,
          prose: "Evaluating both entropy-based diversity and offset-preserving parsers clarifies trade-offs.",
          itemIds: ["demo-3", "demo-9"],
        },
        {
          id: "sec-2-5",
          code: "\u00A72.5",
          heading: "Open Gaps & Synthesis Bridges",
          description: "Highlight unresolved questions and structural bridges motivating this study.",
          objectiveId: "OBJ-5",
          slotNum: 7,
          prose: "Connecting pre-submission audits directly to OOXML compilation bridges Layer 3 and Layer 4.",
          itemIds: ["demo-5", "demo-12"],
        },
      ],
    });
    return { items, outline, unassignedSampleIds: ["demo-6"] };
  }

  // ── Pure-Vector Bento SVGs (Copper-Terracotta #fb923c -> #c2410c) ────────────

  function renderLoomLogoBentoSVG(theme) {
    const isLight = theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const cell = isLight ? "#ffffff" : "#111827";
    const stroke = isLight ? "#cbd5e1" : "#24324a";
    const muted = isLight ? "#64748b" : "#94a3b8";
    const acc = isLight ? "#ea580c" : "#fb923c";
    const hubTop = isLight ? "#f97316" : "#fb923c";
    const hubBot = isLight ? "#9a3412" : "#c2410c";
    const ok = isLight ? "#059669" : "#34d399";
    const warn = isLight ? "#d97706" : "#fbbf24";
    const gradId = `el-logo-hub-${isLight ? "light" : "dark"}`;

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Evidence Loom logo">`,
      `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">`,
      `<stop offset="0" stop-color="${hubTop}"/><stop offset="1" stop-color="${hubBot}"/>`,
      `</linearGradient></defs>`,
      `<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
      `<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#${gradId})"/>`,
      // Woven shuttle-loom glyph
      `<path d="M12.5 13 V33 M19 11.5 V34.5 M25.5 13 V33" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.55"/>`,
      `<path d="M10.5 17.5 C15 15.2 23 19.8 27.5 17.5 M10.5 23 C15 25.3 23 20.7 27.5 23 M10.5 28.5 C15 26.2 23 30.8 27.5 28.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>`,
      // Bezier signal conduits
      `<path d="M33 15.5 C36.5 15.5 36.5 10.5 40 10.5 M33 23 L40 23 M33 30.5 C36.5 30.5 36.5 35.5 40 35.5" fill="none" stroke="${acc}" stroke-width="1.25" stroke-linecap="round" opacity="0.86"/>`,
      `<circle cx="36.3" cy="23" r="1.4" fill="${acc}"/>`,
      // 3 stacked Bento cards
      `<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="${cell}" stroke="${acc}" stroke-opacity="0.55"/>`,
      `<rect x="43.5" y="9" width="16" height="2.6" rx="1.3" fill="${muted}" opacity="0.72"/>`,
      `<circle cx="65.8" cy="10.25" r="2.2" fill="${acc}"/>`,
      `<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="${cell}" stroke="${ok}" stroke-opacity="0.55"/>`,
      `<rect x="43.5" y="21.75" width="13.5" height="2.6" rx="1.3" fill="${muted}" opacity="0.72"/>`,
      `<circle cx="65.8" cy="23" r="2.2" fill="${ok}"/>`,
      `<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="${cell}" stroke="${warn}" stroke-opacity="0.55"/>`,
      `<rect x="43.5" y="34.5" width="11" height="2.6" rx="1.3" fill="${warn}" opacity="0.88"/>`,
      `<rect x="56" y="34.5" width="5.5" height="2.6" rx="1.3" fill="${muted}" opacity="0.55"/>`,
      `<circle cx="65.8" cy="35.75" r="2.2" fill="${ok}"/>`,
      `</svg>`,
    ].join("");
  }

  function renderLoomTabBannerSVG(tabId, theme) {
    const isLight = theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const cell = isLight ? "#ffffff" : "#111827";
    const cell2 = isLight ? "#f1f5f9" : "#162033";
    const stroke = isLight ? "#cbd5e1" : "#24324a";
    const muted = isLight ? "#64748b" : "#94a3b8";
    const acc = isLight ? "#ea580c" : "#fb923c";
    const ok = isLight ? "#059669" : "#34d399";
    const warn = isLight ? "#d97706" : "#fbbf24";
    const dots = ["#FFD400", "#F19837", "#FF6666", "#5FB236", "#2EA8E5", "#9956BE", "#E56EEE", "#7E8386", "#FFFFFF"];

    if (tabId === "meters") {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Epistemic Evidence Meters banner">`,
        `<rect x="0.5" y="0.5" width="143" height="55" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
        `<rect x="6" y="6" width="52" height="44" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.55"/>`,
        `<rect x="13" y="30" width="6" height="14" rx="2" fill="${ok}"/>`,
        `<rect x="22" y="20" width="6" height="24" rx="2" fill="${acc}"/>`,
        `<rect x="31" y="14" width="6" height="30" rx="2" fill="${ok}"/>`,
        `<rect x="40" y="24" width="6" height="20" rx="2" fill="${warn}"/>`,
        `<rect x="49" y="34" width="4" height="10" rx="2" fill="${muted}" opacity="0.6"/>`,
        `<rect x="64" y="6" width="74" height="20" rx="5" fill="${cell2}" stroke="${stroke}"/>`,
        `<rect x="70" y="11" width="38" height="3.5" rx="1.75" fill="${acc}"/>`,
        `<rect x="70" y="18" width="24" height="3" rx="1.5" fill="${muted}" opacity="0.65"/>`,
        `<circle cx="129" cy="16" r="3" fill="${ok}"/>`,
        `<rect x="64" y="30" width="74" height="20" rx="5" fill="${cell}" stroke="${stroke}"/>`,
        dots.map((c, idx) => `<circle cx="${73 + idx * 7.2}" cy="40" r="2.4" fill="${c}" stroke="${c === "#FFFFFF" ? "#64748b" : "none"}" stroke-width="0.6"/>`).join(""),
        `</svg>`,
      ].join("");
    }

    if (tabId === "compiler") {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Manuscript Compiler banner">`,
        `<rect x="0.5" y="0.5" width="143" height="55" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
        `<rect x="8" y="8" width="44" height="40" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.6"/>`,
        `<rect x="14" y="14" width="22" height="3.5" rx="1.5" fill="${acc}"/>`,
        `<rect x="14" y="21" width="30" height="2.6" rx="1.3" fill="${muted}" opacity="0.72"/>`,
        `<rect x="14" y="27" width="27" height="2.6" rx="1.3" fill="${muted}" opacity="0.58"/>`,
        `<rect x="14" y="33" width="32" height="2.6" rx="1.3" fill="${muted}" opacity="0.48"/>`,
        `<rect x="14" y="39" width="18" height="2.6" rx="1.3" fill="${ok}" opacity="0.8"/>`,
        `<path d="M52 28 H68" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>`,
        `<path d="M64 23 L70 28 L64 33" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<rect x="74" y="7" width="62" height="10" rx="4" fill="${cell2}" stroke="${acc}" stroke-opacity="0.55"/>`,
        `<rect x="81" y="10.8" width="24" height="2.4" rx="1.2" fill="${acc}"/>`,
        `<circle cx="128" cy="12" r="2.2" fill="${ok}"/>`,
        `<rect x="74" y="22.5" width="62" height="10" rx="4" fill="${cell}" stroke="${stroke}"/>`,
        `<rect x="81" y="26.3" width="20" height="2.4" rx="1.2" fill="${muted}" opacity="0.7"/>`,
        `<circle cx="128" cy="27.5" r="2.2" fill="${acc}"/>`,
        `<rect x="74" y="38" width="62" height="10" rx="4" fill="${cell}" stroke="${stroke}"/>`,
        `<rect x="81" y="41.8" width="28" height="2.4" rx="1.2" fill="${muted}" opacity="0.7"/>`,
        `<circle cx="128" cy="43" r="2.2" fill="${warn}"/>`,
        `</svg>`,
      ].join("");
    }

    if (tabId === "gate") {
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Pre-Submission Provenance Gate banner">`,
        `<rect x="0.5" y="0.5" width="143" height="55" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
        `<rect x="8" y="8" width="42" height="40" rx="7" fill="${cell}" stroke="${warn}" stroke-opacity="0.65"/>`,
        `<path d="M29 15 L39 19.2 V27.5 C39 33.8 34.8 38.6 29 41 C23.2 38.6 19 33.8 19 27.5 V19.2 Z" fill="${warn}" fill-opacity="0.22" stroke="${warn}" stroke-width="1.6" stroke-linejoin="round"/>`,
        `<path d="M24.6 27.8 L27.6 31 L33.6 24.4" fill="none" stroke="${ok}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<rect x="58" y="8" width="78" height="12" rx="4" fill="${cell2}" stroke="${ok}" stroke-opacity="0.55"/>`,
        `<rect x="65" y="12.5" width="38" height="3" rx="1.5" fill="${ok}" opacity="0.82"/>`,
        `<circle cx="128" cy="14" r="2.4" fill="${ok}"/>`,
        `<rect x="58" y="23" width="78" height="12" rx="4" fill="${cell}" stroke="${warn}" stroke-opacity="0.55"/>`,
        `<rect x="65" y="27.5" width="30" height="3" rx="1.5" fill="${warn}" opacity="0.82"/>`,
        `<circle cx="128" cy="29" r="2.4" fill="${warn}"/>`,
        `<rect x="58" y="38" width="78" height="10" rx="4" fill="${cell}" stroke="${stroke}"/>`,
        `<rect x="65" y="41.8" width="44" height="2.4" rx="1.2" fill="${muted}" opacity="0.68"/>`,
        `</svg>`,
      ].join("");
    }

    // Default: "outline"
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Outline Loom banner">`,
      `<rect x="0.5" y="0.5" width="143" height="55" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
      `<rect x="6" y="6" width="56" height="44" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.6"/>`,
      `<path d="M16 14 V42 M34 12 V44 M52 14 V42" stroke="${acc}" stroke-width="1" opacity="0.35"/>`,
      `<path d="M12 18 C22 14 42 22 56 18 M12 28 C22 32 42 24 56 28 M12 38 C22 34 42 42 56 38" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>`,
      `<circle cx="24" cy="17" r="2.6" fill="#2EA8E5"/>`,
      `<circle cx="42" cy="27" r="2.6" fill="#5FB236"/>`,
      `<circle cx="28" cy="37" r="2.6" fill="#F19837"/>`,
      `<rect x="68" y="6" width="70" height="19" rx="5" fill="${cell2}" stroke="${stroke}"/>`,
      `<rect x="74" y="11" width="26" height="3.2" rx="1.6" fill="${acc}"/>`,
      `<rect x="74" y="17.5" width="44" height="2.6" rx="1.3" fill="${muted}" opacity="0.6"/>`,
      `<rect x="68" y="30" width="70" height="20" rx="5" fill="${cell}" stroke="${stroke}"/>`,
      dots.slice(0, 7).map((c, idx) => `<circle cx="${76 + idx * 8.6}" cy="40" r="2.4" fill="${c}"/>`).join(""),
      `</svg>`,
    ].join("");
  }

  return {
    DEFAULT_TAXONOMY_SLOTS,
    DEFAULT_OUTLINE_SECTIONS,
    AUDIT_SEVERITY,
    VALID_STANCES,
    VALID_KINDS,
    parseAuthorName,
    parseAuthorList,
    parseYear,
    parseFrontmatterBlock,
    normalizeAuditStatus,
    normalizeStance,
    normalizeKind,
    normalizeCitekey,
    normalizeEvidenceItem,
    extractEvidenceFromMarkdown,
    createOutlineState,
    addSection,
    removeSection,
    reorderSection,
    assignEvidenceToSection,
    unassignEvidenceFromSection,
    moveEvidenceBetweenSections,
    reorderEvidenceInSection,
    emitSectionDraft,
    emitOutlineMarkdown,
    computeEpistemicMeters,
    extractObsidianComments,
    stripWikilinks,
    flattenCallouts,
    preprocessMarkdown,
    formatInlineCitation,
    formatBibliographyEntry,
    formatBibliography,
    replaceCitationsInText,
    crc32,
    utf8Encode,
    utf8Decode,
    buildZip,
    parseZipEntries,
    xmlEscape,
    buildZoteroFieldInstr,
    compileDocx,
    escapeLatex,
    escapeTypst,
    formatBibtexEntry,
    compileLatex,
    compileQuarto,
    compileTypst,
    evaluateProvenanceGate,
    createOverrideRecord,
    buildDemoWorkspace,
    renderLoomLogoBentoSVG,
    renderLoomTabBannerSVG,
  };
});
