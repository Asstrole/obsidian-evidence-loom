"use strict";

const obsidian = require("obsidian");
const core = require("./core/loom-core.js");
const irbCore = require("./core/irb-shield-core.js");
const {
  appendPipelineStagePill,
  appendSuiteDoctorButton,
  appendBetaBadge,
  bindWorkspaceNavButtons,
  copyTextInHostWindow,
  mountGuideQuestionIcon,
  openModalInHostDoc,
  openStudioGuideModal,
  openWorkspaceMoreMenu,
  recordWorkspaceNavState,
  renderUnifiedHeader,
  showWindowAwareNotice,
  stageUniversalShareKitAssets,
  dismissActiveWorkspaceMenu,
  teardownFloatingSuiteDocks,
  teardownSuiteWorkspaceHistoryIfEmpty,
  installSuiteMultiWindowMenuGuard,
  teardownSuiteMultiWindowMenuGuard,
  enhanceAporiaChartStage,
  openObsidianFileTarget,
  pairButtonWithDualOpenPopout,
  createAvionicsSelect,
  replaceSettingDropdownWithAvionicsSelect,
  createAvionicsRockerSwitch,
  renderSemicircularAvionicsGaugeSvg,
  mountAvionicsSvg,
  bindObsidianShareKitToggle,
} = require("./ui/pipeline-guide-ui.js");

const {
  Plugin,
  ItemView,
  Modal,
  Notice,
  Setting,
  PluginSettingTab,
  MarkdownView,
  TFile,
  normalizePath,
  setIcon,
} = obsidian;

const VIEW_TYPE_EVIDENCE_LOOM = "evidence-loom-workspace";
const SVG_NS = "http://www.w3.org/2000/svg";

const DEFAULT_SETTINGS = {
  literatureFolder: "_Literature_Notes",
  outputFolder: "_Manuscripts",
  stagingFolder: "_Manuscripts/_Loom_Staging",
  defaultStyle: "apa7",
  includeWordComments: true,
  zoteroFieldCodes: false,
  requireProvenanceGate: true,
  minGateScore: 80,
  embedAuditMetadata: true,
  commentAuthor: "Evidence Loom",
  referenceYear: 0,
  themeMode: "follow",
  activeTab: "outline",
  cartOpen: true,
  inspectorOpen: true,
  cartSplitPct: 30,
  inspectorStackPct: 68,
};

const TAB_META = {
  outline: {
    id: "outline",
    label: "Outline Loom",
    kicker: "LAYER 3.5 · STRUCTURED DRAFTING",
    heading: "Outline Loom & Evidence Assignment",
    desc: "Weave coded quote cards, Dialectical Pairs, and Constellation bridges directly into manuscript sections — 100% offline.",
  },
  meters: {
    id: "meters",
    label: "Evidence Meters",
    kicker: "PRE-DRAFTING EPISTEMIC CHECKS",
    heading: "Epistemic Diversity, Balance & Coverage",
    desc: "Inspect Shannon/Simpson author diversity (N_eff), stance ratio, recency IQR, retraction safety, and 9-slot coverage before exporting.",
  },
  compiler: {
    id: "compiler",
    label: "Compiler & Export",
    kicker: "ZERO-CLI PURE-JS COMPILER",
    heading: "Submission-Ready Manuscript Export",
    desc: "Compile directly to OOXML .docx (with native Word margin comments & optional Zotero field codes), .tex, .qmd, .typ, or clean .md.",
  },
  gate: {
    id: "gate",
    label: "Pre-Submission Gate",
    kicker: "CLOSED-LOOP LAYER 4 INTEGRITY",
    heading: "Pre-Submission Provenance Gate",
    desc: "Run Citation Provenance checks prior to export, inspect blockers or retracted DOIs, and keep an explicit override audit trail.",
  },
  rebuttal: {
    id: "rebuttal",
    label: "R&R Rebuttal",
    kicker: "PEER-REVIEW REVISION STUDIO",
    heading: "Revise & Resubmit Point-by-Point Rebuttal Studio",
    desc: "Parse reviewer letters or advisor .docx margin comments into Critique Cards, ground responses in verified vault evidence, and compile publication-ready Response to Reviewers .docx packets.",
  },
};

// ── Pop-out-safe DOM & SVG helpers ───────────────────────────────────────────

function getDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined" && activeDocument) return activeDocument;
  return typeof document !== "undefined" ? document : null;
}

function getWin(el) {
  const doc = getDoc(el);
  if (doc && doc.defaultView) return doc.defaultView;
  if (typeof activeWindow !== "undefined" && activeWindow) return activeWindow;
  return typeof window !== "undefined" ? window : null;
}

function setObsTip(el, text, position) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", position || "top");
}

function appendSafeSvg(host, svgMarkup) {
  if (!host || !svgMarkup || typeof DOMParser !== "function") return;
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(svgMarkup, "image/svg+xml");
    const svgRoot = parsed && parsed.documentElement;
    if (svgRoot && svgRoot.nodeName && svgRoot.nodeName.toLowerCase() === "svg") {
      const doc = getDoc(host);
      if (doc && typeof doc.importNode === "function") {
        host.appendChild(doc.importNode(svgRoot, true));
      }
    }
  } catch (_) {
    // Graceful skip if SVG parsing fails.
  }
}

function renderAporiaAtelierEmblemSVG(theme, size) {
  const isLight = theme === "light";
  const sz = size || 16;
  const ring = isLight ? "#4F46E5" : "#6366F1";
  const spark = isLight ? "#7C3AED" : "#A78BFA";
  const apex = isLight ? "#6D28D9" : "#8B5CF6";
  const bar = isLight ? "#5B21B6" : "#7C3AED";
  const nodeStroke = isLight ? "#DDD6FE" : "#C4B5FD";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="${sz}" height="${sz}" role="img" aria-label="Aporia Atelier">`,
    `<path d="M 19.8 4.2 A 11.4 11.4 0 1 0 23.8 8.2" fill="none" stroke="${ring}" stroke-width="1.75" stroke-linecap="round"/>`,
    `<circle cx="22.3" cy="5.7" r="1.5" fill="${spark}"/>`,
    `<path d="M 8.6 20.4 L 14 7.0 L 19.4 20.4" fill="none" stroke="${apex}" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<line x1="10.6" y1="15.8" x2="17.4" y2="15.8" stroke="${bar}" stroke-width="1.45" stroke-linecap="round"/>`,
    `<circle cx="14" cy="15.8" r="1.75" fill="${bar}" stroke="${nodeStroke}" stroke-width="0.9"/>`,
    `</svg>`,
  ].join("");
}

function appendElAporiaAtelierMark(parent, label, theme, pushedRight) {
  if (!parent) return null;
  const tipBase = `Aporia Atelier · Scholarly Research Suite — ${label}`;
  const win = parent.ownerDocument && parent.ownerDocument.defaultView;
  const appRef = (win && win.app) || (typeof window !== "undefined" && window.app) || null;
  const hasCc = Boolean(appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["taxonomy-pdf-triage:open-command-center"]);
  const tipFull = hasCc ? `${tipBase} · Click to open Command Center` : `${tipBase} · Click to open Quick Guide`;
  const go = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    try {
      if (appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["taxonomy-pdf-triage:open-command-center"]) {
        appRef.commands.executeCommandById("taxonomy-pdf-triage:open-command-center");
      } else if (appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["evidence-loom:open-quick-guide"]) {
        appRef.commands.executeCommandById("evidence-loom:open-quick-guide");
      } else if (appRef && appRef.setting) {
        appRef.setting.open();
        if (typeof appRef.setting.openTabById === "function") appRef.setting.openTabById("evidence-loom");
      }
    } catch (_err) {}
  };
  const seal = parent.createEl("button", {
    type: "button",
    cls: `el-aa-corner-seal${pushedRight ? " is-pushed-right" : ""}`,
  });
  setObsTip(seal, tipFull, "top");
  appendSafeSvg(seal, renderAporiaAtelierEmblemSVG(theme, 22));
  seal.addEventListener("click", go);
  return seal;
}

function setCssVar(el, name, value) {
  if (el && el.style && typeof el.style.setProperty === "function") {
    el.style.setProperty(name, value);
  }
}

function sanitizeFileSlug(name) {
  return (
    String(name || "manuscript")
      .replace(/[\\/:*?"<>|#^\[\]]+/g, " ")
      .replace(/\s+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "manuscript"
  );
}

function createDotSpan(parent, hex, sizeClass) {
  const isWhite = String(hex || "").toUpperCase() === "#FFFFFF";
  const dot = parent.createSpan({
    cls: `el-slot-dot ${sizeClass || ""} ${isWhite ? "is-white" : ""}`.trim(),
    text: "\u25CF",
  });
  setCssVar(dot, "--el-dot-color", hex || "#fb923c");
  return dot;
}

function createScoreRing(parent, score) {
  const doc = getDoc(parent);
  if (!doc) return;
  const numeric = score == null ? 0 : Math.max(0, Math.min(100, Math.round(score)));
  const wrap = parent.createDiv({ cls: "el-ring" });
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 44 44");
  const circ = 2 * Math.PI * 18;
  const bgCircle = doc.createElementNS(SVG_NS, "circle");
  bgCircle.setAttribute("cx", "22");
  bgCircle.setAttribute("cy", "22");
  bgCircle.setAttribute("r", "18");
  bgCircle.setAttribute("class", "el-ring-bg");
  svg.appendChild(bgCircle);

  if (score != null && numeric > 0) {
    const fgCircle = doc.createElementNS(SVG_NS, "circle");
    fgCircle.setAttribute("cx", "22");
    fgCircle.setAttribute("cy", "22");
    fgCircle.setAttribute("r", "18");
    const tone = numeric >= 85 ? "is-ok" : numeric >= 60 ? "is-warn" : "is-bad";
    fgCircle.setAttribute("class", `el-ring-fg ${tone}`);
    fgCircle.setAttribute("stroke-dasharray", `${(circ * numeric) / 100} ${circ}`);
    fgCircle.setAttribute("transform", "rotate(-90 22 22)");
    svg.appendChild(fgCircle);
  }

  wrap.appendChild(svg);
  wrap.createDiv({ cls: "el-ring-num", text: score == null ? "—" : String(numeric) });
}

function formatAuditPillInfo(status) {
  const s = core.normalizeAuditStatus(status);
  if (s === "pass") return { label: "Verified", cls: "is-ok" };
  if (s === "warn") return { label: "Warn", cls: "is-outdated" };
  if (s === "preprint-upgraded") return { label: "Preprint", cls: "is-outdated" };
  if (s === "concern") return { label: "Concern", cls: "is-outdated" };
  if (s === "retracted") return { label: "Retracted", cls: "is-danger" };
  return { label: "Unaudited", cls: "is-disabled" };
}

function getEffectiveUiTheme(plugin, el) {
  if (plugin && plugin.settings && plugin.settings.themeMode === "light") return "light";
  if (plugin && plugin.settings && plugin.settings.themeMode === "oled") return "dark";
  const doc = getDoc(el);
  return doc && doc.body && doc.body.classList.contains("theme-light") ? "light" : "dark";
}

// ── Modals ───────────────────────────────────────────────────────────────────

function renderElModalHeader(modal, plugin, titleText, emblemLabel, opts = {}) {
  const box = modal.contentEl;
  if (modal.titleEl && modal.titleEl.parentElement) {
    modal.titleEl.empty();
    modal.titleEl.style.display = "none";
  }
  const theme = getEffectiveUiTheme(plugin, box);
  const uhead = renderUnifiedHeader(box, modal.app, {
    variant: "modal",
    inModal: true,
    extraClass: "el-aa-modal-head",
    rightClass: "el-modal-head-right",
    stageId: "l35",
    tone: "loom",
    bentoSvg: core.renderLoomLogoBentoSVG(theme),
    title: titleText,
    subtitle: opts.subtitle || "",
    titleTag: "h3",
  });
  const right = uhead.rightEl;
  if (typeof appendBetaBadge === "function") {
    appendBetaBadge(right, modal.app, { sourcePluginId: "evidence-loom", sourcePluginName: titleText });
  }
  if (typeof appendSuiteDoctorButton === "function") {
    appendSuiteDoctorButton(right, modal.app, {
      compact: true,
      sourcePluginId: "evidence-loom",
      sourcePluginName: titleText,
    });
  }
  if (!opts.hideHelp && typeof openStudioGuideModal === "function") {
    const helpBtn = right.createEl("button", {
      type: "button",
      cls: "aa-guide-icon-btn is-compact",
      attr: { "aria-label": `Open Evidence Loom Guide (${emblemLabel || titleText})` },
    });
    mountGuideQuestionIcon(helpBtn, 13);
    setObsTip(helpBtn, `Open Evidence Loom Visual Guide (${emblemLabel || titleText})`);
    helpBtn.addEventListener("click", () => {
      const targetTab = opts.helpTab || "outline";
      if (plugin && typeof plugin.openModalInWindow === "function") {
        plugin.openModalInWindow(new EvidenceLoomQuickGuideModal(modal.app, plugin, targetTab), helpBtn);
      } else {
        openStudioGuideModal(modal.app, "evidence-loom", { initialTab: targetTab, sourceEl: helpBtn });
      }
    });
  }
  appendElAporiaAtelierMark(right, emblemLabel || titleText, theme, false);
  return uhead.rootEl;
}

function appendRichDescSegments(parent, segments) {
  if (!parent || !Array.isArray(segments)) return;
  for (const seg of segments) {
    if (!seg) continue;
    if (typeof seg === "string") {
      parent.appendText(seg);
    } else if (typeof seg === "object" && seg.code) {
      parent.createEl("code", { text: String(seg.code) });
    } else if (typeof seg === "object" && seg.strong) {
      parent.createEl("strong", { text: String(seg.strong) });
    }
  }
}

function focusRevealedElLeaf(leaf, sourceDoc, viewLabel) {
  const leafDoc = leaf && leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument;
  try {
    if (leafDoc && leafDoc.defaultView && typeof leafDoc.defaultView.focus === "function") {
      leafDoc.defaultView.focus();
    }
  } catch (_) {}
  if (sourceDoc && leafDoc && leafDoc !== sourceDoc && typeof showWindowAwareNotice === "function") {
    showWindowAwareNotice(sourceDoc, `Focused existing ${viewLabel} in its open window.`);
  }
}

class EvidenceLoomQuickGuideModal extends Modal {
  constructor(app, plugin, initialTab = "outline-loom") {
    super(app);
    this.plugin = plugin;
    this.activeTab = initialTab || "outline-loom";
  }

  open() {
    if (typeof openStudioGuideModal === "function") {
      const actions = [];
      const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
      if (reg && typeof reg.createLivingMicroStudy === "function") {
        actions.push({
          label: "Create Living Micro-Study",
          closeOnClick: true,
          onClick: () => { void reg.createLivingMicroStudy(); },
        });
      }
      if (this.plugin && typeof this.plugin.loadDemoWorkspace === "function") {
        actions.push({
          label: "🧪 Load Synthetic Demo",
          accent: true,
          closeOnClick: true,
          onClick: () => { void this.plugin.loadDemoWorkspace(); },
        });
      }
      return openStudioGuideModal(this.app, "evidence-loom", {
        initialTab: this.activeTab,
        actions,
        targetDoc: this.hostDoc,
        sourceEl: this.sourceEl,
      });
    }
    return super.open();
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Evidence Loom — 60-Second Manuscript Guide", "Evidence Loom Guide", { hideHelp: true });
    const hostDoc = (this.containerEl && this.containerEl.ownerDocument) || box.ownerDocument;
    const isLight = Boolean(hostDoc && hostDoc.body && hostDoc.body.classList && hostDoc.body.classList.contains("theme-light"));

    const tabs = [
      { id: "anatomy", label: "Visual Anatomy" },
      { id: "recipes", label: "Run-Now Recipes" },
      { id: "syntax", label: "Meters & Syntax" },
    ];
    const bar = box.createDiv({ cls: "el-btn-row" });
    const stage = box.createDiv();

    const drawSvg = (host) => {
      const svg = host.createSvg("svg", { attr: { viewBox: "0 0 640 128", width: "100%", height: "128", role: "img", "aria-label": "Evidence Loom Manuscript Pipeline" } });
      svg.createSvg("rect", { attr: { x: "2", y: "2", width: "636", height: "124", rx: "10", fill: isLight ? "#f8fafc" : "#0b101b", stroke: isLight ? "#cbd5e1" : "#24324a" } });
      const nodes = [
        { x: 16, c: "#38bdf8", k: "1 · WEAVE & METERS", t: "Auto-Weave + Readiness", s: "Harvest notes, bridges & gauge" },
        { x: 224, c: "#f59e0b", k: "2 · GATE & SHARE CART", t: ".docx · .tex · .qmd · .typ", s: "Layer 4 gate + Share Kit Cart" },
        { x: 432, c: "#10b981", k: "3 · R&R & CHRONICLE", t: "Advisor .docx + L3.5", s: "Wrong-file guards + Chronicle" },
      ];
      for (const nd of nodes) {
        svg.createSvg("rect", { attr: { x: String(nd.x), y: "18", width: "192", height: "92", rx: "8", fill: isLight ? "#ffffff" : "#111827", stroke: nd.c } });
        const kEl = svg.createSvg("text", { attr: { x: String(nd.x + 12), y: "41", fill: nd.c, "font-size": "10", "font-weight": "700", "font-family": "ui-monospace, monospace" } });
        kEl.textContent = nd.k;
        const tEl = svg.createSvg("text", { attr: { x: String(nd.x + 12), y: "66", fill: isLight ? "#0f172a" : "#f8fafc", "font-size": "13", "font-weight": "700", "font-family": "Inter, system-ui, sans-serif" } });
        tEl.textContent = nd.t;
        const sEl = svg.createSvg("text", { attr: { x: String(nd.x + 12), y: "90", fill: isLight ? "#475569" : "#94a3b8", "font-size": "10.5", "font-family": "Inter, system-ui, sans-serif" } });
        sEl.textContent = nd.s;
      }
    };

    const renderBody = () => {
      stage.empty();
      if (this.activeTab === "anatomy") {
        drawSvg(stage);
        stage.createEl("p", {
          cls: "el-modal-lead",
          text: "Evidence Loom (Layer 3.5) weaves verbatim coded quotes, Dialectical Pairs, and Constellation bridges into submission-ready manuscripts, Colleague Share Kit assets, and R&R rebuttal packets — 100% pure JS with zero Pandoc.",
        });
      } else if (this.activeTab === "recipes") {
        const grid = stage.createDiv({ cls: "el-guide-grid" });
        const steps = [
          [
            "Step 1 · Harvest & ✨ Auto-Weave",
            "Outline Loom",
            [
              "Click ",
              { strong: "Harvest Vault" },
              " (or ",
              { strong: "Load Demo" },
              ") to pull ",
              { code: "[!tnt-1..9]" },
              " cards and Constellation bridges into the Evidence Cart, then click ",
              { strong: "✨ Auto-Weave" },
              " to route cards into sections (§2.1–§2.5) by 9-slot taxonomy, objective ID, and stance affinity.",
            ],
          ],
          [
            "Step 2 · Epistemic Readiness Gauge",
            "Evidence Meters",
            [
              "Inspect the ",
              { strong: "Epistemic Readiness Gauge" },
              " alongside Shannon/Simpson author diversity (N_eff), Supporting vs. Contrasting stance balance, publication recency IQR, retraction safety, and 9-slot coverage.",
            ],
          ],
          [
            "Step 3 · Gate & Share Kit Cart",
            "Layer 4 + Share Cart",
            [
              "Run the Layer 4 Provenance Gate & IRB Shield, then click ",
              { strong: "Add to Share Cart" },
              " (toolbar), ",
              { strong: "Export .<fmt> & Add to Share Cart" },
              " (Compiler), or R&R ",
              { strong: "Export & Add to Share Cart" },
              " to stage clean artifacts from ",
              { code: "_Manuscripts/" },
              " directly into Command Center.",
            ],
          ],
          [
            "Step 4 · R&R & 📜 Study Chronicle (L3.5)",
            "OOXML .docx + Chronicle",
            [
              "Import advisor ",
              { code: ".docx" },
              " margin comments (guarded against ",
              { code: ".zip" },
              " Share Kits and ",
              { code: ".qdpx" },
              " archives), compile Point-by-Point R&R packets, and record section/card progress in ",
              { strong: "📜 Study Chronicle (L3.5)" },
              ".",
            ],
          ],
        ];
        for (const [kicker, heading, descSegs] of steps) {
          const card = grid.createDiv({ cls: "el-guide-card" });
          card.createDiv({ cls: "el-guide-step", text: kicker });
          card.createEl("strong", { text: heading });
          const descEl = card.createDiv({ cls: "setting-item-description" });
          appendRichDescSegments(descEl, descSegs);
        }
      } else {
        const items = [
          [
            "Epistemic Readiness Gauge & Diversity (N_eff)",
            [
              "Visualizes composite readiness (0–100) across diversity, stance, recency, and retraction checks; N_eff >= 3.0 indicates multi-lab balance while < 1.8 warns of single-group reliance.",
            ],
          ],
          [
            "Word Margin Comments",
            [
              "Wrap editorial notes in ",
              { code: "%% Advisor note here %%" },
              " — automatically converted into native Word margin comments (",
              { code: "word/comments.xml" },
              ").",
            ],
          ],
          [
            "Live Zotero Citations",
            [
              "In-text ",
              { code: "[@citekey, p. 14]" },
              " markers compile to APA 7/Chicago/MLA/IEEE prose or live Zotero Word citation fields (",
              { code: "CSL_CITATION" },
              ") when enabled.",
            ],
          ],
          [
            "R&R Rebuttal & .docx Wrong-File Guards",
            [
              "Paste numbered Reviewer #1/#2/#3 comments or load an advisor ",
              { code: ".docx" },
              " from vault or disk. Built-in ",
              { code: ".docx" },
              " wrong-file guards reject ",
              { code: ".zip" },
              " Share Kits, ",
              { code: ".qdpx" },
              " qualitative projects, PDFs, and Markdown notes with clear destination routing hints.",
            ],
          ],
          [
            "📜 Study Chronicle (L3.5) & Share Cart",
            [
              "Stage metrics (sections, woven evidence cards, R&R cards) feed directly into ",
              { strong: "📜 Study Chronicle (L3.5)" },
              ", while ",
              { strong: "Add to Share Cart" },
              " stages manuscripts into the Colleague Share Kit Cart (excluding internal ",
              { code: "_Loom_Staging/" },
              " files).",
            ],
          ],
        ];
        for (const [k, segs] of items) {
          const card = stage.createDiv({ cls: "el-guide-card" });
          card.createEl("strong", { text: k });
          const descEl = card.createDiv({ cls: "setting-item-description" });
          appendRichDescSegments(descEl, segs);
        }
      }
    };

    const drawTabs = () => {
      bar.empty();
      for (const t of tabs) {
        const b = bar.createEl("button", { type: "button", cls: "el-btn" + (this.activeTab === t.id ? " mod-cta" : ""), text: t.label });
        b.addEventListener("click", () => {
          this.activeTab = t.id;
          drawTabs();
          renderBody();
        });
      }
    };
    drawTabs();
    renderBody();

    const s = new Setting(box);
    const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
    if (reg && typeof reg.createLivingMicroStudy === "function") {
      s.addButton((b) =>
        b.setButtonText("Create Living Micro-Study").onClick(async () => {
          this.close();
          await reg.createLivingMicroStudy();
        })
      );
    }
    s.addButton((b) =>
      b
        .setButtonText("Load Synthetic Demo")
        .onClick(async () => {
          this.close();
          if (this.plugin && typeof this.plugin.loadDemoWorkspace === "function") {
            await this.plugin.loadDemoWorkspace();
          }
        })
    ).addButton((b) =>
      b
        .setButtonText("Got it")
        .setCta()
        .onClick(() => this.close())
    );
  }

  onClose() {
    this.contentEl.empty();
  }
}

function validateDocxBytesForImport(fileName, bytes) {
  const safeName = String(fileName || "file");
  const low = safeName.toLowerCase();
  if (!bytes || bytes.length < 4) {
    return `"${safeName}" is empty. Choose a Microsoft Word or LibreOffice Writer (.docx) file.`;
  }
  if (low.endsWith(".md") || low.endsWith(".txt")) {
    return `"${safeName}" is a Markdown/text note, not a Word (.docx) document. For plain-text reviewer comments, use 'Paste Reviewer Letter' in R&R Studio instead.`;
  }
  if (low.endsWith(".qdpx") || low.endsWith(".qdc")) {
    return `"${safeName}" is a REFI-QDA qualitative project, not a Word (.docx) document. Open it in Qualitative Studio → REFI-QDA (.qdpx).`;
  }
  if (low.endsWith(".zip")) {
    return `"${safeName}" is a .zip archive (such as a Colleague Share Kit), not a Word (.docx) manuscript. Load Share Kit .zip files in Command Center → Share & Diff.`;
  }
  if (low.endsWith(".pdf") || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    return `"${safeName}" is a PDF, not a Word (.docx) document. Margin comment extraction requires a .docx file.`;
  }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return `"${safeName}" is not a valid Word (.docx) archive (missing OOXML ZIP header).`;
  }
  return "";
}

class AdvisorCommentImportModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Import Advisor Word (.docx) Margin Comments", "Word Comment Importer", { helpTab: "rebuttal" });

    box.createEl("p", {
      cls: "el-modal-lead",
      text: "Extract native Word margin comments (word/comments.xml) from a returned .docx draft and preview-inject them back into your Markdown manuscript as %% [Author]: ... %% comments.",
    });

    const mdFiles = this.app.vault.getMarkdownFiles().sort((a, b) => a.path.localeCompare(b.path));
    const activeFile = this.app.workspace.getActiveFile();
    let targetMdFile = activeFile && activeFile.extension === "md" ? activeFile : mdFiles[0] || null;
    let selectedDocxBytes = null;
    let selectedDocxLabel = "";
    let previewResult = null;

    const docxVaultFiles = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "docx");

    replaceSettingDropdownWithAvionicsSelect(
      new Setting(box)
        .setName("Target Markdown manuscript")
        .setDesc("Vault .md draft that will receive the imported reviewer comments."),
      (dd) => {
        for (const f of mdFiles.slice(0, 250)) dd.addOption(f.path, f.path);
        if (targetMdFile) dd.setValue(targetMdFile.path);
        dd.onChange((v) => {
          targetMdFile = this.app.vault.getAbstractFileByPath(v);
          previewResult = null;
          renderPreview();
        });
      },
      { app: this.app }
    );

    let fileLcdEl = null;

    if (docxVaultFiles.length > 0) {
      replaceSettingDropdownWithAvionicsSelect(
        new Setting(box)
          .setName("Choose a .docx file in Vault")
          .setDesc("Select an exported or advisor-returned .docx stored inside your vault."),
        (dd) => {
          dd.addOption("", "— Select vault .docx —");
          for (const df of docxVaultFiles) dd.addOption(df.path, df.path);
          dd.onChange(async (v) => {
            if (!v) return;
            const df = this.app.vault.getAbstractFileByPath(v);
            if (df instanceof TFile) {
              const buf = await this.app.vault.readBinary(df);
              selectedDocxBytes = new Uint8Array(buf);
              selectedDocxLabel = df.path;
              if (fileLcdEl) fileLcdEl.textContent = df.name || df.path;
              await runDryRun();
            }
          });
        },
        { app: this.app }
      );
    }

    const uploadRow = new Setting(box)
      .setName("Or browse local .docx from disk")
      .setDesc("Works with DEFLATE-compressed Microsoft Word and LibreOffice Writer .docx files.");
    const fileInput = uploadRow.controlEl.createEl("input", {
      cls: "el-hidden-file-input",
      attr: { type: "file", accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    });
    const chooseFileBtn = uploadRow.controlEl.createEl("button", {
      type: "button",
      cls: "el-btn el-btn-sm el-file-trigger-btn",
      text: "📂 Choose .docx…",
    });
    fileLcdEl = uploadRow.controlEl.createSpan({
      cls: "aa-lcd-readout el-file-lcd",
      text: "No file chosen",
    });
    chooseFileBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const buf = await f.arrayBuffer();
      selectedDocxBytes = new Uint8Array(buf);
      selectedDocxLabel = f.name;
      if (fileLcdEl) fileLcdEl.textContent = f.name;
      await runDryRun();
    });

    const previewBox = box.createDiv({ cls: "el-guide-card" });
    previewBox.createDiv({ cls: "setting-item-description", text: "Select a .docx file above to run a non-destructive dry-run preview." });

    let applyBtnRef = null;

    const renderPreview = () => {
      previewBox.empty();
      if (!previewResult) {
        previewBox.createDiv({ cls: "setting-item-description", text: "Select a .docx file above to preview matched Word margin comments." });
        if (applyBtnRef) applyBtnRef.setDisabled(true);
        return;
      }
      previewBox.createEl("strong", {
        text: `${selectedDocxLabel} → ${previewResult.totalComments} Word comment(s): ${previewResult.matched.length} anchored, ${previewResult.unmatched.length} unanchored`,
      });
      const list = previewBox.createEl("ul");
      for (const m of previewResult.matched.slice(0, 12)) {
        list.createEl("li", {
          text: `[${m.author}] "${m.text.slice(0, 90)}" (${m.status === "already-present" ? "already in note" : `anchor: "${(m.anchor || "").slice(0, 48)}"`})`,
        });
      }
      for (const u of previewResult.unmatched.slice(0, 6)) {
        list.createEl("li", { text: `[${u.author} — appended at bottom] "${u.text.slice(0, 90)}"` });
      }
      if (applyBtnRef) applyBtnRef.setDisabled(previewResult.totalComments === 0 || !targetMdFile);
    };

    const runDryRun = async () => {
      if (!selectedDocxBytes || !(targetMdFile instanceof TFile)) return;
      const preErr = validateDocxBytesForImport(selectedDocxLabel, selectedDocxBytes);
      if (preErr) {
        previewResult = null;
        previewBox.empty();
        previewBox.createEl("strong", { text: "⚠️ Invalid or Mismatched File" });
        previewBox.createDiv({ cls: "setting-item-description", text: preErr });
        if (applyBtnRef) applyBtnRef.setDisabled(true);
        return;
      }
      try {
        const mdText = await this.app.vault.read(targetMdFile);
        previewResult = core.importDocxCommentsToMarkdown(selectedDocxBytes, mdText);
        renderPreview();
      } catch (err) {
        previewResult = null;
        previewBox.empty();
        const rawMsg = err && err.message ? err.message : String(err);
        const friendly = /word\/document\.xml|not a valid/i.test(rawMsg)
          ? `"${selectedDocxLabel}" is a ZIP archive without Word document XML (it may be a .qdpx or Share Kit .zip rather than a .docx manuscript).`
          : `Could not read Word comments from "${selectedDocxLabel}": ${rawMsg}`;
        previewBox.createEl("strong", { text: "⚠️ Could Not Parse .docx" });
        previewBox.createDiv({ cls: "setting-item-description", text: friendly });
        if (applyBtnRef) applyBtnRef.setDisabled(true);
      }
    };

    new Setting(box)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) => {
        applyBtnRef = b;
        b.setButtonText("Inject Comments into Markdown")
          .setCta()
          .setDisabled(true)
          .onClick(async () => {
            if (!previewResult || !(targetMdFile instanceof TFile)) return;
            await this.app.vault.modify(targetMdFile, previewResult.markdown);
            new Notice(`Imported ${previewResult.totalComments} Word comment(s) into ${targetMdFile.path}.`);
            this.close();
          });
      });
  }

  onClose() {
    this.contentEl.empty();
  }
}

class RebuttalPasteModal extends Modal {
  constructor(app, plugin, onImport) {
    super(app);
    this.plugin = plugin;
    this.onImport = onImport;
    this.rawText = "";
    this.replaceExisting = false;
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Parse Peer-Review Decision Letter", "R&R Rebuttal Intake", { helpTab: "rebuttal" });
    box.createEl("p", {
      cls: "el-modal-lead",
      text: "Paste an editor or reviewer decision letter (Reviewer #1 / Reviewer #2 headings, numbered points, or bulleted critiques). Evidence Loom splits each critique into an editable R&R card.",
    });
    const ta = box.createEl("textarea", {
      cls: "el-rebuttal-paste-ta",
      attr: {
        rows: "10",
        placeholder: "Reviewer #1:\n1. Please clarify the sampling rationale in Section 2.1...\n2. Expand the comparison with contrasting models...\n\nReviewer #2:\n1. Verify verbatim page spans before final submission...",
      },
    });
    ta.addEventListener("input", () => {
      this.rawText = ta.value;
    });
    new Setting(box)
      .setName("Replace existing critique cards")
      .setDesc("Off = append parsed cards to your active R&R deck.")
      .addToggle((t) => t.setValue(this.replaceExisting).onChange((v) => (this.replaceExisting = v)));
    new Setting(box)
      .addButton((b) =>
        b
          .setButtonText("Parse into Critique Cards")
          .setCta()
          .onClick(() => {
            const parsed = core.parseReviewerDecisionText(this.rawText);
            if (!parsed.length) {
              new Notice("Paste at least one reviewer critique line first.");
              return;
            }
            this.onImport(parsed, { replace: this.replaceExisting });
            this.close();
          })
      )
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }

  onClose() {
    this.contentEl.empty();
  }
}

class RebuttalDocxImportModal extends Modal {
  constructor(app, plugin, onImport) {
    super(app);
    this.plugin = plugin;
    this.onImport = onImport;
    this.replaceExisting = false;
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Import .docx Reviewer Comments to R&R Deck", "R&R .docx Intake", { helpTab: "rebuttal" });

    const docxFiles = this.app.vault
      .getFiles()
      .filter((f) => String(f.extension || "").toLowerCase() === "docx")
      .sort((a, b) => (b.stat && b.stat.mtime ? b.stat.mtime : 0) - (a.stat && a.stat.mtime ? a.stat.mtime : 0));

    let selectedBytes = null;
    let selectedLabel = "";
    let selectedBasename = "";
    let previewCards = [];
    let importBtnRef = null;

    box.createEl("p", {
      cls: "el-modal-lead",
      text: "Extract Word margin comments (word/comments.xml) along with their anchored manuscript sentences directly into structured R&R Critique Cards.",
    });

    let fileLcdEl = null;

    if (docxFiles.length > 0) {
      replaceSettingDropdownWithAvionicsSelect(
        new Setting(box)
          .setName("Choose a .docx file in Vault")
          .setDesc("Select an exported or reviewer-returned .docx stored inside your vault."),
        (d) => {
          d.addOption("", "— Select vault .docx —");
          for (const f of docxFiles) d.addOption(f.path, f.path);
          d.onChange(async (v) => {
            if (!v) return;
            const df = this.app.vault.getAbstractFileByPath(v);
            if (df instanceof TFile) {
              const bin = await this.app.vault.readBinary(df);
              selectedBytes = new Uint8Array(bin);
              selectedLabel = df.path;
              selectedBasename = df.basename;
              if (fileLcdEl) fileLcdEl.textContent = df.name || df.path;
              runDryRun();
            }
          });
        },
        { app: this.app }
      );
    }

    const uploadRow = new Setting(box)
      .setName("Or browse local .docx from disk")
      .setDesc("Works with DEFLATE-compressed Microsoft Word and LibreOffice Writer .docx manuscripts.");
    const fileInput = uploadRow.controlEl.createEl("input", {
      cls: "el-hidden-file-input",
      attr: { type: "file", accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    });
    const chooseFileBtn = uploadRow.controlEl.createEl("button", {
      type: "button",
      cls: "el-btn el-btn-sm el-file-trigger-btn",
      text: "📂 Choose .docx…",
    });
    fileLcdEl = uploadRow.controlEl.createSpan({
      cls: "aa-lcd-readout el-file-lcd",
      text: "No file chosen",
    });
    chooseFileBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const buf = await f.arrayBuffer();
      selectedBytes = new Uint8Array(buf);
      selectedLabel = f.name;
      selectedBasename = String(f.name || "").replace(/\.docx$/i, "");
      if (fileLcdEl) fileLcdEl.textContent = f.name;
      runDryRun();
    });

    new Setting(box)
      .setName("Replace existing critique cards")
      .setDesc("Off = append extracted comments to your active R&R deck.")
      .addToggle((t) => t.setValue(this.replaceExisting).onChange((v) => (this.replaceExisting = v)));

    const warnBanner = box.createDiv({ cls: "el-docx-warn-banner is-hidden" });
    const showWarning = (heading, msg) => {
      warnBanner.empty();
      warnBanner.classList.remove("is-hidden");
      const copy = warnBanner.createDiv({ cls: "el-docx-warn-copy" });
      copy.createEl("strong", { text: `⚠️ ${heading}` });
      copy.createDiv({ cls: "setting-item-description", text: msg });
      const disBtn = warnBanner.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "Dismiss" });
      disBtn.addEventListener("click", () => {
        warnBanner.classList.add("is-hidden");
        warnBanner.empty();
      });
    };

    const previewBox = box.createDiv({ cls: "el-guide-card" });
    previewBox.createDiv({
      cls: "setting-item-description",
      text: "Select a .docx file from your vault or disk above to run a non-destructive dry-run preview.",
    });

    const runDryRun = () => {
      previewCards = [];
      warnBanner.classList.add("is-hidden");
      warnBanner.empty();
      previewBox.empty();
      if (!selectedBytes) {
        previewBox.createDiv({
          cls: "setting-item-description",
          text: "Select a .docx file above to preview extracted R&R Critique Cards.",
        });
        if (importBtnRef) importBtnRef.setDisabled(true);
        return;
      }
      const preErr = validateDocxBytesForImport(selectedLabel, selectedBytes);
      if (preErr) {
        showWarning("Invalid or Mismatched File", preErr);
        previewBox.createDiv({
          cls: "setting-item-description",
          text: "Choose a valid Word (.docx) manuscript containing reviewer margin comments.",
        });
        if (importBtnRef) importBtnRef.setDisabled(true);
        return;
      }
      try {
        previewCards = core.critiqueCardsFromDocxComments(selectedBytes) || [];
      } catch (err) {
        const rawMsg = err && err.message ? err.message : String(err);
        const friendly = /word\/document\.xml|not a valid/i.test(rawMsg)
          ? rawMsg
          : `Could not read Word comments from "${selectedLabel}": ${rawMsg}`;
        showWarning("Could Not Parse .docx", friendly);
        previewBox.createDiv({
          cls: "setting-item-description",
          text: "No R&R Critique Cards staged.",
        });
        if (importBtnRef) importBtnRef.setDisabled(true);
        return;
      }
      if (!previewCards.length) {
        showWarning(
          "0 Word Margin Comments Found",
          `No Word margin comments (word/comments.xml) were found in "${selectedLabel}". Verify the reviewer saved native margin comments, or use Paste Reviewer Letter for inline text comments.`
        );
        previewBox.createDiv({
          cls: "setting-item-description",
          text: `${selectedLabel} → 0 critique cards extracted.`,
        });
        if (importBtnRef) importBtnRef.setDisabled(true);
        return;
      }
      previewBox.createEl("strong", {
        text: `${selectedLabel} → ${previewCards.length} R&R Critique Card${previewCards.length === 1 ? "" : "s"} ready to import`,
      });
      const list = previewBox.createEl("ul");
      for (const c of previewCards.slice(0, 12)) {
        const anchorNote = c.beforeExcerpt ? ` (anchor: "${String(c.beforeExcerpt).slice(0, 48)}")` : "";
        list.createEl("li", {
          text: `[${c.reviewer || "Reviewer"} · ${c.code}] "${String(c.critique || "").slice(0, 96)}"${anchorNote}`,
        });
      }
      if (importBtnRef) importBtnRef.setDisabled(false);
    };

    new Setting(box)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) => {
        importBtnRef = b;
        b.setButtonText("Import into R&R Cards")
          .setCta()
          .setDisabled(true)
          .onClick(() => {
            if (!previewCards.length) return;
            this.onImport(previewCards, {
              replace: this.replaceExisting,
              sourceFile: selectedBasename || selectedLabel,
            });
            this.close();
          });
      });
  }

  onClose() {
    this.contentEl.empty();
  }
}

class ProvenanceOverrideModal extends Modal {
  constructor(app, gate, format, resolve, plugin) {
    super(app);
    this.gate = gate;
    this.format = format;
    this.resolve = resolve;
    this.plugin = plugin || null;
    this.answered = false;
    this.reason = "";
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Pre-Submission Provenance Gate Blocked Export", "Provenance Gate", { helpTab: "gate" });

    box.createEl("p", {
      cls: "el-modal-lead",
      text: `Export to .${this.format} was paused because the Pre-Submission Provenance Gate detected blocking integrity issues.`,
    });

    const list = box.createEl("ul", { cls: "el-modal-blockers" });
    for (const b of this.gate.blockers || []) {
      list.createEl("li", { text: b });
    }
    if (this.gate.warnings && this.gate.warnings.length) {
      box.createDiv({ cls: "el-modal-subhead", text: "Additional warnings:" });
      const wList = box.createEl("ul", { cls: "el-modal-warnings" });
      for (const w of this.gate.warnings) {
        wList.createEl("li", { text: w });
      }
    }

    let reasonInput = null;
    new Setting(box)
      .setName("Override justification")
      .setDesc("Recorded in the Evidence Loom override log and optionally embedded as audit metadata.")
      .addText((t) => {
        reasonInput = t;
        t.setPlaceholder("e.g., Historical citation retained with explicit retraction note").onChange((v) => {
          this.reason = v.trim();
        });
      });

    const actFooter = new Setting(box);
    if (actFooter.settingEl) actFooter.settingEl.addClass("el-modal-actions-row");
    actFooter
      .addButton((b) => {
        if (b.buttonEl) b.buttonEl.classList.add("el-neutral-modal-btn");
        b.setButtonText("Cancel export").onClick(() => this.finish({ proceed: false, reason: "" }));
      })
      .addButton((b) => {
        if (b.buttonEl) b.buttonEl.classList.add("el-amber-warn-btn");
        b.setButtonText("Override & Export").onClick(() => {
          const val = reasonInput ? reasonInput.getValue().trim() : this.reason;
          this.finish({ proceed: true, reason: val || "Explicit user override (no reason provided)" });
        });
      });
  }

  finish(result) {
    this.answered = true;
    this.resolve(result);
    this.close();
  }

  onClose() {
    if (!this.answered) this.resolve({ proceed: false, reason: "" });
    this.contentEl.empty();
  }
}

class AddSectionModal extends Modal {
  constructor(app, onSubmit, plugin) {
    super(app);
    this.onSubmit = onSubmit;
    this.plugin = plugin || null;
    this.code = "";
    this.heading = "";
    this.objectiveId = "";
    this.slotNum = "";
  }

  onOpen() {
    const box = this.contentEl;
    box.empty();
    box.addClass("el-modal");
    renderElModalHeader(this, this.plugin, "Add Outline Section", "Add Section", { helpTab: "outline" });
    new Setting(box).setName("Section code").setDesc("Example: §2.6").addText((t) => t.setPlaceholder("§2.6").onChange((v) => (this.code = v.trim())));
    new Setting(box).setName("Heading").setDesc("Short section label").addText((t) => t.setPlaceholder("Synthesis Implications").onChange((v) => (this.heading = v.trim())));
    new Setting(box).setName("Objective ID").setDesc("Optional objective link (e.g., OBJ-6)").addText((t) => t.setPlaceholder("OBJ-6").onChange((v) => (this.objectiveId = v.trim())));
    new Setting(box).setName("Target taxonomy slot (1-9)").setDesc("Optional slot focus").addText((t) => t.setPlaceholder("5").onChange((v) => (this.slotNum = v.trim())));
    new Setting(box)
      .addButton((b) =>
        b
          .setButtonText("Add section")
          .setCta()
          .onClick(() => {
            if (!this.heading) {
              new Notice("Enter a section heading.");
              return;
            }
            const sn = this.slotNum ? Number(this.slotNum) : null;
            this.onSubmit({
              code: this.code || undefined,
              heading: this.heading,
              objectiveId: this.objectiveId || undefined,
              slotNum: sn && sn >= 1 && sn <= 9 ? sn : null,
            });
            this.close();
          })
      )
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }

  onClose() {
    this.contentEl.empty();
  }
}

// ── Main Workspace View (Command Center Bento Chrome) ────────────────────────

function renderElSuiteIconDock(host, app, selfTarget) {
  const plugins = (app && app.plugins && app.plugins.plugins) || {};
  const cmds = (app && app.commands && app.commands.commands) || {};
  const execCmd = (id) => {
    if (cmds[id] && app && app.commands && typeof app.commands.executeCommandById === "function") {
      app.commands.executeCommandById(id);
      return true;
    }
    return false;
  };
  const focusIfCrossWindow = (viewTypes, sourceBtn, label) => {
    try {
      const ws = app && app.workspace;
      if (!ws || typeof ws.getLeavesOfType !== "function") return;
      const srcDoc = sourceBtn && sourceBtn.ownerDocument;
      for (const vt of viewTypes || []) {
        const leaves = ws.getLeavesOfType(vt) || [];
        if (leaves.length) {
          focusRevealedElLeaf(leaves[0], srcDoc, label);
          return;
        }
      }
    } catch (_) {}
  };
  const defs = [
    { target: "zotero-desk", pluginId: "taxonomy-zotero-sync", viewTypes: ["taxonomy-zotero-sync-cc"], icon: "library", tone: "zotero", label: "Zotero Desk", tip: "L0 · Zotero Desk — Open Library & Sync", run: () => { const p = plugins["taxonomy-zotero-sync"]; if (p && typeof p.openCommandCenter === "function") return p.openCommandCenter("sync"); execCmd("taxonomy-zotero-sync:open-command-center"); } },
    { target: "library-sentinel", pluginId: "taxonomy-zotero-sync", viewTypes: ["taxonomy-zotero-sync-sentinel"], icon: "shield-check", tone: "sentinel", label: "Library Sentinel", tip: "L0 · Library Sentinel — Open Right Sidebar (APA 7, Preprints, Filenames & Hygiene)", run: () => { const p = plugins["taxonomy-zotero-sync"]; if (p && typeof p.openSentinelSidebar === "function") return p.openSentinelSidebar(); execCmd("taxonomy-zotero-sync:open-sentinel-sidebar"); } },
    { target: "taxonomy-notetaker", pluginId: "taxonomy-notetaker", viewTypes: [], icon: "highlighter", tone: "notetaker", label: "Taxonomy Note-Taker", tip: "L1 · Taxonomy Note-Taker — Open 9-Slot Coding Quick-Start Guide", run: () => { const p = plugins["taxonomy-notetaker"]; if (p && typeof p.openQuickStartGuide === "function") return p.openQuickStartGuide(); execCmd("taxonomy-notetaker:taxonomy-quick-start-guide"); } },
    { target: "qualitative-studio", pluginId: "qualitative-studio", viewTypes: ["qualitative-studio-workspace", "qualitative-studio-view"], icon: "tags", tone: "qual", label: "Qualitative Studio", tip: "L1.5 · Qualitative Studio — Open CAQDAS Workspace", run: () => { const p = plugins["qualitative-studio"]; if (p && typeof p.activateView === "function") return p.activateView(); execCmd("qualitative-studio:open-qualitative-studio"); } },
    { target: "command-center", pluginId: "taxonomy-pdf-triage", viewTypes: ["taxonomy-command-center"], icon: "layout-dashboard", tone: "cc", label: "Command Center", tip: "Aporia Atelier Command Center", run: () => { const p = plugins["taxonomy-pdf-triage"]; if (p && typeof p.activateCommandCenterView === "function") return p.activateCommandCenterView("objectives"); execCmd("taxonomy-pdf-triage:open-command-center"); } },
    { target: "research-radar", pluginId: "taxonomy-pdf-triage", viewTypes: ["taxonomy-research-radar"], icon: "radar", tone: "radar", label: "Research Radar", tip: "L2 · Taxonomy Triage — Open Research Radar", run: () => { const p = plugins["taxonomy-pdf-triage"]; if (p && typeof p.activateResearchRadarView === "function") return p.activateResearchRadarView(); execCmd("taxonomy-pdf-triage:open-research-radar"); } },
    { target: "taxonomy-constellation", pluginId: "taxonomy-constellation", viewTypes: ["taxonomy-constellation-view"], icon: "sparkles", tone: "constellation", label: "Taxonomy Constellation", tip: "L3 · Taxonomy Constellation — Open Visual Literature Canvas", run: () => { const p = plugins["taxonomy-constellation"]; if (p && typeof p.activateView === "function") return p.activateView(); execCmd("taxonomy-constellation:open-constellation"); } },
    { target: "evidence-loom", pluginId: "evidence-loom", viewTypes: [VIEW_TYPE_EVIDENCE_LOOM], icon: "layers", tone: "loom", label: "Evidence Loom", tip: "L3.5 · Evidence Loom — Open Manuscript Outliner", run: (btn) => { const p = plugins["evidence-loom"]; if (p && typeof p.activateView === "function") return p.activateView(btn); execCmd("evidence-loom:open-evidence-loom"); } },
    { target: "citation-provenance", pluginId: "citation-provenance", viewTypes: ["citation-provenance-audit"], icon: "shield-check", tone: "shield", label: "Citation Provenance", tip: "L4 · Citation Provenance — Open Audit Sidebar", run: () => { const p = plugins["citation-provenance"]; if (p && typeof p.activateView === "function") return p.activateView(); execCmd("citation-provenance:open-sidebar"); } },
    { target: "atelier-organon", pluginId: "atelier-organon", viewTypes: ["atelier-organon-view"], icon: "compass", tone: "organon", label: "Atelier Organon", tip: "L5 · Atelier Organon — Open AI Workbench", run: () => { const p = plugins["atelier-organon"]; if (p && typeof p.activateView === "function") return p.activateView(); execCmd("atelier-organon:open-workbench"); } },
    { target: "vault-fleet-sync", pluginId: "vault-fleet-sync", viewTypes: ["vault-fleet-matrix-view"], icon: "folder-sync", tone: "fleet", label: "Vault Fleet Sync", tip: "L5 · Vault Fleet Sync — Open Fleet Matrix", run: () => { const p = plugins["vault-fleet-sync"]; if (p && typeof p.activateMatrixView === "function") return p.activateMatrixView(); execCmd("vault-fleet-sync:open-fleet-matrix"); } },
  ];
  const items = defs.filter((d) => d.target !== selfTarget && Boolean(plugins[d.pluginId]));
  if (!items.length) return;
  host.createSpan({ cls: "el-suite-dock-sep" });
  const dock = host.createDiv({ cls: "el-suite-dock" });
  for (const item of items) {
    const btn = dock.createEl("button", { type: "button", cls: `el-suite-icon-btn is-suite-${item.tone}` });
    btn.setAttribute("data-suite-target", item.target);
    btn.setAttribute("aria-label", item.tip);
    if (typeof setIcon === "function") setIcon(btn, item.icon);
    else btn.textContent = item.label[0];
    setObsTip(btn, item.tip);
    btn.addEventListener("click", () => {
      Promise.resolve(item.run(btn)).then(() => focusIfCrossWindow(item.viewTypes, btn, item.label)).catch(() => {});
    });
  }
}

class EvidenceLoomView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.ui = {
      search: "",
      kindFilter: "all",
      stanceFilter: "all",
      slotFilter: "all",
      selectedSectionId: null,
      selectedItemId: null,
      exportFormat: "docx",
      compilerDrawerOpen: true,
      gateFilter: "all",
      meterLampFilter: "all",
      rebuttalStatusFilter: "all",
      rebuttalReviewerFilter: "all",
      openEvidencePickerCardId: null,
      evidencePickerQuery: "",
      dragItemId: null,
      dragFromSectionId: null,
      dragSectionId: null,
      dragRebuttalId: null,
    };
    this._closeInlineDialog = null;
    this._activeSplitCleanups = new Set();
  }

  get activeTab() {
    return (this.plugin && this.plugin.settings && this.plugin.settings.activeTab) || "outline";
  }

  getViewType() {
    return VIEW_TYPE_EVIDENCE_LOOM;
  }

  getDisplayText() {
    return "Evidence Loom";
  }

  getIcon() {
    return "layers";
  }

  async onOpen() {
    this.registerEvent(this.app.workspace.on("css-change", () => this.render()));
    this.render();
  }

  async onClose() {
    if (this._searchTimer) {
      const hostWin = (this.contentEl && this.contentEl.ownerDocument && this.contentEl.ownerDocument.defaultView) || window;
      try { (hostWin.clearTimeout || clearTimeout)(this._searchTimer); } catch (_) {}
      this._searchTimer = null;
    }
    if (typeof this._closeInlineDialog === "function") {
      try { this._closeInlineDialog(); } catch (_) {}
      this._closeInlineDialog = null;
    }
    this.teardownSplitResizers();
  }

  getFilteredCartItems(allItems) {
    const q = this.ui.search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (this.ui.kindFilter !== "all" && item.kind !== this.ui.kindFilter) return false;
      if (this.ui.stanceFilter !== "all" && item.stance !== this.ui.stanceFilter) return false;
      if (this.ui.slotFilter !== "all" && String(item.slot || "") !== String(this.ui.slotFilter)) return false;
      if (q) {
        const hay = `${item.text} ${item.counterText} ${item.citekey} ${item.workTitle} ${item.lab} ${item.comment} ${item.pivot}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  ensureActiveSelection() {
    const st = this.plugin.state;
    if (!this.ui.selectedSectionId && st.outline.sections.length) {
      this.ui.selectedSectionId = st.outline.sections[0].id;
    } else if (this.ui.selectedSectionId && !st.outline.sections.some((s) => s.id === this.ui.selectedSectionId)) {
      this.ui.selectedSectionId = st.outline.sections.length ? st.outline.sections[0].id : null;
    }
    if (this.ui.selectedItemId && !st.evidenceById.has(this.ui.selectedItemId)) {
      this.ui.selectedItemId = null;
    }
  }

  render() {
    if (typeof this._closeInlineDialog === "function") {
      try { this._closeInlineDialog(); } catch (_) {}
      this._closeInlineDialog = null;
    }
    this.teardownSplitResizers();
    this.ensureActiveSelection();
    const root = this.contentEl;
    const doc = getDoc(root);
    if (doc && typeof doc.querySelectorAll === "function") {
      doc.querySelectorAll(".tooltip").forEach((t) => t.remove());
    }
    root.empty();
    const uiTheme = getEffectiveUiTheme(this.plugin, root);
    const activeTab = this.plugin.settings.activeTab || "outline";

    root.addClass("el-cc-root");
    const themePref = this.plugin.settings.themeMode || "follow";
    root.removeClass("is-oled-mode");
    root.removeClass("is-light-mode");
    if (themePref === "light") {
      root.addClass("is-light-mode");
    } else if (themePref === "oled") {
      root.addClass("is-oled-mode");
    }

    // ── Header Bar ───────────────────────────────────────────────────────────
    if (typeof recordWorkspaceNavState === "function") {
      const snapTab = activeTab;
      recordWorkspaceNavState(this, `tab:${snapTab}`, () => {
        this.plugin.settings.activeTab = snapTab;
        this.plugin.saveState();
        this.render();
      });
    }
    const elOutFolder = normalizePath((this.plugin.settings && this.plugin.settings.outputFolder) || "_Manuscripts");
    const header = root.createDiv({ cls: "el-header" });
    const uhead = renderUnifiedHeader(header, this.app, {
      variant: "workspace",
      logoClass: "el-logo-host",
      titleClass: "el-brand-name",
      rightClass: "el-header-right",
      dockClass: "el-suite-dock",
      tone: "loom",
      stageId: "l35",
      selfTarget: "evidence-loom",
      bentoSvg: core.renderLoomLogoBentoSVG(uiTheme),
      title: "Evidence Loom",
      pathChip: { path: elOutFolder, label: elOutFolder + "/", icon: "folder" },
      navView: this,
    });
    const titleRight = uhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(titleRight, this.app, {
        sourcePluginId: "evidence-loom",
        sourcePluginName: "Evidence Loom",
      });
    }
    appendSuiteDoctorButton(titleRight, this.app, {
      sourcePluginId: "evidence-loom",
      sourcePluginName: "Evidence Loom",
      getContext: () => ({ activeTab: this.plugin.settings.activeTab || "outline" }),
    });
    const guideBtn = titleRight.createEl("button", {
      type: "button",
      cls: "aa-guide-icon-btn",
    });
    guideBtn.setAttribute("aria-label", "Open 60-Second Evidence Loom Manuscript & Provenance Gate Guide");
    mountGuideQuestionIcon(guideBtn, 14);
    setObsTip(guideBtn, "Open 60-Second Evidence Loom Manuscript & Provenance Gate Guide");
    guideBtn.addEventListener("click", () => {
      this.plugin.openModalInWindow(
        new EvidenceLoomQuickGuideModal(this.app, this.plugin, this.plugin.settings.activeTab || "outline"),
        guideBtn
      );
    });
    appendElAporiaAtelierMark(titleRight, "Evidence Loom", uiTheme, false);
    const moreBtn = titleRight.createEl("button", { type: "button", cls: "el-header-more-btn aa-ws-nav-btn" });
    moreBtn.setAttribute("aria-label", "More options");
    if (typeof setIcon === "function") setIcon(moreBtn, "more-vertical"); else moreBtn.textContent = "⋮";
    setObsTip(moreBtn, "More options (studio actions & pane controls)");
    moreBtn.addEventListener("click", (ev) => {
      if (typeof openWorkspaceMoreMenu === "function") {
        openWorkspaceMoreMenu(this.app, this, ev, {
          anchorEl: moreBtn,
          sourcePluginId: "evidence-loom",
          sourcePluginName: "Evidence Loom",
          activeTab: this.plugin.settings.activeTab || "outline",
          onOpenGuide: () =>
            this.plugin.openModalInWindow(
              new EvidenceLoomQuickGuideModal(this.app, this.plugin, this.plugin.settings.activeTab || "outline"),
              moreBtn
            ),
          items: [
            { title: "Harvest Vault Evidence", icon: "folder-sync", onClick: () => this.plugin.harvestVaultEvidence() },
            { title: "Run Pre-Submission Provenance Gate", icon: "shield-check", onClick: () => this.plugin.runProvenanceGate({ switchToGateTab: true }) },
            { title: "Export Outline as .docx", icon: "file-output", onClick: () => this.plugin.runGatedExport("docx") },
            { title: "Compile Active Note to .docx", icon: "file-text", onClick: () => this.plugin.compileActiveMarkdownNote("docx") },
          ],
        });
      }
    });

    const actionsTrack = header.createDiv({ cls: "aa-edge-track is-copper el-cc-btn-row el-studio-control-strip" });
    const actions = actionsTrack.createDiv({ cls: "aa-edge-track-items el-studio-control-items" });
    const grpIntake = actions.createDiv({ cls: "el-strip-group" });
    this.mkActionBtn(grpIntake, "folder-sync", "Harvest Vault", "Scan Literature Notes and Constellation bridges", () =>
      this.plugin.harvestVaultEvidence()
    );
    const demoActive = typeof this.plugin.isDemoActive === "function"
      ? this.plugin.isDemoActive()
      : Boolean(this.plugin.state && this.plugin.state.isDemoMode);
    const topDemoBtn = this.mkActionBtn(
      grpIntake,
      demoActive ? "x-circle" : "sparkles",
      demoActive ? "Clear Demo" : "Demo",
      demoActive
        ? "Clear synthetic demo workspace and sample R&R cards"
        : "Load synthetic zero-PII demo workspace (click again to clear)",
      () => (demoActive ? this.plugin.clearDemoWorkspace() : this.plugin.loadDemoWorkspace())
    );
    topDemoBtn.addClass("is-accent-outline");
    if (demoActive) topDemoBtn.addClass("is-sample-active");
    topDemoBtn.setAttribute("aria-pressed", demoActive ? "true" : "false");
    actions.createSpan({ cls: "el-strip-sep" });
    const grpCompile = actions.createDiv({ cls: "el-strip-group" });
    this.mkActionBtn(grpCompile, "shield-check", "Run Gate", "Invoke Layer 4 Pre-Submission Provenance Gate", () =>
      this.plugin.runProvenanceGate({ switchToGateTab: true })
    );
    this.mkActionBtn(
      grpCompile,
      "file-output",
      "Export .docx",
      "Run gate and compile Outline Loom as submission-ready .docx with Word margin comments",
      () => this.plugin.runGatedExport("docx"),
      activeTab !== "compiler"
    );
    this.mkActionBtn(
      grpCompile,
      "file-text",
      "Active Note → .docx",
      "Compile currently active Markdown draft directly to .docx (stripping YAML frontmatter, preserving %% comments %% & citations)",
      () => this.plugin.compileActiveMarkdownNote("docx")
    );
    actions.createSpan({ cls: "el-strip-sep" });
    const grpExchange = actions.createDiv({ cls: "el-strip-group" });
    this.mkActionBtn(
      grpExchange,
      "message-square-plus",
      "Import .docx",
      "Import advisor / peer-reviewer Word (.docx) margin comments back into Markdown %% [Author]: ... %%",
      (ev) => this.plugin.openModalInWindow(new AdvisorCommentImportModal(this.app, this.plugin), ev.currentTarget)
    );
    const skTopBtn = grpExchange.createEl("button", {
      type: "button",
      cls: "el-btn el-btn-sm",
    });
    const outPrefixNorm = `${elOutFolder}/`.toLowerCase();
    const stagingPrefixNorm = `${normalizePath((this.plugin.settings && this.plugin.settings.stagingFolder) || "_Manuscripts/_Loom_Staging")}/`.toLowerCase();
    bindObsidianShareKitToggle(skTopBtn, this.app, {
      labelIdle: "🎁 + Share Kit",
      labelLoaded: "✓ Share Kit",
      matchItem: (it) => {
        if (!it) return false;
        const rel = String(it.relPath || it.id || "").toLowerCase();
        return Boolean(
          String(it.sourcePluginId || "") === "evidence-loom" ||
            (rel.startsWith(outPrefixNorm) && !rel.startsWith(stagingPrefixNorm))
        );
      },
      sourcePluginId: "evidence-loom",
      sourcePluginName: "Evidence Loom",
      stageId: "l35",
      tipIdle: "Stage compiled manuscripts & R&R outputs from _Manuscripts/ into Colleague Share Kit (or export .docx & stage if none exist yet)",
      tipLoaded: "Manuscript outputs staged in Share Kit — click again to remove",
      buildAssets: async () => {
        const existing = (this.app.vault.getFiles() || []).filter((f) => {
          const p = String((f && f.path) || "");
          const low = p.toLowerCase();
          if (!low.startsWith(outPrefixNorm)) return false;
          if (/\/_archive\//i.test(p)) return false;
          if (/(?:^|\/)_loom_staging(?:\/|$)/i.test(p)) return false;
          if (stagingPrefixNorm && low.startsWith(stagingPrefixNorm)) return false;
          return true;
        });
        if (existing.length > 0) return existing.map((f) => f.path);
        const f = await this.plugin.runGatedExport("docx");
        return f && f.path ? [f.path] : [];
      },
    });
    actionsTrack.createSpan({ cls: "aa-edge-track-kicker", text: "MANUSCRIPT STUDIO" });

    // ── Recessed Tab Tray ────────────────────────────────────────────────────
    if (demoActive) {
      const demoBar = root.createDiv({ cls: "el-demo-banner" });
      demoBar.createSpan({
        cls: "el-demo-banner-text",
        text: "🧪 Demo Workspace Active · 12 synthetic cards across §2.1–§2.5 (zero real vault files modified)",
      });
      const demoActs = demoBar.createDiv({ cls: "el-demo-banner-actions" });
      const harvestBtn = demoActs.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Harvest Real Vault" });
      harvestBtn.addEventListener("click", () => this.plugin.harvestVaultEvidence());
      const clearBtn = demoActs.createEl("button", { type: "button", cls: "el-btn el-btn-sm el-demo-clear-btn", text: "Clear Demo" });
      clearBtn.addEventListener("click", () => this.plugin.clearDemoWorkspace());
    }

    const tabs = root.createDiv({ cls: "el-cc-tabs" });
    const assignedItems = this.plugin.getAssignedItems();
    const gate = this.plugin.state.lastGate;
    const rebuttalCount = (this.plugin.state.rebuttal && Array.isArray(this.plugin.state.rebuttal.cards))
      ? this.plugin.state.rebuttal.cards.length
      : 0;
    const tabDefs = [
      { id: "outline", label: `Outline Loom (${this.plugin.state.items.length})` },
      { id: "meters", label: `Evidence Meters (${assignedItems.length})` },
      { id: "compiler", label: "Compiler & Export" },
      { id: "gate", label: gate ? `Pre-Submission Gate (${gate.status.toUpperCase()})` : "Pre-Submission Gate" },
      { id: "rebuttal", label: `R&R Rebuttal (${rebuttalCount})` },
    ];
    for (const t of tabDefs) {
      const btn = tabs.createEl("button", {
        cls: `el-cc-tab-btn${activeTab === t.id ? " is-active" : ""}`,
        text: t.label,
      });
      setObsTip(btn, TAB_META[t.id].desc);
      btn.addEventListener("click", async () => {
        this.plugin.settings.activeTab = t.id;
        await this.plugin.saveState();
        this.render();
      });
    }

    // ── Accented Tab Feature Banner (144x56 pure vector) ─────────────────────
    const meta = TAB_META[activeTab] || TAB_META.outline;
    const banner = root.createDiv({ cls: "el-tab-banner" });
    const bannerSvg = banner.createDiv({ cls: "el-tab-banner-svg" });
    appendSafeSvg(bannerSvg, core.renderLoomTabBannerSVG(activeTab, uiTheme));
    const bannerCopy = banner.createDiv({ cls: "el-tab-banner-copy" });
    bannerCopy.createSpan({ cls: "el-tab-banner-kicker", text: meta.kicker });
    bannerCopy.createEl("h3", { cls: "el-tab-banner-heading", text: meta.heading });
    bannerCopy.createDiv({ cls: "el-tab-banner-desc", text: meta.desc });

    // ── Active Tab Body ──────────────────────────────────────────────────────
    const body = root.createDiv({ cls: `el-cc-body${activeTab === "outline" ? " el-cc-body-matrix" : " el-cc-body-scroll"}` });
    if (activeTab === "meters") this.renderMetersTab(body);
    else if (activeTab === "compiler") this.renderCompilerTab(body);
    else if (activeTab === "gate") this.renderGateTab(body);
    else if (activeTab === "rebuttal") this.renderRebuttalTab(body);
    else this.renderOutlineTab(body);
  }

  renderSuiteDot(parent, shortLabel, active, name) {
    const chip = parent.createSpan({ cls: `el-suite-chip${active ? " is-on" : ""}` });
    const dot = chip.createSpan({ cls: "el-suite-dot", text: "\u25CF" });
    setCssVar(dot, "--el-dot-color", active ? "#34d399" : "#64748b");
    chip.createSpan({ text: shortLabel });
    setObsTip(chip, `${name}: ${active ? "connected" : "offline / standalone"}`);
  }

  mkActionBtn(parent, iconName, label, tip, handler, isPrimary) {
    const btn = parent.createEl("button", { cls: `el-btn el-btn-sm${isPrimary ? " is-primary" : ""}` });
    const iconSpan = btn.createSpan({ cls: "el-btn-icon" });
    setIcon(iconSpan, iconName);
    btn.createSpan({ text: label });
    setObsTip(btn, tip);
    btn.addEventListener("click", (ev) => {
      try {
        const res = handler(ev);
        if (res && typeof res.catch === "function") {
          res.catch((err) => console.debug("[evidence-loom] action aborted:", err));
        }
      } catch (err) {
        console.debug("[evidence-loom] action aborted:", err);
      }
    });
    return btn;
  }

  teardownSplitResizers() {
    if (!this._activeSplitCleanups) return;
    for (const fn of [...this._activeSplitCleanups]) {
      try { fn(); } catch (_) {}
    }
    this._activeSplitCleanups.clear();
  }

  attachSplitResizer(resizerEl, splitEl, mode, onChange) {
    if (!resizerEl) return;
    resizerEl.addEventListener("pointerdown", (ev) => {
      const doc = getDoc(resizerEl);
      if (!doc) return;
      const win = doc.defaultView || getWin(resizerEl);
      ev.preventDefault();
      resizerEl.addClass("is-dragging");
      const rect = splitEl.getBoundingClientRect();
      const onMove = (moveEv) => {
        if (mode === "vertical") {
          const raw = ((moveEv.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          const pct = Math.max(18, Math.min(58, Math.round(raw)));
          setCssVar(splitEl, "--el-cart-pct", `${pct}%`);
          onChange(pct, false);
        } else {
          const raw = ((moveEv.clientY - rect.top) / Math.max(1, rect.height)) * 100;
          const pct = Math.max(35, Math.min(82, Math.round(raw)));
          setCssVar(splitEl, "--el-top-pct", `${pct}%`);
          onChange(pct, false);
        }
      };
      let ended = false;
      const cleanup = (commit = false) => {
        if (ended) return;
        ended = true;
        resizerEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onUp);
        if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("blur", onUp);
        }
        if (this._activeSplitCleanups) this._activeSplitCleanups.delete(teardown);
        if (commit) onChange(null, true);
      };
      const onUp = () => cleanup(true);
      const teardown = () => cleanup(false);
      if (!this._activeSplitCleanups) this._activeSplitCleanups = new Set();
      this._activeSplitCleanups.add(teardown);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onUp);
      if (win && typeof win.addEventListener === "function") {
        win.addEventListener("blur", onUp);
      }
    });
  }

  // ── Tab 1: Outline Loom ────────────────────────────────────────────────────

  renderOutlineTab(body) {
    const st = this.plugin.state;
    const allItems = st.items;
    const slots = this.plugin.getActiveSlots();

    // Constellation-Style Edge-Accented Filter Tracks (replaces loose pill pile)
    const tracksStack = body.createDiv({ cls: "el-filter-tracks-stack" });
    let cartTitleEl = null;
    let cartRailLabelEl = null;
    let cartListEl = null;
    const assignedSet = new Set();
    for (const sec of st.outline.sections) {
      for (const id of sec.itemIds || []) assignedSet.add(id);
    }
    const refreshCart = () => {
      const nextFiltered = this.getFilteredCartItems(allItems);
      if (cartTitleEl) cartTitleEl.textContent = `Evidence Cart (${nextFiltered.length})`;
      if (cartRailLabelEl) cartRailLabelEl.textContent = `Evidence Cart (${nextFiltered.length})`;
      if (cartListEl) {
        this.populateCartList(cartListEl, nextFiltered, allItems.length, assignedSet, slots);
      }
    };

    const kindCounts = Object.create(null);
    const stanceCounts = Object.create(null);
    const slotCounts = Object.create(null);
    for (let i = 0; i < allItems.length; i++) {
      const it = allItems[i];
      if (it.kind) kindCounts[it.kind] = (kindCounts[it.kind] || 0) + 1;
      if (it.stance) stanceCounts[it.stance] = (stanceCounts[it.stance] || 0) + 1;
      const sn = Number(it.slot);
      if (sn) slotCounts[sn] = (slotCounts[sn] || 0) + 1;
    }

    const track1 = tracksStack.createDiv({ cls: "aa-edge-track is-copper el-outline-track" });
    const searchInp = track1.createEl("input", {
      cls: "el-cc-search-input el-track-search",
      attr: { type: "search", placeholder: "Filter quotes, @citekeys, labs...", value: this.ui.search },
    });
    const hostWin = (searchInp.ownerDocument && searchInp.ownerDocument.defaultView) || window;
    searchInp.addEventListener("input", () => {
      this.ui.search = searchInp.value;
      if (this._searchTimer) {
        try { (hostWin.clearTimeout || clearTimeout)(this._searchTimer); } catch (_) {}
      }
      this._searchTimer = (hostWin.setTimeout || setTimeout)(() => {
        this._searchTimer = null;
        if (!this.contentEl || !this.contentEl.isConnected) return;
        refreshCart();
      }, 110);
    });

    const kindGroup = track1.createDiv({ cls: "el-track-seg-group" });
    for (const [val, label] of [
      ["all", "All"],
      ["quote", "Quotes"],
      ["dialectical-pair", "Pairs"],
      ["constellation-bridge", "Bridges"],
      ["note-claim", "Claims"],
    ]) {
      const cnt = val === "all" ? allItems.length : (kindCounts[val] || 0);
      const isKindAct = this.ui.kindFilter === val;
      const p = kindGroup.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isKindAct ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
        text: `${label} (${cnt})`,
        attr: { "aria-pressed": isKindAct ? "true" : "false" },
      });
      p.addEventListener("click", () => {
        this.ui.kindFilter = val;
        this.render();
      });
    }

    track1.createSpan({ cls: "el-strip-sep" });

    const stanceGroup = track1.createDiv({ cls: "el-track-seg-group" });
    for (const [val, label] of [
      ["all", "Any Stance"],
      ["supporting", "Support"],
      ["contrasting", "Contrast"],
      ["methodological", "Method"],
      ["neutral", "Neutral"],
    ]) {
      const cnt = val === "all" ? allItems.length : (stanceCounts[val] || 0);
      const isStanceAct = this.ui.stanceFilter === val;
      const p = stanceGroup.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isStanceAct ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
        text: `${label} (${cnt})`,
        attr: { "aria-pressed": isStanceAct ? "true" : "false" },
      });
      p.addEventListener("click", () => {
        this.ui.stanceFilter = val;
        this.render();
      });
    }
    track1.createSpan({ cls: "aa-edge-track-kicker", text: "EVIDENCE & STANCE" });

    const track2 = tracksStack.createDiv({ cls: "aa-edge-track is-cyan el-outline-track" });
    const slotGroup = track2.createDiv({ cls: "el-track-seg-group" });
    const isAllSlots = this.ui.slotFilter === "all";
    const allSlotBtn = slotGroup.createEl("button", {
      type: "button",
      cls: `el-cc-pill${isAllSlots ? " is-active" : ""}`,
      text: "All Slots",
      attr: { "aria-pressed": isAllSlots ? "true" : "false" },
    });
    allSlotBtn.addEventListener("click", () => {
      this.ui.slotFilter = "all";
      this.render();
    });
    for (const s of slots) {
      const cnt = slotCounts[Number(s.num)] || 0;
      const isSlotAct = String(this.ui.slotFilter) === String(s.num);
      const p = slotGroup.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isSlotAct ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
        attr: { "aria-pressed": isSlotAct ? "true" : "false" },
      });
      createDotSpan(p, s.hex, "is-xs");
      p.createSpan({ text: `${s.num} · ${s.name} (${cnt})` });
      setObsTip(p, `Slot ${s.num} (${s.name}): ${s.label}`);
      p.addEventListener("click", () => {
        this.ui.slotFilter = String(s.num);
        this.render();
      });
    }
    if (this.ui.kindFilter !== "all" || this.ui.stanceFilter !== "all" || this.ui.slotFilter !== "all" || this.ui.search) {
      const clrBtn = track2.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "Reset" });
      clrBtn.addEventListener("click", () => {
        this.ui.search = "";
        this.ui.kindFilter = "all";
        this.ui.stanceFilter = "all";
        this.ui.slotFilter = "all";
        this.render();
      });
    }
    track2.createSpan({ cls: "aa-edge-track-kicker", text: "9-SLOT PALETTE" });

    // Main Vertical Split: Left Evidence Cart | Resizer | Right Outline + Inspector Stack
    const filtered = this.getFilteredCartItems(allItems);

    const outerSplit = body.createDiv({ cls: "el-cc-split" });
    setCssVar(outerSplit, "--el-cart-pct", `${this.plugin.settings.cartSplitPct || 30}%`);

    if (!this.plugin.settings.cartOpen) {
      const rail = outerSplit.createDiv({ cls: "el-cc-collapsed-drawer" });
      const expBtn = rail.createEl("button", { cls: "el-cc-drawer-expand-btn", text: "\u25B6" });
      setObsTip(expBtn, "Expand Evidence Cart drawer");
      const vlabel = rail.createDiv({ cls: "el-cc-drawer-vlabel", text: `Evidence Cart (${filtered.length})` });
      cartRailLabelEl = vlabel;
      const reopen = async () => {
        this.plugin.settings.cartOpen = true;
        await this.plugin.saveState();
        this.render();
      };
      expBtn.addEventListener("click", reopen);
      vlabel.addEventListener("click", reopen);
    } else {
      const cartPane = outerSplit.createDiv({ cls: "el-cart-pane" });
      const cartHead = cartPane.createDiv({ cls: "el-pane-head" });
      cartTitleEl = cartHead.createSpan({ cls: "el-pane-title", text: `Evidence Cart (${filtered.length})` });
      const collapseBtn = cartHead.createEl("button", { cls: "el-btn el-btn-xs", text: "\u25C0" });
      setObsTip(collapseBtn, "Collapse Evidence Cart into slim rail");
      collapseBtn.addEventListener("click", async () => {
        this.plugin.settings.cartOpen = false;
        await this.plugin.saveState();
        this.render();
      });

      cartListEl = cartPane.createDiv({ cls: "el-cart-list" });
      this.populateCartList(cartListEl, filtered, allItems.length, assignedSet, slots);

      const vResizer = outerSplit.createDiv({ cls: "el-cc-resizer" });
      setObsTip(vResizer, "Drag left or right to resize Evidence Cart (double-click to reset 30%)");
      vResizer.addEventListener("dblclick", async () => {
        this.plugin.settings.cartSplitPct = 30;
        setCssVar(outerSplit, "--el-cart-pct", "30%");
        await this.plugin.saveState();
      });
      this.attachSplitResizer(vResizer, outerSplit, "vertical", async (pct, commit) => {
        if (pct != null) this.plugin.settings.cartSplitPct = pct;
        if (commit) await this.plugin.saveState();
      });
    }

    // Right Stacked Split: Outline Canvas & Matrix | Horizontal Resizer | Quote Inspector
    const rightStack = outerSplit.createDiv({ cls: "el-right-stack" });
    setCssVar(rightStack, "--el-top-pct", `${this.plugin.settings.inspectorStackPct || 68}%`);

    const outlinePane = rightStack.createDiv({ cls: "el-outline-pane el-cc-body-scroll" });
    this.renderOutlineTopToolbar(outlinePane);
    this.renderOutlineSections(outlinePane, slots);
    this.renderOutlineMatrixTable(outlinePane, slots);

    if (!this.plugin.settings.inspectorOpen) {
      const hRail = rightStack.createDiv({ cls: "el-cc-collapsed-drawer is-horizontal-rail" });
      const expBtn = hRail.createEl("button", { cls: "el-cc-drawer-expand-btn", text: "\u25B2" });
      setObsTip(expBtn, "Expand Quote Inspector drawer");
      const label = hRail.createSpan({ cls: "el-rail-hlabel", text: `Quote Inspector${this.ui.selectedItemId ? " · 1 selected" : ""}` });
      const reopen = async () => {
        this.plugin.settings.inspectorOpen = true;
        await this.plugin.saveState();
        this.render();
      };
      expBtn.addEventListener("click", reopen);
      label.addEventListener("click", reopen);
    } else {
      const hResizer = rightStack.createDiv({ cls: "el-cc-resizer is-horizontal" });
      setObsTip(hResizer, "Drag up or down to resize Outline vs. Quote Inspector (double-click to reset 68%)");
      hResizer.addEventListener("dblclick", async () => {
        this.plugin.settings.inspectorStackPct = 68;
        setCssVar(rightStack, "--el-top-pct", "68%");
        await this.plugin.saveState();
      });
      this.attachSplitResizer(hResizer, rightStack, "horizontal", async (pct, commit) => {
        if (pct != null) this.plugin.settings.inspectorStackPct = pct;
        if (commit) await this.plugin.saveState();
      });

      const inspPane = rightStack.createDiv({ cls: "el-inspector-pane" });
      this.renderQuoteInspector(inspPane, slots);
    }
  }

  renderEvidenceCartCard(parent, item, isAssigned, slots) {
    const slotMeta = slots.find((s) => Number(s.num) === Number(item.slot));
    const card = parent.createDiv({
      cls: `el-card${this.ui.selectedItemId === item.id ? " is-selected" : ""}${isAssigned ? " is-assigned" : ""}`,
      attr: { draggable: "true" },
    });
    card.addEventListener("dragstart", () => {
      this.ui.dragItemId = item.id;
      this.ui.dragFromSectionId = null;
    });
    card.addEventListener("click", () => {
      this.ui.selectedItemId = item.id;
      this.render();
    });

    const top = card.createDiv({ cls: "el-card-top" });
    if (slotMeta) createDotSpan(top, slotMeta.hex, "is-sm");
    top.createSpan({ cls: "el-card-cite", text: `@${item.citekey}${item.page ? `, p. ${item.page}` : ""}` });
    const audit = formatAuditPillInfo(item.auditStatus);
    top.createSpan({ cls: `el-cc-cell-pill ${audit.cls}`, text: audit.label });

    const snippet = item.text.length > 125 ? item.text.slice(0, 122) + "..." : item.text;
    card.createDiv({ cls: "el-card-text", text: snippet });
    if (item.kind === "dialectical-pair" && item.counterText) {
      card.createDiv({ cls: "el-card-counter", text: `Counter: ${item.counterText.slice(0, 90)}${item.counterText.length > 90 ? "..." : ""}` });
    }
    if (item.kind === "constellation-bridge" && item.pivot) {
      card.createDiv({ cls: "el-card-pivot", text: `Bridge: ${item.pivot}` });
    }

    const foot = card.createDiv({ cls: "el-card-foot" });
    foot.createSpan({ cls: "el-tag-chip", text: item.kind });
    foot.createSpan({ cls: "el-tag-chip", text: item.stance });
    const sections =
      this.plugin.state.outline && Array.isArray(this.plugin.state.outline.sections)
        ? this.plugin.state.outline.sections
        : [];
    const assignedSecs = sections.filter((s) => Array.isArray(s.itemIds) && s.itemIds.includes(item.id));
    const activeSec = sections.find((s) => s.id === this.ui.selectedSectionId) || sections[0] || null;
    const assignBtn = foot.createEl("button", {
      type: "button",
      cls: `el-cc-cell-pill el-assign-toggle-btn ${isAssigned ? "is-ok is-assigned" : "is-missing"}`,
      text: isAssigned ? "Assigned" : "+ Assign",
    });
    assignBtn.setAttribute("aria-pressed", isAssigned ? "true" : "false");
    const assignTip = isAssigned
      ? assignedSecs.length
        ? `Assigned to "${assignedSecs.map((s) => s.heading || s.code || s.id).join(", ")}" — click to unassign`
        : "Assigned — click to unassign"
      : activeSec
      ? `Assign card to "${activeSec.heading || activeSec.code || "active section"}"`
      : "Assign card to active section";
    setObsTip(assignBtn, assignTip);
    assignBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      if (isAssigned || assignedSecs.length > 0) {
        let nextOutline = this.plugin.state.outline;
        for (const sec of assignedSecs) {
          nextOutline = core.unassignEvidenceFromSection(nextOutline, item.id, sec.id);
        }
        this.plugin.state.outline = nextOutline;
      } else {
        const targetId = this.ui.selectedSectionId || (sections[0] && sections[0].id);
        if (!targetId) return;
        this.plugin.state.outline = core.assignEvidenceToSection(this.plugin.state.outline, item.id, targetId);
      }
      await this.plugin.saveState();
      this.render();
    });
  }

  populateCartList(cartList, filtered, totalCount, assignedSet, slots) {
    cartList.empty();
    if (!filtered.length) {
      const emptyBox = cartList.createDiv({ cls: "el-empty-box el-empty-cta-box" });
      if (totalCount) {
        emptyBox.createDiv({ text: "No cards match active filters." });
        const ctaRow = emptyBox.createDiv({ cls: "el-empty-cta-row" });
        const resetBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Reset Filters" });
        resetBtn.addEventListener("click", () => {
          this.ui.search = "";
          this.ui.kindFilter = "all";
          this.ui.stanceFilter = "all";
          this.ui.slotFilter = "all";
          this.render();
        });
      } else {
        emptyBox.createDiv({ text: "No evidence cards staged yet. Harvest coded vault notes or explore the synthetic demo:" });
        const ctaRow = emptyBox.createDiv({ cls: "el-empty-cta-row" });
        const harvBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm is-primary", text: "Harvest Vault" });
        harvBtn.addEventListener("click", () => this.plugin.harvestVaultEvidence());
        const demoBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Load Demo" });
        demoBtn.addEventListener("click", () => this.plugin.loadDemoWorkspace());
      }
      return;
    }
    for (const item of filtered) {
      this.renderEvidenceCartCard(cartList, item, assignedSet.has(item.id), slots);
    }
  }

  openAddSectionDialog(onSubmit) {
    if (typeof this._closeInlineDialog === "function") {
      try { this._closeInlineDialog(); } catch (_) {}
      this._closeInlineDialog = null;
    }
    const root = this.contentEl;
    const existing = root.querySelector(".el-inline-dialog-backdrop");
    if (existing) existing.remove();
    const doc = getDoc(root);
    const backdrop = root.createDiv({ cls: "el-inline-dialog-backdrop" });
    const dialog = backdrop.createDiv({ cls: "el-inline-dialog" });
    const uiTheme = getEffectiveUiTheme(this.plugin, root);
    const dlgUhead = renderUnifiedHeader(dialog, this.app, {
      variant: "modal",
      inModal: true,
      extraClass: "el-inline-dialog-head",
      rightClass: "el-modal-head-right",
      stageId: "l35",
      tone: "loom",
      bentoSvg: core.renderLoomLogoBentoSVG(uiTheme),
      title: "Add Outline Section",
      titleTag: "h4",
    });
    const dlgRight = dlgUhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(dlgRight, this.app, { sourcePluginId: "evidence-loom", sourcePluginName: "Add Outline Section" });
    }
    if (typeof appendSuiteDoctorButton === "function") {
      appendSuiteDoctorButton(dlgRight, this.app, { compact: true, sourcePluginId: "evidence-loom", sourcePluginName: "Add Outline Section" });
    }
    if (typeof openStudioGuideModal === "function") {
      const dlgHelpBtn = dlgRight.createEl("button", {
        type: "button",
        cls: "aa-guide-icon-btn is-compact",
        attr: { "aria-label": "Open Evidence Loom Outline Section Guide" },
      });
      mountGuideQuestionIcon(dlgHelpBtn, 13);
      setObsTip(dlgHelpBtn, "Open Evidence Loom Visual Guide (Outline Loom)");
      dlgHelpBtn.addEventListener("click", () => {
        this.plugin.openModalInWindow(new EvidenceLoomQuickGuideModal(this.app, this.plugin, "outline"), dlgHelpBtn);
      });
    }
    appendElAporiaAtelierMark(dlgRight, "Add Section", uiTheme, false);

    const makeField = (label, desc, placeholder) => {
      const grp = dialog.createDiv({ cls: "el-field-group" });
      grp.createSpan({ cls: "el-field-label", text: label });
      const inp = grp.createEl("input", {
        cls: "el-input",
        attr: { type: "text", placeholder },
      });
      if (desc) grp.createSpan({ cls: "el-hint", text: desc });
      return inp;
    };

    const codeInp = makeField("Section code", "Example: §2.6", "§2.6");
    const headingInp = makeField("Heading", "Short section label", "Synthesis Implications");
    const objInp = makeField("Objective ID", "Optional objective link (e.g., OBJ-6)", "OBJ-6");
    const slotInp = makeField("Target taxonomy slot (1-9)", "Optional slot focus", "5");

    const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      if (win && typeof win.removeEventListener === "function") {
        try { win.removeEventListener("keydown", onKey, true); } catch (_) {}
      }
      if (doc) doc.removeEventListener("keydown", onKey, true);
      if (backdrop && typeof backdrop.remove === "function") backdrop.remove();
      if (this._closeInlineDialog === close) this._closeInlineDialog = null;
    };
    const submit = () => {
      const heading = headingInp.value.trim();
      if (!heading) {
        if (typeof showWindowAwareNotice === "function") showWindowAwareNotice(doc, "Enter a section heading.");
        else new Notice("Enter a section heading.");
        headingInp.focus();
        return;
      }
      const sn = slotInp.value.trim() ? Number(slotInp.value.trim()) : null;
      close();
      onSubmit({
        code: codeInp.value.trim() || undefined,
        heading,
        objectiveId: objInp.value.trim() || undefined,
        slotNum: sn && sn >= 1 && sn <= 9 ? sn : null,
      });
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        close();
      } else if (ev.key === "Enter" && dialog.contains(ev.target)) {
        ev.preventDefault();
        submit();
      }
    };
    this._closeInlineDialog = close;
    if (win && typeof win.addEventListener === "function") win.addEventListener("keydown", onKey, true);
    else if (doc) doc.addEventListener("keydown", onKey, true);
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) close();
    });

    const btnRow = dialog.createDiv({ cls: "el-cc-btn-row el-inline-dialog-actions" });
    const addBtn = btnRow.createEl("button", { cls: "el-btn el-btn-sm is-primary", text: "Add section" });
    addBtn.addEventListener("click", submit);
    const cancelBtn = btnRow.createEl("button", { cls: "el-btn el-btn-sm", text: "Cancel" });
    cancelBtn.addEventListener("click", close);

    const focusFirst = () => {
      if (codeInp && codeInp.isConnected) codeInp.focus();
    };
    if (win && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => win.requestAnimationFrame(focusFirst));
    } else {
      setTimeout(focusFirst, 20);
    }
  }

  renderOutlineTopToolbar(parent) {
    const st = this.plugin.state;
    const bar = parent.createDiv({ cls: "el-outline-toolbar" });
    const titleInp = bar.createEl("input", {
      cls: "el-heading-input",
      attr: { type: "text", value: st.outline.heading, placeholder: "Manuscript heading..." },
    });
    titleInp.addEventListener("change", async () => {
      st.outline.heading = titleInp.value.trim() || "Manuscript";
      await this.plugin.saveState();
    });
    const addSecBtn = bar.createEl("button", { cls: "el-btn el-btn-sm", text: "+ Section" });
    setObsTip(addSecBtn, "Add a new outline section");
    addSecBtn.addEventListener("click", () => {
      this.openAddSectionDialog(async (sec) => {
        st.outline = core.addSection(st.outline, sec);
        await this.plugin.saveState();
        this.render();
      });
    });
    const poolItems = typeof this.plugin.getAllItems === "function"
      ? this.plugin.getAllItems()
      : st.evidenceById && typeof st.evidenceById.values === "function"
      ? Array.from(st.evidenceById.values())
      : [];
    if (typeof core.autoWeaveEvidenceIntoOutline === "function") {
      const weaveBtn = bar.createEl("button", { cls: "el-btn el-btn-sm", text: "✨ Auto-Weave" });
      setObsTip(weaveBtn, "Automatically route evidence cards into outline sections by 9-slot taxonomy, objective ID, and stance affinity");
      weaveBtn.addEventListener("click", async () => {
        if (!poolItems.length) {
          new Notice("Harvest evidence cards (or click Load Demo) before running Auto-Weave.");
          return;
        }
        const assignedNow = typeof this.plugin.getAssignedItems === "function" ? this.plugin.getAssignedItems() : [];
        const res = core.autoWeaveEvidenceIntoOutline(st.outline, poolItems, { reassignAll: assignedNow.length === 0 });
        st.outline = res.outline;
        await this.plugin.saveState();
        new Notice(`Auto-wove ${res.assignedCount} evidence card(s) across ${st.outline.sections.length} outline sections.`);
        this.render();
      });
    }
  }

  renderOutlineSections(parent, slots) {
    const st = this.plugin.state;
    const wrap = parent.createDiv({ cls: "el-sections-wrap" });

    if (!st.outline.sections.length) {
      const emptySec = wrap.createDiv({ cls: "el-empty-box el-empty-cta-box" });
      emptySec.createDiv({ text: "No manuscript sections in this outline yet." });
      const ctaRow = emptySec.createDiv({ cls: "el-empty-cta-row" });
      const addBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm is-primary", text: "+ Add Section" });
      addBtn.addEventListener("click", () => {
        this.openAddSectionDialog(async (sec) => {
          st.outline = core.addSection(st.outline, sec);
          await this.plugin.saveState();
          this.render();
        });
      });
      return;
    }

    st.outline.sections.forEach((sec, secIdx) => {
      const isSelected = this.ui.selectedSectionId === sec.id;
      const slotMeta = slots.find((s) => Number(s.num) === Number(sec.slotNum));
      const box = wrap.createDiv({ cls: `el-section-card${isSelected ? " is-selected" : ""}` });
      setCssVar(box, "--el-sec-accent", (slotMeta && slotMeta.hex) || "#fb923c");
      box.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        box.addClass("is-drop-target");
      });
      box.addEventListener("dragleave", () => box.removeClass("is-drop-target"));
      box.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        box.removeClass("is-drop-target");
        if (this.ui.dragSectionId && this.ui.dragSectionId !== sec.id) {
          st.outline = core.reorderSection(st.outline, this.ui.dragSectionId, secIdx);
          this.ui.dragSectionId = null;
          await this.plugin.saveState();
          this.render();
          return;
        }
        const itemId = this.ui.dragItemId;
        if (!itemId) return;
        if (this.ui.dragFromSectionId && this.ui.dragFromSectionId !== sec.id) {
          st.outline = core.moveEvidenceBetweenSections(st.outline, itemId, this.ui.dragFromSectionId, sec.id);
        } else {
          st.outline = core.assignEvidenceToSection(st.outline, itemId, sec.id);
        }
        this.ui.dragItemId = null;
        this.ui.dragFromSectionId = null;
        this.ui.selectedSectionId = sec.id;
        await this.plugin.saveState();
        this.render();
      });

      const head = box.createDiv({ cls: "el-section-head" });
      head.addEventListener("click", () => {
        this.ui.selectedSectionId = sec.id;
        this.render();
      });
      const leftHead = head.createDiv({ cls: "el-section-head-left" });
      const dragGrip = leftHead.createSpan({
        cls: "el-sec-drag-handle",
        text: "⋮⋮",
        attr: { draggable: "true", "aria-label": "Drag to reorder section" },
      });
      setObsTip(dragGrip, "Drag to reorder section");
      dragGrip.addEventListener("dragstart", (ev) => {
        ev.stopPropagation();
        this.ui.dragSectionId = sec.id;
        this.ui.dragItemId = null;
      });
      dragGrip.addEventListener("dragend", () => {
        this.ui.dragSectionId = null;
      });
      if (slotMeta) createDotSpan(leftHead, slotMeta.hex, "is-sm");
      leftHead.createSpan({ cls: "el-section-code", text: sec.code || `§${secIdx + 1}` });
      leftHead.createSpan({ cls: "el-section-heading", text: sec.heading });
      if (sec.objectiveId) leftHead.createSpan({ cls: "el-tag-chip", text: sec.objectiveId });

      const rightHead = head.createDiv({ cls: "el-cc-btn-row" });
      if (sec.itemIds.length > 0) {
        const sCounts = { supporting: 0, contrasting: 0, methodological: 0, neutral: 0 };
        for (const iid of sec.itemIds) {
          const it = st.evidenceById.get(iid);
          if (it && sCounts[it.stance] != null) sCounts[it.stance] += 1;
        }
        const micro = rightHead.createDiv({ cls: "el-sec-stance-micro" });
        setObsTip(micro, `Stance balance: ${sCounts.supporting} Support · ${sCounts.contrasting} Contrast · ${sCounts.methodological} Method · ${sCounts.neutral} Neutral`);
        for (const [sk, sc] of [
          ["supporting", "#34d399"],
          ["contrasting", "#fb923c"],
          ["methodological", "#a78bfa"],
          ["neutral", "#94a3b8"],
        ]) {
          if (!sCounts[sk]) continue;
          const seg = micro.createSpan({ cls: "el-sec-stance-seg" });
          setCssVar(seg, "--el-seg-w", `${Math.max(12, Math.round((sCounts[sk] / sec.itemIds.length) * 100))}%`);
          setCssVar(seg, "--el-seg-c", sc);
        }
      }
      rightHead.createSpan({ cls: "el-count-badge", text: `${sec.itemIds.length} card${sec.itemIds.length === 1 ? "" : "s"}` });
      if (secIdx > 0) {
        const upBtn = rightHead.createEl("button", { cls: "el-btn el-btn-xs", text: "\u2191" });
        setObsTip(upBtn, "Move section up");
        upBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          st.outline = core.reorderSection(st.outline, sec.id, secIdx - 1);
          await this.plugin.saveState();
          this.render();
        });
      }
      if (secIdx < st.outline.sections.length - 1) {
        const dnBtn = rightHead.createEl("button", { cls: "el-btn el-btn-xs", text: "\u2193" });
        setObsTip(dnBtn, "Move section down");
        dnBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          st.outline = core.reorderSection(st.outline, sec.id, secIdx + 1);
          await this.plugin.saveState();
          this.render();
        });
      }

      const proseArea = box.createEl("textarea", {
        cls: "el-prose-textarea",
        attr: { rows: "3", placeholder: "Section framing prose (supports [[wikilinks]] stripped on export and %% margin comments %%)..." },
      });
      proseArea.value = sec.prose || "";
      const syncProseHeight = () => {
        proseArea.style.height = "auto";
        proseArea.style.height = Math.max(82, proseArea.scrollHeight + 6) + "px";
      };
      proseArea.addEventListener("input", syncProseHeight);
      const proseWin = getWin(proseArea);
      if (proseWin && typeof proseWin.requestAnimationFrame === "function") {
        proseWin.requestAnimationFrame(syncProseHeight);
      } else if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(syncProseHeight);
      }
      proseArea.addEventListener("change", async () => {
        sec.prose = proseArea.value;
        await this.plugin.saveState();
      });

      const cardsHost = box.createDiv({ cls: "el-section-cards" });
      if (!sec.itemIds.length) {
        cardsHost.createDiv({ cls: "el-drop-hint", text: "Drag an evidence card here or click + Assign in the Cart." });
      }
      sec.itemIds.forEach((id, itemIdx) => {
        const item = st.evidenceById.get(id);
        if (!item) return;
        const row = cardsHost.createDiv({
          cls: `el-assigned-row${this.ui.selectedItemId === id ? " is-selected" : ""}`,
          attr: { draggable: "true" },
        });
        row.addEventListener("dragstart", () => {
          this.ui.dragItemId = id;
          this.ui.dragFromSectionId = sec.id;
        });
        row.addEventListener("click", () => {
          this.ui.selectedItemId = id;
          this.ui.selectedSectionId = sec.id;
          this.render();
        });
        const itSlot = slots.find((s) => Number(s.num) === Number(item.slot));
        if (itSlot) createDotSpan(row, itSlot.hex, "is-xs");
        row.createSpan({ cls: "el-row-cite", text: `@${item.citekey}${item.page ? ` p.${item.page}` : ""}` });
        row.createSpan({ cls: "el-row-snippet", text: item.text.slice(0, 88) + (item.text.length > 88 ? "..." : "") });
        const audit = formatAuditPillInfo(item.auditStatus);
        row.createSpan({ cls: `el-cc-cell-pill ${audit.cls}`, text: audit.label });

        const rowActs = row.createDiv({ cls: "el-row-acts" });
        if (itemIdx > 0) {
          const b = rowActs.createEl("button", { cls: "el-btn el-btn-xs", text: "\u2191" });
          setObsTip(b, "Move card up");
          b.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            st.outline = core.reorderEvidenceInSection(st.outline, sec.id, id, itemIdx - 1);
            await this.plugin.saveState();
            this.render();
          });
        }
        const rmBtn = rowActs.createEl("button", { cls: "el-btn el-btn-xs el-btn-danger", text: "\u00D7" });
        setObsTip(rmBtn, "Remove card from section");
        rmBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          st.outline = core.unassignEvidenceFromSection(st.outline, id, sec.id);
          await this.plugin.saveState();
          this.render();
        });
      });
    });
  }

  renderOutlineMatrixTable(parent, slots) {
    const st = this.plugin.state;
    const assignedItems = this.plugin.getAssignedItems();
    const meters = core.computeEpistemicMeters(assignedItems, {
      outline: st.outline,
      evidenceById: st.evidenceById,
      slots,
      referenceYear: this.plugin.settings.referenceYear || undefined,
    });
    const headRow = parent.createDiv({ cls: "el-subhead-row" });
    headRow.createEl("h4", { cls: "el-subhead", text: "Outline Coverage Matrix" });
    const allPoolItems = Array.isArray(st.items) && st.items.length
      ? st.items
      : st.evidenceById && typeof st.evidenceById.values === "function"
      ? Array.from(st.evidenceById.values())
      : [];
    if (typeof core.autoWeaveEvidenceIntoOutline === "function" && allPoolItems.length > 0) {
      const weaveBtn = headRow.createEl("button", { cls: "el-btn el-btn-xs", text: "✨ Auto-Weave by Slot & Objective" });
      setObsTip(weaveBtn, "Automatically route unassigned evidence cards into matching outline sections by 9-slot taxonomy, objective ID, and stance affinity");
      weaveBtn.addEventListener("click", async () => {
        const res = core.autoWeaveEvidenceIntoOutline(st.outline, allPoolItems, { reassignAll: assignedItems.length === 0 });
        st.outline = res.outline;
        await this.plugin.saveState();
        new Notice(`Auto-wove ${res.assignedCount} evidence card(s) across ${st.outline.sections.length} outline sections.`);
        this.render();
      });
    }
    headRow.createSpan({ cls: "el-hint", text: "Click any section row to select it; use Evidence Meters for Slot 1-9 jump pills." });

    const wrap = parent.createDiv({ cls: "el-cc-table-wrap" });
    const table = wrap.createEl("table", { cls: "el-cc-table" });
    const thead = table.createEl("thead");
    const hr = thead.createEl("tr");
    hr.createEl("th", { text: "Section" });
    hr.createEl("th", { text: "Obj" });
    hr.createEl("th", { text: "Cards" });
    hr.createEl("th", { text: "Diversity" });
    hr.createEl("th", { text: "Safety" });
    hr.createEl("th", { text: "Status" });

    const tbody = table.createEl("tbody");
    for (const row of meters.coverage.matrix) {
      const secMeters = meters.bySection[row.sectionId];
      const tr = tbody.createEl("tr", {
        cls: this.ui.selectedSectionId === row.sectionId ? "is-selected-row" : "",
      });
      tr.addEventListener("click", () => {
        this.ui.selectedSectionId = row.sectionId;
        this.render();
      });
      tr.createEl("td", { text: `${row.code} ${row.heading}` });
      tr.createEl("td", { text: row.objectiveId || "—" });
      tr.createEl("td", { text: String(row.itemCount) });
      tr.createEl("td", { text: secMeters ? `${secMeters.diversity.shannonNeff} / ${secMeters.diversity.simpsonNeff}` : "0" });
      const safeCell = tr.createEl("td");
      if (!secMeters || row.itemCount === 0) {
        safeCell.createSpan({ cls: "el-cc-cell-pill is-missing", text: "+ Assign" });
      } else if (secMeters.retraction.counts.retracted > 0) {
        safeCell.createSpan({ cls: "el-cc-cell-pill is-danger", text: `${secMeters.retraction.counts.retracted} retracted` });
      } else if (secMeters.retraction.counts.concern > 0 || secMeters.retraction.counts.preprintUpgraded > 0) {
        safeCell.createSpan({ cls: "el-cc-cell-pill is-outdated", text: "Check" });
      } else {
        safeCell.createSpan({ cls: "el-cc-cell-pill is-ok", text: "Safe" });
      }
      const statusCell = tr.createEl("td");
      if (row.itemCount === 0) {
        statusCell.createSpan({ cls: "el-cc-cell-pill is-missing", text: "+ Cite" });
      } else if (secMeters && secMeters.diversity.overReliance) {
        statusCell.createSpan({ cls: "el-cc-cell-pill is-outdated", text: "Narrow" });
      } else {
        statusCell.createSpan({ cls: "el-cc-cell-pill is-ok", text: "Ready" });
      }
    }
  }

  renderQuoteInspector(parent, slots) {
    const st = this.plugin.state;
    const item = this.ui.selectedItemId ? st.evidenceById.get(this.ui.selectedItemId) : null;
    const head = parent.createDiv({ cls: "el-pane-head" });
    head.createSpan({ cls: "el-pane-title", text: item ? `Quote Inspector · @${item.citekey}` : "Quote Inspector" });
    const headActs = head.createDiv({ cls: "el-cc-btn-row" });
    if (item) {
      if (item.sourcePath) {
        const openNoteBtn = headActs.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "Open Note" });
        setObsTip(openNoteBtn, "Open source Literature Note in a tab");
        openNoteBtn.addEventListener("click", async () => {
          if (typeof openObsidianFileTarget === "function") {
            await openObsidianFileTarget(this.plugin.app, item.sourcePath, { newWindow: false });
            return;
          }
          const srcFile = this.plugin.app.vault.getAbstractFileByPath(item.sourcePath);
          if (srcFile && typeof this.plugin.app.workspace.getLeaf === "function") {
            await this.plugin.app.workspace.getLeaf("tab").openFile(srcFile);
          }
        });
        if (typeof pairButtonWithDualOpenPopout === "function") {
          pairButtonWithDualOpenPopout(openNoteBtn, async () => {
            if (typeof openObsidianFileTarget === "function") {
              await openObsidianFileTarget(this.plugin.app, item.sourcePath, { newWindow: true });
              return;
            }
            const srcFile = this.plugin.app.vault.getAbstractFileByPath(item.sourcePath);
            if (srcFile && typeof this.plugin.app.workspace.getLeaf === "function") {
              await this.plugin.app.workspace.getLeaf("window").openFile(srcFile);
            }
          }, { title: "Open source Literature Note in a floating pop-out window (keeps Evidence Loom in view)" });
        }
      }
      const deskApi = this.plugin.getZoteroDeskApi();
      const deskMatch = deskApi
        ? ((item.zoteroItemKey && typeof deskApi.getItemByKey === "function" ? deskApi.getItemByKey(item.zoteroItemKey) : null)
          || (item.citekey && typeof deskApi.getItemByCitekey === "function" ? deskApi.getItemByCitekey(item.citekey) : null))
        : null;
      if (deskMatch && deskMatch.hasPdf) {
        const openPdfBtn = headActs.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "Open PDF" });
        setObsTip(openPdfBtn, `Open PDF in Zotero Desk Reader${item.page ? ` (p. ${item.page})` : ""}`);
        openPdfBtn.addEventListener("click", () => this.plugin.openEvidenceItemPdf(item, { newWindow: false }));
        if (typeof pairButtonWithDualOpenPopout === "function") {
          pairButtonWithDualOpenPopout(openPdfBtn, () => this.plugin.openEvidenceItemPdf(item, { newWindow: true }), {
            title: `Open PDF in a floating pop-out Zotero Desk Reader window${item.page ? ` (p. ${item.page})` : ""}`,
          });
        }
      }
    }
    const collapseBtn = headActs.createEl("button", { cls: "el-btn el-btn-xs", text: "\u25BC" });
    setObsTip(collapseBtn, "Collapse Quote Inspector drawer");
    collapseBtn.addEventListener("click", async () => {
      this.plugin.settings.inspectorOpen = false;
      await this.plugin.saveState();
      this.render();
    });

    const body = parent.createDiv({ cls: "el-inspector-body" });
    if (!item) {
      body.createDiv({ cls: "el-empty-box", text: "Select any quote card, Dialectical Pair, or Constellation bridge to edit stance, page locator, target section, or Word margin comment." });
      return;
    }

    const grid = body.createDiv({ cls: "el-inspector-grid" });
    const field = (label) => {
      const grp = grid.createDiv({ cls: "el-field-group" });
      grp.createSpan({ cls: "el-field-label", text: label });
      return grp;
    };

    createAvionicsSelect(field("Stance"), {
      app: this.app,
      cls: "el-avio-full",
      heading: "Evidence Stance",
      ariaLabel: "Stance",
      options: core.VALID_STANCES.map((sVal) => ({ value: sVal, label: sVal })),
      value: item.stance || "supporting",
      onChange: async (v) => {
        item.stance = v;
        await this.plugin.saveState();
        this.render();
      },
    });

    createAvionicsSelect(field("Taxonomy Slot (1-9)"), {
      app: this.app,
      cls: "el-avio-full",
      heading: "Taxonomy Slot (1–9)",
      ariaLabel: "Taxonomy Slot (1-9)",
      options: [
        { value: "", label: "None" },
        ...slots.map((s) => ({
          value: String(s.num),
          label: `${s.num} · ${s.name}`,
          desc: s.label || "",
          swatchHex: s.hex || "",
        })),
      ],
      value: item.slot ? String(item.slot) : "",
      onChange: async (v) => {
        item.slot = v ? Number(v) : null;
        await this.plugin.saveState();
        this.render();
      },
    });

    const pageInp = field("Page Locator").createEl("input", { cls: "el-input", attr: { type: "text", value: item.page || "", placeholder: "14" } });
    pageInp.addEventListener("change", async () => {
      item.page = pageInp.value.trim();
      await this.plugin.saveState();
    });

    const labInp = field("Lab / Institution").createEl("input", { cls: "el-input", attr: { type: "text", value: item.lab || "", placeholder: "Author lab" } });
    labInp.addEventListener("change", async () => {
      item.lab = labInp.value.trim();
      await this.plugin.saveState();
    });

    const cmtGrp = body.createDiv({ cls: "el-field-group" });
    cmtGrp.createSpan({ cls: "el-field-label", text: "Margin Comment (exported as native Word comment via %% ... %%)" });
    const cmtArea = cmtGrp.createEl("textarea", { cls: "el-textarea", attr: { rows: "2", placeholder: "Reviewer note or verification reminder..." } });
    cmtArea.value = item.comment || "";
    cmtArea.addEventListener("change", async () => {
      item.comment = cmtArea.value;
      await this.plugin.saveState();
    });

    const quoteView = body.createDiv({ cls: "el-quote-preview" });
    quoteView.createDiv({ cls: "el-quote-meta", text: `${item.workTitle || item.citekey} (${item.year || "n.d."}) · tct_audit: ${item.auditStatus}` });
    quoteView.createDiv({ cls: "el-quote-full", text: `"${item.text}"` });
    if (item.counterText) {
      quoteView.createDiv({ cls: "el-quote-full is-counter", text: `Counter (@${item.counterCitekey || item.citekey}${item.counterPage ? `, p. ${item.counterPage}` : ""}): "${item.counterText}"` });
    }
  }

  // ── Tab 2: Epistemic Evidence Meters ───────────────────────────────────────

  renderHeroAnnunciatorLamps(parent, m, gateObj, mode) {
    const sections = (this.plugin.state.outline && Array.isArray(this.plugin.state.outline.sections)) ? this.plugin.state.outline.sections : [];
    const totalSecs = sections.length;
    const citedSecs = sections.filter((s) => Array.isArray(s.itemIds) && s.itemIds.length > 0).length;
    const gateScore = gateObj && gateObj.score != null ? gateObj.score : 100;
    const gateStatus = gateObj && gateObj.status ? String(gateObj.status).toUpperCase() : "READY";
    const activeLamp = this.ui.meterLampFilter || "all";

    const lampsWrap = parent.createDiv({ cls: "el-annunciator-strip" });
    const lampDefs = [
      {
        id: "cited-sections",
        kicker: "CITED SECTIONS",
        val: `${citedSecs}/${totalSecs}`,
        tone: totalSecs > 0 && citedSecs === totalSecs ? "ok" : citedSecs > 0 ? "warn" : "bad",
        tip: "Filter / highlight section citation coverage",
      },
      {
        id: "labs-neff",
        kicker: "INDEPENDENT LABS N_EFF",
        val: `N_eff ${m.diversity.shannonNeff}`,
        tone: m.diversity.status === "healthy" ? "ok" : m.diversity.status === "empty" ? "idle" : "warn",
        tip: "Filter / highlight independent author & lab diversity (Shannon N_eff)",
      },
      {
        id: "contrast",
        kicker: "CONTRAST COVERAGE",
        val: `${Math.round((m.stance.contrastRatio || 0) * 100)}% (${m.stance.counts.contrasting})`,
        tone: m.stance.status === "balanced" ? "ok" : m.stance.status === "empty" ? "idle" : "warn",
        tip: "Filter / highlight contrasting & dialectical counter-evidence coverage",
      },
      {
        id: "audit-gate",
        kicker: "AUDIT GATE",
        val: `${gateScore}/100 · ${gateStatus}`,
        tone: m.retraction.counts.retracted > 0 || (gateObj && gateObj.status === "block") ? "bad" : gateObj && gateObj.status === "pass" ? "ok" : "warn",
        tip: "Filter / highlight Layer 4 Citation Provenance & retraction gate status",
      },
    ];

    for (const ld of lampDefs) {
      const isPressed = activeLamp === ld.id;
      const btn = lampsWrap.createEl("button", {
        type: "button",
        cls: `el-annunciator-lamp is-lamp-${ld.tone}${isPressed ? " is-active" : ""}`,
        attr: { "aria-pressed": isPressed ? "true" : "false" },
      });
      btn.createSpan({ cls: "el-annunciator-led" });
      const txtCol = btn.createDiv({ cls: "el-annunciator-copy" });
      txtCol.createSpan({ cls: "el-annunciator-kicker", text: ld.kicker });
      txtCol.createSpan({ cls: "el-annunciator-val", text: ld.val });
      setObsTip(btn, ld.tip);
      btn.addEventListener("click", () => {
        this.ui.meterLampFilter = isPressed ? "all" : ld.id;
        if (mode === "gate") {
          this.ui.gateFilter = !isPressed && ld.id === "audit-gate" ? "block" : "all";
        }
        this.render();
      });
    }
  }

  renderMetersTab(body) {
    const st = this.plugin.state;
    const assignedItems = this.plugin.getAssignedItems();
    const slots = this.plugin.getActiveSlots();
    const uiTheme = getEffectiveUiTheme(this.plugin, body);
    const m = core.computeEpistemicMeters(assignedItems, {
      outline: st.outline,
      evidenceById: st.evidenceById,
      slots,
      referenceYear: this.plugin.settings.referenceYear || undefined,
    });
    const health = this.plugin.getSuiteConnections();
    const gatePreview = st.lastGate || core.evaluateProvenanceGate(null, assignedItems, {
      minGateScore: this.plugin.settings.minGateScore,
      layer4Connected: health.provenance,
    });

    // Summary readiness banner with Semicircular Avionics SVG Gauge + 4 Clickable Annunciator Lamps
    const summaryCard = body.createDiv({ cls: "el-meter-hero" });
    const heroTop = summaryCard.createDiv({ cls: "el-hero-top-row" });
    const gaugeHost = heroTop.createDiv({ cls: "el-semi-gauge-host" });
    mountAvionicsSvg(
      gaugeHost,
      renderSemicircularAvionicsGaugeSvg({
        value: assignedItems.length ? m.readinessScore : 0,
        max: 100,
        displayValue: assignedItems.length ? `${m.readinessScore}/100` : "—",
        subLabel: "READINESS",
        theme: uiTheme,
        width: 110,
        height: 64,
      })
    );
    const heroCopy = heroTop.createDiv({ cls: "el-meter-hero-copy" });
    heroCopy.createEl("h4", { cls: "el-hero-title", text: `Pre-Drafting Readiness: ${m.readinessScore}/100` });
    heroCopy.createDiv({
      cls: "el-hero-sub",
      text: `${m.totalItems} assigned card(s) · ${m.diversity.uniqueEntities} unique author/lab group(s) · Coverage ${m.coverage.coveragePct}% (${m.coverage.coveredSlots.length}/${m.coverage.totalSlots} slots)`,
    });
    if (m.warnings.length) {
      const warnList = heroCopy.createDiv({ cls: "el-warn-pills" });
      for (const w of m.warnings) {
        warnList.createSpan({
          cls: `el-cc-cell-pill ${w.severity === "critical" ? "is-danger" : "is-outdated"}`,
          text: w.message,
        });
      }
    }
    this.renderHeroAnnunciatorLamps(summaryCard, m, gatePreview, "meters");
    const activeLamp = this.ui.meterLampFilter || "all";

      if (typeof core.renderEpistemicReadinessGaugeSVG === "function") {
        const isLight = Boolean(body.ownerDocument && body.ownerDocument.body && body.ownerDocument.body.classList && body.ownerDocument.body.classList.contains("theme-light"));
        const gaugeWrap = body.createDiv({ cls: "el-gauge-svg-wrap" });
        appendSafeSvg(gaugeWrap, core.renderEpistemicReadinessGaugeSVG(m, { theme: isLight ? "light" : "dark" }));
        if (typeof enhanceAporiaChartStage === "function") {
          enhanceAporiaChartStage(this.app, gaugeWrap, {
            title: "Epistemic Readiness & 9-Slot Chromatic Balance",
            stageId: "l35",
            getSvgForTheme: (th) =>
              core.renderEpistemicReadinessGaugeSVG(m, {
                theme: th === "light" ? "light" : "dark",
              }),
          });
        }
      }

    // 4 Meter Bento Cards
    const grid = body.createDiv({ cls: "el-meters-grid" });

    // Card 1: Author / Lab Diversity
    const cDiv = grid.createDiv({ cls: `el-meter-card is-tone-cyan${activeLamp === "labs-neff" ? " is-lamp-focused" : ""}` });
    const cDivH = cDiv.createDiv({ cls: "el-meter-card-head" });
    cDivH.createSpan({ cls: "el-meter-label", text: "Author / Lab Diversity" });
    cDivH.createSpan({
      cls: `el-cc-cell-pill ${m.diversity.status === "healthy" ? "is-ok" : m.diversity.status === "empty" ? "is-disabled" : "is-outdated"}`,
      text: m.diversity.status === "warning" ? "Over-reliance" : m.diversity.status,
    });
    cDiv.createDiv({ cls: "el-meter-kpi", text: `N_eff ${m.diversity.shannonNeff} (Shannon) · ${m.diversity.simpsonNeff} (Simpson)` });
    cDiv.createDiv({ cls: "el-meter-sub", text: `Top entity: ${m.diversity.topEntity || "—"} (${Math.round(m.diversity.maxShare * 100)}%)` });
    const distWrap = cDiv.createDiv({ cls: "el-mini-bars" });
    for (const d of m.diversity.distribution.slice(0, 5)) {
      const r = distWrap.createDiv({ cls: "el-bar-row" });
      const nameEl = r.createSpan({ cls: "el-bar-name", text: d.entity });
      setObsTip(nameEl, d.entity);
      const track = r.createDiv({ cls: "el-bar-track" });
      const fill = track.createDiv({ cls: "el-bar-fill" });
      setCssVar(fill, "--el-bar-pct", `${Math.max(4, Math.round(d.share * 100))}%`);
      r.createSpan({ cls: "el-bar-val", text: `${d.count}` });
    }

    // Card 2: Stance Ratio
    const cSt = grid.createDiv({ cls: `el-meter-card is-tone-emerald${activeLamp === "contrast" ? " is-lamp-focused" : ""}` });
    const cStH = cSt.createDiv({ cls: "el-meter-card-head" });
    cStH.createSpan({ cls: "el-meter-label", text: "Stance Ratio" });
    cStH.createSpan({
      cls: `el-cc-cell-pill ${m.stance.status === "balanced" ? "is-ok" : m.stance.status === "empty" ? "is-disabled" : "is-outdated"}`,
      text: m.stance.echoChamber ? "Echo Chamber" : m.stance.status,
    });
    cSt.createDiv({
      cls: "el-meter-kpi",
      text: `${m.stance.counts.supporting} Support · ${m.stance.counts.contrasting} Contrast`,
    });
    cSt.createDiv({
      cls: "el-meter-sub",
      text: `${m.stance.counts.methodological} Method · ${m.stance.counts.neutral} Neutral · Contrast ratio ${Math.round(m.stance.contrastRatio * 100)}%`,
    });
    const stWrap = cSt.createDiv({ cls: "el-mini-bars" });
    for (const [k, color] of [
      ["supporting", "#34d399"],
      ["contrasting", "#fb923c"],
      ["methodological", "#a78bfa"],
      ["neutral", "#94a3b8"],
    ]) {
      const r = stWrap.createDiv({ cls: "el-bar-row" });
      r.createSpan({ cls: "el-bar-name", text: k });
      const track = r.createDiv({ cls: "el-bar-track" });
      const fill = track.createDiv({ cls: "el-bar-fill is-custom" });
      setCssVar(fill, "--el-bar-pct", `${Math.round(m.stance.shares[k] * 100)}%`);
      setCssVar(fill, "--el-bar-color", color);
      r.createSpan({ cls: "el-bar-val", text: `${m.stance.counts[k]}` });
    }
    const stJump = cSt.createEl("button", { type: "button", cls: "el-btn el-btn-xs el-meter-jump-btn", text: "Filter Contrasting in Outline →" });
    stJump.addEventListener("click", async () => {
      this.ui.stanceFilter = "contrasting";
      this.plugin.settings.activeTab = "outline";
      await this.plugin.saveState();
      this.render();
    });

    // Card 3: Recency Distribution
    const cRec = grid.createDiv({ cls: "el-meter-card is-tone-amber" });
    const cRecH = cRec.createDiv({ cls: "el-meter-card-head" });
    cRecH.createSpan({ cls: "el-meter-label", text: "Recency Distribution" });
    cRecH.createSpan({
      cls: `el-cc-cell-pill ${m.recency.status === "current" ? "is-ok" : m.recency.status === "empty" ? "is-disabled" : "is-outdated"}`,
      text: m.recency.status,
    });
    cRec.createDiv({
      cls: "el-meter-kpi",
      text: m.recency.medianAge != null ? `Median age ${m.recency.medianAge} yr (IQR ${m.recency.iqrAge})` : "No year metadata",
    });
    cRec.createDiv({
      cls: "el-meter-sub",
      text: m.recency.minYear != null ? `Span ${m.recency.minYear}-${m.recency.maxYear} · Ref ${m.recency.referenceYear}` : "Assign dated literature cards",
    });
    const recWrap = cRec.createDiv({ cls: "el-mini-bars" });
    const denom = Math.max(1, m.totalItems);
    for (const [label, count] of [
      ["0-3 yr", m.recency.buckets.last3Years],
      ["4-7 yr", m.recency.buckets.years4To7],
      ["8-15 yr", m.recency.buckets.years8To15],
      ["16+ yr", m.recency.buckets.classic16Plus],
    ]) {
      const r = recWrap.createDiv({ cls: "el-bar-row" });
      r.createSpan({ cls: "el-bar-name", text: label });
      const track = r.createDiv({ cls: "el-bar-track" });
      const fill = track.createDiv({ cls: "el-bar-fill" });
      setCssVar(fill, "--el-bar-pct", `${Math.round((count / denom) * 100)}%`);
      r.createSpan({ cls: "el-bar-val", text: String(count) });
    }
    const recJump = cRec.createEl("button", { type: "button", cls: "el-btn el-btn-xs el-meter-jump-btn", text: "Browse Outline Cards →" });
    recJump.addEventListener("click", async () => {
      this.plugin.settings.activeTab = "outline";
      await this.plugin.saveState();
      this.render();
    });

    // Card 4: Retraction Safety
    const cRet = grid.createDiv({ cls: `el-meter-card is-tone-rose${activeLamp === "audit-gate" ? " is-lamp-focused" : ""}` });
    const cRetH = cRet.createDiv({ cls: "el-meter-card-head" });
    cRetH.createSpan({ cls: "el-meter-label", text: "Retraction Safety" });
    const rCls =
      m.retraction.status === "safe"
        ? "is-ok"
        : m.retraction.status === "critical"
        ? "is-danger"
        : m.retraction.status === "empty"
        ? "is-disabled"
        : "is-outdated";
    cRetH.createSpan({ cls: `el-cc-cell-pill ${rCls}`, text: m.retraction.status });
    cRet.createDiv({
      cls: "el-meter-kpi",
      text: `${m.retraction.counts.retracted} Retracted · ${m.retraction.counts.concern} Concern`,
    });
    cRet.createDiv({
      cls: "el-meter-sub",
      text: `${m.retraction.counts.pass} verified · ${m.retraction.counts.preprintUpgraded} preprint-upgraded · ${m.retraction.counts.unaudited} unaudited`,
    });
    const retWrap = cRet.createDiv({ cls: "el-mini-bars" });
    const retDenom = Math.max(1, m.totalItems);
    const flaggedCount = m.retraction.counts.retracted + m.retraction.counts.concern;
    for (const [label, count, color] of [
      ["Verified", m.retraction.counts.pass, "#34d399"],
      ["Preprint", m.retraction.counts.preprintUpgraded, "#fbbf24"],
      ["Concern / Retr.", flaggedCount, "#ef4444"],
      ["Unaudited", m.retraction.counts.unaudited, "#94a3b8"],
    ]) {
      const r = retWrap.createDiv({ cls: "el-bar-row" });
      r.createSpan({ cls: "el-bar-name", text: label });
      const track = r.createDiv({ cls: "el-bar-track" });
      const fill = track.createDiv({ cls: "el-bar-fill is-custom" });
      setCssVar(fill, "--el-bar-pct", `${Math.round((count / retDenom) * 100)}%`);
      setCssVar(fill, "--el-bar-color", color);
      r.createSpan({ cls: "el-bar-val", text: String(count) });
    }
    const gateJump = cRet.createEl("button", { type: "button", cls: "el-btn el-btn-xs el-meter-jump-btn", text: "Inspect Provenance Gate →" });
    gateJump.addEventListener("click", async () => {
      this.plugin.settings.activeTab = "gate";
      await this.plugin.saveState();
      this.render();
    });

    // Objective / Taxonomy Slot 1-9 Coverage Heatmap Table
    const hmHead = body.createDiv({ cls: "el-subhead-row" });
    hmHead.createEl("h4", { cls: "el-subhead", text: "Objective & Taxonomy Slot Coverage Heatmap (Slots 1-9)" });

    const tableWrap = body.createDiv({ cls: "el-cc-table-wrap" });
    const table = tableWrap.createEl("table", { cls: "el-cc-table" });
    const thead = table.createEl("thead");
    const hr = thead.createEl("tr");
    hr.createEl("th", { text: "Section" });
    hr.createEl("th", { text: "Obj" });
    for (const s of slots) {
      const th = hr.createEl("th");
      createDotSpan(th, s.hex, "is-xs");
      th.createSpan({ text: ` ${s.num}` });
      setObsTip(th, `Slot ${s.num} (${s.name}): ${s.label}`);
    }
    const tbody = table.createEl("tbody");
    for (const row of m.coverage.matrix) {
      if (activeLamp === "cited-sections" && row.itemCount > 0 && m.coverage.matrix.some((r) => r.itemCount === 0)) {
        continue;
      }
      const tr = tbody.createEl("tr");
      tr.createEl("td", { text: `${row.code} ${row.heading}` });
      tr.createEl("td", { text: row.objectiveId || "—" });
      for (const s of slots) {
        const cnt = row.slots[s.num] || 0;
        const td = tr.createEl("td", { cls: "el-hm-cell" });
        if (cnt > 0) {
          const pill = td.createSpan({ cls: "el-cc-cell-pill is-ok" });
          createDotSpan(pill, s.hex, "is-xs");
          pill.createSpan({ text: ` ${cnt}` });
        } else {
          const miss = td.createEl("button", { cls: "el-cc-cell-pill is-missing", text: "+" });
          setObsTip(miss, `Jump to ${row.code} and filter Slot ${s.num}`);
          miss.addEventListener("click", async () => {
            this.ui.selectedSectionId = row.sectionId;
            this.ui.slotFilter = String(s.num);
            this.plugin.settings.activeTab = "outline";
            await this.plugin.saveState();
            this.render();
          });
        }
      }
    }
  }

  // ── Tab 3: Compiler & Export (Flagship Publishing Studio) ──────────────────

  renderFormatEmblemSvg(formatId, theme) {
    const isLight = theme === "light";
    const stroke = isLight ? "#94a3b8" : "#334155";
    const paper = isLight ? "#ffffff" : "#0f172a";
    const map = {
      docx: { c: isLight ? "#1d4ed8" : "#60a5fa", tag: "DOCX" },
      tex: { c: isLight ? "#047857" : "#34d399", tag: "TeX" },
      qmd: { c: isLight ? "#0369a1" : "#38bdf8", tag: "QMD" },
      typ: { c: isLight ? "#6d28d9" : "#a78bfa", tag: "TYP" },
      md: { c: isLight ? "#b45309" : "#fb923c", tag: "MD" },
    };
    const spec = map[formatId] || map.docx;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">`,
      `<rect x="4" y="2.5" width="24" height="31" rx="4.5" fill="${paper}" stroke="${stroke}" stroke-width="1.2"/>`,
      `<path d="M21 2.5 V9.5 H28" fill="none" stroke="${stroke}" stroke-width="1.1"/>`,
      `<line x1="8.5" y1="13" x2="21.5" y2="13" stroke="${spec.c}" stroke-width="1.6" stroke-linecap="round"/>`,
      `<line x1="8.5" y1="17.5" x2="18.5" y2="17.5" stroke="${stroke}" stroke-width="1.3" stroke-linecap="round"/>`,
      `<rect x="9" y="21.5" width="23" height="9.5" rx="3" fill="${spec.c}"/>`,
      `<text x="20.5" y="28.3" text-anchor="middle" fill="#ffffff" font-family="ui-monospace, monospace" font-size="6.8" font-weight="800">${spec.tag}</text>`,
      `</svg>`,
    ].join("");
  }

  renderCompilerTab(body) {
    const s = this.plugin.settings;
    const uiTheme = getEffectiveUiTheme(this.plugin, body);
    const studioDeck = body.createDiv({ cls: "el-compiler-studio" });

    // 1. 1-Click Publishing Recipes Edge-Accented Track
    const recipesTrack = studioDeck.createDiv({ cls: "aa-edge-track is-amber el-compiler-track" });
    const recipes = [
      {
        id: "advisor-docx",
        label: "Advisor Review (.docx)",
        tip: "OOXML Word manuscript with native margin comments (word/comments.xml) & Provenance Gate ON",
        match: () => this.ui.exportFormat === "docx" && s.includeWordComments && !s.zoteroFieldCodes,
        apply: () => { this.ui.exportFormat = "docx"; s.includeWordComments = true; s.zoteroFieldCodes = false; s.requireProvenanceGate = true; },
      },
      {
        id: "zotero-live-docx",
        label: "Zotero Live CSL (.docx)",
        tip: "OOXML Word manuscript with embedded Zotero ADDIN CSL_CITATION field codes for Word/LibreOffice refresh",
        match: () => this.ui.exportFormat === "docx" && Boolean(s.zoteroFieldCodes),
        apply: () => { this.ui.exportFormat = "docx"; s.zoteroFieldCodes = true; s.includeWordComments = true; },
      },
      {
        id: "journal-latex",
        label: "Journal LaTeX (.tex + .bib)",
        tip: "Camera-ready LaTeX manuscript paired with pure-JS references.bib",
        match: () => this.ui.exportFormat === "tex",
        apply: () => { this.ui.exportFormat = "tex"; },
      },
      {
        id: "quarto-notebook",
        label: "Quarto / Typst",
        tip: "Reproducible Quarto (.qmd + .bib) scholarly notebook",
        match: () => this.ui.exportFormat === "qmd" || this.ui.exportFormat === "typ",
        apply: () => { this.ui.exportFormat = this.ui.exportFormat === "typ" ? "typ" : "qmd"; },
      },
      {
        id: "clean-md",
        label: "Clean Markdown (.md)",
        tip: "Submission-clean Markdown with stripped [[wikilinks]] and formatted bibliography",
        match: () => this.ui.exportFormat === "md",
        apply: () => { this.ui.exportFormat = "md"; },
      },
    ];
    for (const rec of recipes) {
      const isRecAct = Boolean(rec.match());
      const rb = recipesTrack.createEl("button", {
        type: "button",
        cls: `el-recipe-chip${isRecAct ? " is-active" : ""}`,
        text: rec.label,
        attr: { "aria-pressed": isRecAct ? "true" : "false" },
      });
      setObsTip(rb, rec.tip);
      rb.addEventListener("click", async () => {
        rec.apply();
        await this.plugin.saveState();
        this.render();
      });
    }
    recipesTrack.createSpan({ cls: "aa-edge-track-kicker", text: "PUBLISHING RECIPES" });

    // 2. 5-Card Tactile Format Studio Deck
    const fmtGrid = studioDeck.createDiv({ cls: "el-format-cards-grid" });
    const formatSpecs = [
      { id: "docx", title: "Word (.docx)", badge: s.zoteroFieldCodes ? "Live Zotero CSL" : "OOXML + Comments", desc: "Pure-JS OOXML archive with native margin comments", accent: "#60a5fa" },
      { id: "tex", title: "LaTeX (.tex)", badge: "+ references.bib", desc: "Article class with \\cite/@citekey & BibTeX companion", accent: "#34d399" },
      { id: "qmd", title: "Quarto (.qmd)", badge: "+ references.bib", desc: "YAML header, Pandoc [@citekey] & reproducible prose", accent: "#38bdf8" },
      { id: "typ", title: "Typst (.typ)", badge: "+ references.bib", desc: "Modern Typst markup with #cite(<key>) & bibliography", accent: "#a78bfa" },
      { id: "md", title: "Clean (.md)", badge: "Zero Wikilinks", desc: "Formatted prose & bibliography ready for paste/archive", accent: "#fb923c" },
    ];
    for (const fSpec of formatSpecs) {
      const isAct = this.ui.exportFormat === fSpec.id;
      const card = fmtGrid.createEl("button", {
        type: "button",
        cls: `el-format-studio-card${isAct ? " is-active" : ""}`,
      });
      setCssVar(card, "--el-fmt-accent", fSpec.accent);
      const top = card.createDiv({ cls: "el-format-card-top" });
      const ico = top.createDiv({ cls: "el-format-card-ico" });
      appendSafeSvg(ico, this.renderFormatEmblemSvg(fSpec.id, uiTheme));
      const meta = top.createDiv({ cls: "el-format-card-meta" });
      meta.createDiv({ cls: "el-format-card-title", text: fSpec.title });
      meta.createSpan({ cls: "el-format-card-badge", text: fSpec.badge });
      if (isAct) top.createSpan({ cls: "el-format-card-check", text: "✓" });
      card.createDiv({ cls: "el-format-card-desc", text: fSpec.desc });
      card.addEventListener("click", () => {
        this.ui.exportFormat = fSpec.id;
        this.render();
      });
    }

    // 3. Edge-Accented CSL Citation Track + Pipeline Options Switch Track
    const cslSamples = {
      apa7: "(Author, 2024, p. 14)",
      chicago: "(Author 2024, 14)",
      mla9: "(Author 14)",
      ieee: "[1, p. 14]",
    };
    const styleTrack = studioDeck.createDiv({ cls: "aa-edge-track is-emerald el-compiler-track" });
    const styleGroup = styleTrack.createDiv({ cls: "el-track-seg-group" });
    for (const [id, label] of [
      ["apa7", "APA 7th"],
      ["chicago", "Chicago"],
      ["mla9", "MLA 9th"],
      ["ieee", "IEEE"],
    ]) {
      const isStyleAct = s.defaultStyle === id;
      const b = styleGroup.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isStyleAct ? " is-active" : ""}`,
        text: label,
        attr: { "aria-pressed": isStyleAct ? "true" : "false" },
      });
      b.addEventListener("click", async () => {
        s.defaultStyle = id;
        await this.plugin.saveState();
        this.render();
      });
    }
    styleTrack.createSpan({
      cls: "el-csl-inline-sample",
      text: `Sample: ${cslSamples[s.defaultStyle] || cslSamples.apa7}`,
    });
    styleTrack.createSpan({ cls: "aa-edge-track-kicker", text: "CSL CITATION" });

    const optTrack = studioDeck.createDiv({ cls: "aa-edge-track is-cyan el-compiler-track" });
    this.mkToggleSwitchChip(optTrack, "Word Comments (%%…%%)", s.includeWordComments, async (v) => {
      s.includeWordComments = v;
      await this.plugin.saveState();
    });
    this.mkToggleSwitchChip(optTrack, "Zotero Word Field Codes", s.zoteroFieldCodes, async (v) => {
      s.zoteroFieldCodes = v;
      await this.plugin.saveState();
    });
    this.mkToggleSwitchChip(optTrack, "Embed Audit Metadata", s.embedAuditMetadata, async (v) => {
      s.embedAuditMetadata = v;
      await this.plugin.saveState();
    });
    this.mkToggleSwitchChip(optTrack, "Enforce Provenance Gate", s.requireProvenanceGate, async (v) => {
      s.requireProvenanceGate = v;
      await this.plugin.saveState();
    });
    optTrack.createSpan({ cls: "aa-edge-track-kicker", text: "PIPELINE OPTIONS" });

    // 4. Single-Row Primary Compiler Action Strip
    const actRow = studioDeck.createDiv({ cls: "el-cc-btn-row el-studio-control-strip" });
    this.mkActionBtn(actRow, "file-output", `Gate & Export .${this.ui.exportFormat} to Vault`, "Run Provenance Gate and write output into vault", () =>
      this.plugin.runGatedExport(this.ui.exportFormat), true
    );
    const fmtNow = this.ui.exportFormat;
    const slugForShare = sanitizeFileSlug(this.plugin.state.outline.heading);
    const targetFileNameForShare = `${slugForShare}.${fmtNow}`;
    const skCompBtn = actRow.createEl("button", {
      type: "button",
      cls: "el-btn el-btn-sm",
    });
    bindObsidianShareKitToggle(skCompBtn, this.app, {
      labelIdle: `🎁 Export .${fmtNow} & + Share Kit`,
      labelLoaded: `✓ .${fmtNow} in Share Kit`,
      fileName: targetFileNameForShare,
      sourcePluginId: "evidence-loom",
      sourcePluginName: "Evidence Loom",
      stageId: "l35",
      tipIdle: `Run Provenance Gate, export .${fmtNow} to vault, and stage into Colleague Share Kit`,
      tipLoaded: `.${fmtNow} manuscript staged in Share Kit — click again to remove`,
      buildAssets: async () => {
        const f = await this.plugin.runGatedExport(fmtNow);
        if (!f || !f.path) return [];
        const paths = [f.path];
        if (["tex", "qmd", "typ"].includes(fmtNow)) {
          const bibPath = normalizePath(`${this.plugin.settings.outputFolder || "_Manuscripts"}/references.bib`);
          if (this.app.vault.getAbstractFileByPath(bibPath)) paths.push(bibPath);
        }
        return paths;
      },
    });
    this.mkActionBtn(actRow, "download", "Download Copy", "Download compiled manuscript through browser/OS", () => {
      Promise.resolve(this.plugin.downloadExport(this.ui.exportFormat)).catch(() => {});
    });
    this.mkActionBtn(actRow, "copy", "Copy Preview", "Copy compiled text representation to clipboard", async () => {
      try {
        await this.plugin.refreshVaultIrbStore({ throwOnError: true });
        const text = this.plugin.buildTextPreview(this.ui.exportFormat);
        const ok = await copyTextInHostWindow(body, text);
        if (ok) showWindowAwareNotice(getDoc(body), "Copied compiled manuscript preview.");
      } catch (err) {
        showWindowAwareNotice(getDoc(body), err && err.message ? err.message : String(err), 8000);
      }
    });
    const drawerOpen = this.ui.compilerDrawerOpen !== false;
    const drawerBtn = actRow.createEl("button", {
      type: "button",
      cls: `el-btn el-btn-sm el-push-right${drawerOpen ? " is-active" : ""}`,
      text: drawerOpen ? "◨ Hide Package Drawer" : "◨ Package Anatomy",
    });
    setObsTip(drawerBtn, "Toggle the Package Anatomy & Pre-Submission Readiness side drawer");
    drawerBtn.addEventListener("click", () => {
      this.ui.compilerDrawerOpen = !drawerOpen;
      this.render();
    });

    // 5. Split Live Preview + Collapsible Package Anatomy & Readiness Drawer
    let stats = "";
    let previewText = "";
    try {
      stats = this.plugin.getCompiledStats(this.ui.exportFormat);
      previewText = this.plugin.buildTextPreview(this.ui.exportFormat);
    } catch (err) {
      stats = "IRB Shield Fail-Closed";
      previewText = err && err.message ? err.message : String(err);
    }

    const previewSplit = body.createDiv({ cls: `el-compiler-preview-split${drawerOpen ? " has-drawer" : ""}` });
    const previewCard = previewSplit.createDiv({ cls: "el-preview-card" });
    const pHead = previewCard.createDiv({ cls: "el-pane-head" });
    pHead.createSpan({ cls: "el-pane-title", text: `Live Manuscript Preview (${this.ui.exportFormat.toUpperCase()} · ${s.defaultStyle.toUpperCase()})` });
    pHead.createSpan({ cls: "el-hint", text: stats });
    const pre = previewCard.createEl("pre", { cls: "el-preview-pre" });
    pre.textContent = previewText;

    if (drawerOpen) {
      const drawer = previewSplit.createDiv({ cls: "el-package-drawer" });
      const dHead = drawer.createDiv({ cls: "el-pane-head" });
      dHead.createSpan({ cls: "el-pane-title", text: "Package Anatomy" });
      const closeD = dHead.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "×" });
      setObsTip(closeD, "Collapse Package Anatomy drawer");
      closeD.addEventListener("click", () => {
        this.ui.compilerDrawerOpen = false;
        this.render();
      });

      const slug = sanitizeFileSlug(this.plugin.state.outline.heading);
      const outFolder = s.outputFolder || "_Manuscripts";
      const assigned = this.plugin.getAssignedItems();
      const gate = this.plugin.state.lastGate;
      const needsBib = ["tex", "qmd", "typ"].includes(this.ui.exportFormat);

      const treeBox = drawer.createDiv({ cls: "el-pkg-tree" });
      treeBox.createDiv({ cls: "el-pkg-kicker", text: "VAULT ARTIFACT OUTPUT" });
      treeBox.createDiv({ cls: "el-pkg-file is-main", text: `📁 ${outFolder}/${slug}.${this.ui.exportFormat}` });
      if (needsBib) {
        treeBox.createDiv({ cls: "el-pkg-file", text: `📚 ${outFolder}/references.bib` });
      }
      if (this.ui.exportFormat === "docx" && s.includeWordComments) {
        treeBox.createDiv({ cls: "el-pkg-file", text: "💬 word/comments.xml (margin notes)" });
      }
      if (this.ui.exportFormat === "docx" && s.zoteroFieldCodes) {
        treeBox.createDiv({ cls: "el-pkg-file", text: "🔗 ADDIN ZOTERO_ITEM CSL_CITATION" });
      }

      const metaBox = drawer.createDiv({ cls: "el-pkg-tree" });
      metaBox.createDiv({ cls: "el-pkg-kicker", text: "MANUSCRIPT READINESS" });
      metaBox.createDiv({ cls: "el-pkg-stat", text: `Sections: ${this.plugin.state.outline.sections.length}` });
      metaBox.createDiv({ cls: "el-pkg-stat", text: `Assigned Evidence Cards: ${assigned.length}` });
      metaBox.createDiv({
        cls: "el-pkg-stat",
        text: gate ? `Provenance Gate: ${gate.status.toUpperCase()} (${gate.score}/100)` : "Provenance Gate: Not run yet",
      });
      const runGateMini = metaBox.createEl("button", { type: "button", cls: "el-btn el-btn-xs", text: "🛡️ Run Provenance Gate →" });
      runGateMini.addEventListener("click", () => this.plugin.runProvenanceGate({ switchToGateTab: false }).then(() => this.render()));
    }
  }

  mkToggleSwitchChip(parent, label, active, onToggle) {
    return createAvionicsRockerSwitch(parent, {
      compact: true,
      label,
      value: Boolean(active),
      onChange: (nextVal) => {
        onToggle(Boolean(nextVal));
        this.render();
      },
    });
  }

  mkToggleChip(parent, label, active, onToggle) {
    this.mkToggleSwitchChip(parent, label, active, onToggle);
  }

  // ── Tab 4: Pre-Submission Provenance Gate ──────────────────────────────────

  renderGateTab(body) {
    const health = this.plugin.getSuiteConnections();
    const gate = this.plugin.state.lastGate;
    const assignedItems = this.plugin.getAssignedItems();
    const slots = this.plugin.getActiveSlots();
    const uiTheme = getEffectiveUiTheme(this.plugin, body);
    const m = core.computeEpistemicMeters(assignedItems, {
      outline: this.plugin.state.outline,
      evidenceById: this.plugin.state.evidenceById,
      slots,
      referenceYear: this.plugin.settings.referenceYear || undefined,
    });

    const previewGate = gate || core.evaluateProvenanceGate(null, assignedItems, {
      minGateScore: this.plugin.settings.minGateScore,
      layer4Connected: health.provenance,
    });

    const statusBar = body.createDiv({ cls: "el-gate-hero" });
    const heroTop = statusBar.createDiv({ cls: "el-hero-top-row" });
    const gaugeHost = heroTop.createDiv({ cls: "el-semi-gauge-host" });
    const shownScore = gate ? gate.score : previewGate.score;
    mountAvionicsSvg(
      gaugeHost,
      renderSemicircularAvionicsGaugeSvg({
        value: shownScore != null ? shownScore : 0,
        max: 100,
        displayValue: shownScore != null ? `${shownScore}/100` : "—",
        subLabel: gate ? String(gate.status || "GATE").toUpperCase() : "PREVIEW",
        theme: uiTheme,
        width: 110,
        height: 64,
      })
    );
    const copy = heroTop.createDiv({ cls: "el-meter-hero-copy" });
    copy.createEl("h4", {
      cls: "el-hero-title",
      text: gate
        ? `Provenance Gate Verdict: ${gate.status.toUpperCase()}`
        : previewGate.findings.length
        ? "Pre-Submission Provenance Gate (Local Preview · Run Gate for Live Audit)"
        : "Pre-Submission Provenance Gate (Not Run Yet)",
    });
    copy.createDiv({
      cls: "el-hero-sub",
      text: health.provenance
        ? "Connected to Layer 4 (Citation Provenance). Checks live verbatim quotes, page locators, missing refs, and DOI shield."
        : "Layer 4 (Citation Provenance) not detected in suite registry. Gate will check local tct_audit metadata only.",
    });
    this.renderHeroAnnunciatorLamps(statusBar, m, previewGate, "gate");

    const gateTrack = body.createDiv({ cls: "aa-edge-track is-emerald el-compiler-track" });
    this.mkActionBtn(gateTrack, "shield-check", "Run Provenance Gate", "Audit staged outline via Layer 4", () =>
      this.plugin.runProvenanceGate({ switchToGateTab: false }), true
    );
    if (health.provenanceHasFolder) {
      this.mkActionBtn(gateTrack, "folder-search", "Audit Output Folder", "Call Layer 4 auditFolderDrafts on output folder", () =>
        this.plugin.runFolderProvenanceGate()
      );
    }
    gateTrack.createSpan({ cls: "el-strip-sep" });
    const gFilter = this.ui.gateFilter || "all";
    const blockCnt = (previewGate.findings || []).filter((f) => f.severity === "block").length;
    const warnCnt = (previewGate.findings || []).filter((f) => f.severity !== "block").length;
    const gfGrp = gateTrack.createDiv({ cls: "el-track-seg-group" });
    for (const [fid, flbl] of [
      ["all", `All (${(previewGate.findings || []).length})`],
      ["block", `Blockers (${blockCnt})`],
      ["warn", `Warnings (${warnCnt})`],
    ]) {
      const isGateAct = gFilter === fid;
      const fb = gfGrp.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isGateAct ? " is-active" : ""}`,
        text: flbl,
        attr: { "aria-pressed": isGateAct ? "true" : "false" },
      });
      fb.addEventListener("click", () => {
        this.ui.gateFilter = fid;
        this.render();
      });
    }
    gateTrack.createSpan({ cls: "aa-edge-track-kicker", text: "PROVENANCE GATE" });

    // Findings sticky-header table
    const visibleFindings = (previewGate.findings || []).filter((f) => {
      if (gFilter === "block") return f.severity === "block";
      if (gFilter === "warn") return f.severity !== "block";
      return true;
    });
    const findingsWrap = body.createDiv({ cls: "el-cc-table-wrap" });
    const table = findingsWrap.createEl("table", { cls: "el-cc-table" });
    const thead = table.createEl("thead");
    const hr = thead.createEl("tr");
    hr.createEl("th", { text: "Severity" });
    hr.createEl("th", { text: "Finding" });
    hr.createEl("th", { text: "Count" });
    hr.createEl("th", { text: "Recommended Action" });
    const tbody = table.createEl("tbody");

    if (!visibleFindings.length) {
      const tr = tbody.createEl("tr");
      const td = tr.createEl("td", { attr: { colspan: "4" } });
      td.createSpan({ cls: "el-cc-cell-pill is-ok", text: previewGate.findings.length ? "No findings in selected severity filter." : "All checks clear — ready for submission export." });
    } else {
      for (const f of visibleFindings) {
        const tr = tbody.createEl("tr");
        const sc = tr.createEl("td");
        sc.createSpan({
          cls: `el-cc-cell-pill ${f.severity === "block" ? "is-danger" : "is-outdated"}`,
          text: f.severity === "block" ? "BLOCK" : "WARN",
        });
        tr.createEl("td", { text: f.label });
        tr.createEl("td", { text: String(f.count) });
        tr.createEl("td", { text: f.detail });
      }
    }

    // Override log table
    const logHead = body.createDiv({ cls: "el-subhead-row" });
    logHead.createEl("h4", { cls: "el-subhead", text: `Override Audit Log (${this.plugin.state.overrideAuditLog.length})` });
    if (this.plugin.state.overrideAuditLog.length) {
      const logWrap = body.createDiv({ cls: "el-cc-table-wrap" });
      const lTable = logWrap.createEl("table", { cls: "el-cc-table" });
      const lHead = lTable.createEl("thead").createEl("tr");
      lHead.createEl("th", { text: "Timestamp" });
      lHead.createEl("th", { text: "Format" });
      lHead.createEl("th", { text: "Score" });
      lHead.createEl("th", { text: "Override Reason" });
      const lBody = lTable.createEl("tbody");
      for (const ovr of [...this.plugin.state.overrideAuditLog].reverse()) {
        const tr = lBody.createEl("tr");
        tr.createEl("td", { text: String(ovr.timestamp || "").slice(0, 19).replace("T", " ") });
        tr.createEl("td", { text: `.${ovr.format}` });
        tr.createEl("td", { text: ovr.gateScore != null ? `${ovr.gateScore}/100` : "n/a" });
        tr.createEl("td", { text: ovr.reason });
      }
    } else {
      body.createDiv({ cls: "el-empty-box", text: "No gate overrides recorded." });
    }
  }

  // ── Tab 5: Peer-Review R&R Rebuttal Studio ─────────────────────────────────

  renderRebuttalTab(body) {
    const rb = this.plugin.ensureRebuttalState();
    const summary = core.summarizeRebuttalCards(rb.cards);
    const filterStatus = this.ui.rebuttalStatusFilter || "all";

    // Top Intake, Verification & Export Bar
    const topBar = body.createDiv({ cls: "el-rebuttal-toolbar" });
    const metaGrid = topBar.createDiv({ cls: "el-rebuttal-meta-grid" });
    const titleField = metaGrid.createDiv({ cls: "el-rebuttal-field" });
    titleField.createSpan({ cls: "el-field-label", text: "Manuscript Title" });
    const titleInp = titleField.createEl("input", {
      cls: "el-cc-search-input",
      attr: { type: "text", placeholder: "Manuscript title for cover header...", value: rb.manuscriptTitle || this.plugin.state.outline.heading || "" },
    });
    titleInp.addEventListener("change", async () => {
      rb.manuscriptTitle = titleInp.value.trim();
      await this.plugin.saveState();
    });

    const journalField = metaGrid.createDiv({ cls: "el-rebuttal-field" });
    journalField.createSpan({ cls: "el-field-label", text: "Journal / Committee Venue" });
    const journalInp = journalField.createEl("input", {
      cls: "el-cc-search-input",
      attr: { type: "text", placeholder: "e.g., Journal of Qualitative Research (R&R #1)", value: rb.journalName || "" },
    });
    journalInp.addEventListener("change", async () => {
      rb.journalName = journalInp.value.trim();
      await this.plugin.saveState();
    });

    const actRow = topBar.createDiv({ cls: "el-cc-btn-row" });
    this.mkActionBtn(actRow, "clipboard-paste", "Paste Reviewer Letter", "Parse pasted Reviewer #1/#2 decision text into Critique Cards", (ev) => {
      this.plugin.openModalInWindow(
        new RebuttalPasteModal(this.app, this.plugin, async (cards, opts) => {
          if (opts && opts.replace) rb.cards = cards;
          else rb.cards.push(...cards);
          await this.plugin.saveState();
          this.render();
          new Notice(`Imported ${cards.length} critique card(s) into R&R Studio.`);
        }),
        ev.currentTarget
      );
    });
    this.mkActionBtn(actRow, "file-input", "Import .docx Comments", "Load advisor/reviewer Word margin comments as Critique Cards", (ev) => {
      this.plugin.openModalInWindow(
        new RebuttalDocxImportModal(this.app, this.plugin, async (cards, opts) => {
          if (opts && opts.replace) rb.cards = cards;
          else rb.cards.push(...cards);
          if (opts && opts.sourceFile && !rb.manuscriptTitle) rb.manuscriptTitle = opts.sourceFile;
          await this.plugin.saveState();
          this.render();
          new Notice(`Extracted ${cards.length} Word comment(s) as R&R Critique Cards.`);
        }),
        ev.currentTarget
      );
    });
    this.mkActionBtn(actRow, "plus", "Add Critique", "Create a blank Reviewer Critique Card", async () => {
      const idx = rb.cards.length;
      rb.cards.push(core.normalizeRebuttalCard({ reviewer: "Reviewer #1", code: `R1.${idx + 1}`, status: "open" }, idx));
      await this.plugin.saveState();
      this.render();
    });
    const SAMPLE_RR_TITLES = new Set([
      "Synthetic Study Manuscript",
      "From Coded Literature Notes to Submission-Ready Manuscripts",
    ]);
    const SAMPLE_RR_JOURNAL = "Journal of Empirical Synthesis (Revision 1)";
    const isSampleRrCard = (c) => Boolean(c && /^rr-sample-/.test(String(c.id || "")));
    const hasSampleRr = Array.isArray(rb.cards) && rb.cards.some(isSampleRrCard);
    const loadSampleRrBtn = this.mkActionBtn(
      actRow,
      hasSampleRr ? "x-circle" : "sparkles",
      hasSampleRr ? "Clear Sample R&R" : "Load Sample R&R",
      hasSampleRr
        ? "Remove sample R&R critique cards and sample header placeholders"
        : "Load 3 synthetic peer-review critique cards (click again to clear)",
      async () => {
        if (Array.isArray(rb.cards) && rb.cards.some(isSampleRrCard)) {
          rb.cards = rb.cards.filter((c) => !isSampleRrCard(c));
          if (rb.journalName === SAMPLE_RR_JOURNAL) rb.journalName = "";
          if (!rb.cards.length && SAMPLE_RR_TITLES.has(String(rb.manuscriptTitle || "").trim())) {
            rb.manuscriptTitle = "";
          }
          this.ui.rebuttalStatusFilter = "all";
          this.ui.rebuttalReviewerFilter = "all";
          this.ui.openEvidencePickerCardId = null;
          await this.plugin.saveState();
          this.render();
          new Notice("Cleared sample R&R data.");
          return;
        }
        const existingReal = Array.isArray(rb.cards) ? rb.cards.filter((c) => c && !isSampleRrCard(c)) : [];
        rb.cards = [...existingReal, ...core.buildSampleRebuttalCards()];
        if (!rb.manuscriptTitle) rb.manuscriptTitle = this.plugin.state.outline.heading || "Synthetic Study Manuscript";
        if (!rb.journalName) rb.journalName = SAMPLE_RR_JOURNAL;
        await this.plugin.saveState();
        this.render();
        new Notice("Loaded 3 sample R&R critique cards — click Clear Sample R&R when done.");
      }
    );
    loadSampleRrBtn.addClass("is-accent-outline");
    if (hasSampleRr) loadSampleRrBtn.addClass("is-sample-active");
    loadSampleRrBtn.setAttribute("aria-pressed", hasSampleRr ? "true" : "false");
    const verifyRrBtn = this.mkActionBtn(actRow, "shield-check", "Verify Citations", "Check cited @citekeys against Layer 4 provenance metadata", async () => {
      await this.plugin.verifyRebuttalCitations();
      this.render();
    });
    verifyRrBtn.addClass("is-emerald-outline");
    this.mkActionBtn(actRow, "file-output", "Export Response .docx", "Compile IRB-scrubbed Point-by-Point Response to Reviewers Word (.docx)", () => {
      this.plugin.exportRebuttalPacket("docx");
    }, true);
    const shareRrBtn = actRow.createEl("button", {
      type: "button",
      cls: "el-btn el-btn-sm is-violet-outline",
    });
    bindObsidianShareKitToggle(shareRrBtn, this.app, {
      labelIdle: "🎁 Export R&R & + Share Kit",
      labelLoaded: "✓ R&R in Share Kit",
      matchItem: (it) => Boolean(it && /-response-to-reviewers\.docx$/i.test(String(it.fileName || it.relPath || ""))),
      sourcePluginId: "evidence-loom",
      sourcePluginName: "Evidence Loom",
      stageId: "l35",
      tipIdle: "Export IRB-scrubbed Response to Reviewers .docx and stage into Colleague Share Kit",
      tipLoaded: "Response to Reviewers .docx staged in Share Kit — click again to remove",
      buildAssets: async () => {
        const f = await this.plugin.exportRebuttalPacket("docx");
        return f && f.path ? [f.path] : [];
      },
    });
    this.mkActionBtn(actRow, "file-text", "Export .md", "Export Response to Reviewers Markdown note", () => {
      this.plugin.exportRebuttalPacket("md");
    });

    // Constellation-Style Edge-Accented Status & Reviewer Tracks
    const filterRev = this.ui.rebuttalReviewerFilter || "all";
    const rTracks = body.createDiv({ cls: "el-filter-tracks-stack" });
    const statusTrack = rTracks.createDiv({ cls: "aa-edge-track is-copper el-outline-track" });
    const filterGroup = statusTrack.createDiv({ cls: "el-track-seg-group" });
    for (const [id, label] of [
      ["all", `All (${summary.counts.total})`],
      ["open", `Open (${summary.counts.open})`],
      ["drafted", `Drafted (${summary.counts.drafted})`],
      ["verified", `Verified (${summary.counts.verified})`],
      ["addressed", `Addressed (${summary.counts.addressed})`],
    ]) {
      const isRrStatAct = filterStatus === id;
      const p = filterGroup.createEl("button", {
        type: "button",
        cls: `el-cc-pill el-rr-status-pill is-rr-${id}${isRrStatAct ? " is-active" : ""}`,
        text: label,
        attr: { "aria-pressed": isRrStatAct ? "true" : "false" },
      });
      p.addEventListener("click", () => {
        this.ui.rebuttalStatusFilter = id;
        this.render();
      });
    }
    statusTrack.createSpan({
      cls: "el-rr-telemetry-chip",
      text: `${summary.counts.provenancePass}/${summary.counts.total} L4-verified · ${summary.citekeys.length} @citekey(s)`,
    });
    statusTrack.createSpan({ cls: "aa-edge-track-kicker", text: "REBUTTAL STATUS" });

    const reviewerNames = [...new Set(rb.cards.map((c) => String(c.reviewer || "Reviewer #1").trim()).filter(Boolean))];
    if (reviewerNames.length > 0) {
      const revTrack = rTracks.createDiv({ cls: "aa-edge-track is-violet el-outline-track" });
      const revGrp = revTrack.createDiv({ cls: "el-track-seg-group" });
      const isAllRevAct = filterRev === "all";
      const allRevBtn = revGrp.createEl("button", {
        type: "button",
        cls: `el-cc-pill${isAllRevAct ? " is-active" : ""}`,
        text: `All Reviewers (${rb.cards.length})`,
        attr: { "aria-pressed": isAllRevAct ? "true" : "false" },
      });
      allRevBtn.addEventListener("click", () => {
        this.ui.rebuttalReviewerFilter = "all";
        this.render();
      });
      reviewerNames.forEach((rn, rIdx) => {
        const rCnt = rb.cards.filter((c) => String(c.reviewer || "").trim() === rn).length;
        const tone = ["is-rev-violet", "is-rev-cyan", "is-rev-amber", "is-rev-emerald"][rIdx % 4];
        const isRevAct = filterRev === rn;
        const rbBtn = revGrp.createEl("button", {
          type: "button",
          cls: `el-cc-pill el-rr-rev-pill ${tone}${isRevAct ? " is-active" : ""}`,
          text: `${rn} (${rCnt})`,
          attr: { "aria-pressed": isRevAct ? "true" : "false" },
        });
        rbBtn.addEventListener("click", () => {
          this.ui.rebuttalReviewerFilter = rn;
          this.render();
        });
      });
      revTrack.createSpan({ cls: "aa-edge-track-kicker", text: "REVIEWER" });
    }

    // Critique Card Deck
    const visibleCards = rb.cards.filter((c) => {
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      if (filterRev !== "all" && String(c.reviewer || "").trim() !== filterRev) return false;
      return true;
    });
    if (!visibleCards.length) {
      const emptyBox = body.createDiv({ cls: "el-empty-box el-empty-cta-box" });
      if (rb.cards.length) {
        emptyBox.createDiv({ text: `No critique cards match filter "${filterStatus}". Switch to All to see every card.` });
        const ctaRow = emptyBox.createDiv({ cls: "el-empty-cta-row" });
        const showAllBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Show All Cards" });
        showAllBtn.addEventListener("click", () => {
          this.ui.rebuttalStatusFilter = "all";
          this.render();
        });
      } else {
        emptyBox.createDiv({
          text: "No reviewer critique cards yet. Paste a journal decision letter, import Word (.docx) margin comments, or load a sample R&R deck:",
        });
        const ctaRow = emptyBox.createDiv({ cls: "el-empty-cta-row" });
        const sampleBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm is-primary", text: "Load Sample R&R" });
        sampleBtn.addEventListener("click", async () => {
          rb.cards = core.buildSampleRebuttalCards();
          if (!rb.manuscriptTitle) rb.manuscriptTitle = this.plugin.state.outline.heading || "Synthetic Study Manuscript";
          if (!rb.journalName) rb.journalName = "Journal of Empirical Synthesis (Revision 1)";
          await this.plugin.saveState();
          this.render();
          new Notice("Loaded 3 synthetic R&R critique cards.");
        });
        const pasteBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Paste Reviewer Letter" });
        pasteBtn.addEventListener("click", () => {
          this.plugin.openModalInWindow(
            new RebuttalPasteModal(this.app, this.plugin, async (cards, opts) => {
              if (opts && opts.replace) rb.cards = cards;
              else rb.cards.push(...cards);
              await this.plugin.saveState();
              this.render();
              new Notice(`Imported ${cards.length} critique card(s) into R&R Studio.`);
            }),
            pasteBtn
          );
        });
        const docxBtn = ctaRow.createEl("button", { type: "button", cls: "el-btn el-btn-sm", text: "Import .docx Comments" });
        docxBtn.addEventListener("click", () => {
          this.plugin.openModalInWindow(
            new RebuttalDocxImportModal(this.app, this.plugin, async (cards, opts) => {
              if (opts && opts.replace) rb.cards = cards;
              else rb.cards.push(...cards);
              if (opts && opts.sourceFile && !rb.manuscriptTitle) rb.manuscriptTitle = opts.sourceFile;
              await this.plugin.saveState();
              this.render();
              new Notice(`Extracted ${cards.length} Word comment(s) as R&R Critique Cards.`);
            }),
            docxBtn
          );
        });
      }
      return;
    }

    const deck = body.createDiv({ cls: "el-rebuttal-deck" });
    const availItems = this.plugin.state.items || [];

    for (const card of visibleCards) {
      const cardEl = deck.createDiv({ cls: `el-rebuttal-card is-status-${card.status}` });
      cardEl.addEventListener("dragover", (ev) => {
        if (!this.ui.dragRebuttalId || this.ui.dragRebuttalId === card.id) return;
        ev.preventDefault();
        cardEl.addClass("is-drop-target");
      });
      cardEl.addEventListener("dragleave", () => cardEl.removeClass("is-drop-target"));
      cardEl.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        cardEl.removeClass("is-drop-target");
        const fromId = this.ui.dragRebuttalId;
        this.ui.dragRebuttalId = null;
        if (!fromId || fromId === card.id) return;
        const fromIdx = rb.cards.findIndex((x) => x.id === fromId);
        const toIdx = rb.cards.findIndex((x) => x.id === card.id);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = rb.cards.splice(fromIdx, 1);
        rb.cards.splice(toIdx, 0, moved);
        await this.plugin.saveState();
        this.render();
      });
      const head = cardEl.createDiv({ cls: "el-rebuttal-card-head" });
      const rGrip = head.createSpan({
        cls: "el-sec-drag-handle",
        text: "⋮⋮",
        attr: { draggable: "true", "aria-label": "Drag to reorder critique card" },
      });
      setObsTip(rGrip, "Drag to reorder critique card");
      rGrip.addEventListener("dragstart", () => { this.ui.dragRebuttalId = card.id; });
      rGrip.addEventListener("dragend", () => { this.ui.dragRebuttalId = null; });

      const codeInp = head.createEl("input", {
        cls: "el-rebuttal-code-inp",
        attr: { type: "text", value: card.code, "aria-label": "Critique code" },
      });
      codeInp.addEventListener("change", async () => {
        card.code = codeInp.value.trim() || card.code;
        await this.plugin.saveState();
      });

      const revInp = head.createEl("input", {
        cls: "el-rebuttal-rev-inp",
        attr: { type: "text", value: card.reviewer, "aria-label": "Reviewer label" },
      });
      revInp.addEventListener("change", async () => {
        card.reviewer = revInp.value.trim() || "Reviewer #1";
        await this.plugin.saveState();
      });

      const secInp = head.createEl("input", {
        cls: "el-rebuttal-sec-inp",
        attr: { type: "text", placeholder: "Section / page ref (e.g. §3.2, p. 14)", value: card.sectionRef || "" },
      });
      secInp.addEventListener("change", async () => {
        card.sectionRef = secInp.value.trim();
        await this.plugin.saveState();
      });

      const rrStatusSwatches = {
        open: "#fb923c",
        drafted: "#38bdf8",
        verified: "#a78bfa",
        addressed: "#34d399",
      };
      createAvionicsSelect(head, {
        app: this.app,
        compact: true,
        cls: `el-rebuttal-avio-sel is-status-${card.status}`,
        heading: "Critique Status",
        ariaLabel: "Critique status",
        options: core.REBUTTAL_STATUSES.map((stName) => ({
          value: stName,
          label: stName.toUpperCase(),
          swatchHex: rrStatusSwatches[stName] || "",
        })),
        value: card.status,
        onChange: async (v) => {
          card.status = v;
          await this.plugin.saveState();
          this.render();
        },
      });

      const provInfo = formatAuditPillInfo(card.provenanceStatus);
      head.createSpan({ cls: `el-cc-cell-pill ${provInfo.cls}`, text: `L4: ${provInfo.label}` });

      const delBtn = head.createEl("button", { cls: "el-btn el-btn-sm el-rr-remove-btn", text: "Remove" });
      delBtn.addEventListener("click", async () => {
        rb.cards = rb.cards.filter((x) => x.id !== card.id);
        await this.plugin.saveState();
        this.render();
      });

      // Critique & Response Split
      const split = cardEl.createDiv({ cls: "el-rebuttal-split" });
      const leftCol = split.createDiv({ cls: "el-rebuttal-col is-col-critique" });
      leftCol.createSpan({ cls: "el-field-label", text: "Reviewer Comment" });
      const critTa = leftCol.createEl("textarea", {
        cls: "el-rebuttal-ta",
        attr: { rows: "3", placeholder: "Verbatim reviewer critique..." },
      });
      critTa.value = card.critique || "";
      critTa.addEventListener("change", async () => {
        card.critique = critTa.value.trim();
        await this.plugin.saveState();
      });

      const rightCol = split.createDiv({ cls: "el-rebuttal-col is-col-response" });
      rightCol.createSpan({ cls: "el-field-label", text: "Author Point-by-Point Response" });
      const respTa = rightCol.createEl("textarea", {
        cls: "el-rebuttal-ta",
        attr: { rows: "3", placeholder: "Draft response with [@citekey, p. X] grounding..." },
      });
      respTa.value = card.response || "";
      respTa.addEventListener("change", async () => {
        card.response = respTa.value.trim();
        const refreshed = core.normalizeRebuttalCard(card);
        card.citekeys = refreshed.citekeys;
        await this.plugin.saveState();
      });

      // Before / After Verbatim Revision Split
      const diffSplit = cardEl.createDiv({ cls: "el-rebuttal-split" });
      const befCol = diffSplit.createDiv({ cls: "el-rebuttal-col is-col-before" });
      befCol.createSpan({ cls: "el-field-label", text: "Original Manuscript Excerpt (Before)" });
      const befTa = befCol.createEl("textarea", {
        cls: "el-rebuttal-ta is-compact",
        attr: { rows: "2", placeholder: "Optional original passage..." },
      });
      befTa.value = card.beforeExcerpt || "";
      befTa.addEventListener("change", async () => {
        card.beforeExcerpt = befTa.value.trim();
        await this.plugin.saveState();
      });

      const aftCol = diffSplit.createDiv({ cls: "el-rebuttal-col is-col-after" });
      aftCol.createSpan({ cls: "el-field-label", text: "Revised Manuscript Passage (After)" });
      const aftTa = aftCol.createEl("textarea", {
        cls: "el-rebuttal-ta is-compact",
        attr: { rows: "2", placeholder: "Revised text added to manuscript..." },
      });
      aftTa.value = card.afterExcerpt || "";
      aftTa.addEventListener("change", async () => {
        card.afterExcerpt = aftTa.value.trim();
        const refreshed = core.normalizeRebuttalCard(card);
        card.citekeys = refreshed.citekeys;
        await this.plugin.saveState();
      });

      // Searchable Vault Evidence Grounding Drawer (replaces raw 60-item <select>)
      const evBar = cardEl.createDiv({ cls: "el-rebuttal-ev-bar" });
      const isPickerOpen = this.ui.openEvidencePickerCardId === card.id;
      if (availItems.length) {
        const pickTrigger = evBar.createEl("button", {
          type: "button",
          cls: `el-btn el-btn-sm${isPickerOpen ? " is-primary" : " is-cyan-outline"}`,
          text: isPickerOpen ? "▾ Close Vault Evidence Picker" : `🔎 Pull Vault Evidence (${availItems.length} cards)…`,
        });
        pickTrigger.addEventListener("click", () => {
          this.ui.openEvidencePickerCardId = isPickerOpen ? null : card.id;
          this.ui.evidencePickerQuery = "";
          this.render();
        });
      }
      const keysWrap = evBar.createDiv({ cls: "el-rebuttal-citekeys" });
      if (card.citekeys && card.citekeys.length) {
        for (const k of card.citekeys) {
          keysWrap.createSpan({ cls: "el-cc-cell-pill is-ok", text: `@${k}` });
        }
      } else {
        keysWrap.createSpan({ cls: "el-hint", text: "No @citekeys attached yet" });
      }
      if (isPickerOpen && availItems.length) {
        const pickerDrawer = cardEl.createDiv({ cls: "el-ev-picker-drawer" });
        const qInp = pickerDrawer.createEl("input", {
          cls: "el-cc-search-input",
          attr: { type: "search", placeholder: "Search vault quotes, Dialectical Pairs, @citekeys, or labs…", value: this.ui.evidencePickerQuery || "" },
        });
        const listHost = pickerDrawer.createDiv({ cls: "el-ev-picker-list" });
        const slots = this.plugin.getActiveSlots();
        const drawEvList = () => {
          listHost.empty();
          const q = (this.ui.evidencePickerQuery || "").trim().toLowerCase();
          const matches = availItems.filter((it) => {
            if (!q) return true;
            return `${it.citekey} ${it.text} ${it.counterText || ""} ${it.workTitle || ""} ${it.lab || ""}`.toLowerCase().includes(q);
          }).slice(0, 32);
          if (!matches.length) {
            listHost.createDiv({ cls: "el-hint", text: "No vault evidence cards match search." });
            return;
          }
          for (const chosen of matches) {
            const row = listHost.createEl("button", { type: "button", cls: "el-ev-picker-row" });
            const sm = slots.find((s) => Number(s.num) === Number(chosen.slot));
            if (sm) createDotSpan(row, sm.hex, "is-xs");
            row.createSpan({ cls: "el-row-cite", text: `@${chosen.citekey}${chosen.page ? `, p. ${chosen.page}` : ""}` });
            row.createSpan({ cls: "el-row-snippet", text: String(chosen.text || "").slice(0, 96) + (String(chosen.text || "").length > 96 ? "…" : "") });
            row.createSpan({ cls: "el-tag-chip", text: "+ Ground" });
            row.addEventListener("click", async () => {
              const citeTag = chosen.page ? `[@${chosen.citekey}, p. ${chosen.page}]` : `[@${chosen.citekey}]`;
              const snippet = chosen.kind === "dialectical-pair" && chosen.counterText
                ? ` "${chosen.text}" ${citeTag}; cf. "${chosen.counterText}" [@${chosen.counterCitekey || chosen.citekey}${chosen.counterPage ? `, p. ${chosen.counterPage}` : ""}].`
                : ` "${chosen.text}" ${citeTag}.`;
              card.response = `${(card.response || "").trim()}${snippet}`.trim();
              card.citekeys = [...new Set([...(card.citekeys || []), chosen.citekey, ...(chosen.counterCitekey ? [chosen.counterCitekey] : [])])];
              if (chosen.auditStatus === "pass" && card.provenanceStatus === "unaudited") card.provenanceStatus = "pass";
              this.ui.openEvidencePickerCardId = null;
              await this.plugin.saveState();
              this.render();
            });
          }
        };
        qInp.addEventListener("input", () => {
          this.ui.evidencePickerQuery = qInp.value;
          drawEvList();
        });
        drawEvList();
      }
    }
  }
}

// ── Plugin Settings Tab (Obsidian 1.13+ getSettingDefinitions) ───────────────

class EvidenceLoomSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  renderTab() {
    this.display();
  }

  getElementForDefinition(def) {
    if (!def || !this.containerEl) return null;
    const id = String(def.id || "").trim();
    if (id) {
      const byId = Array.from(this.containerEl.querySelectorAll(".setting-item[data-setting-id]"));
      const exactId = byId.find((el) => el.dataset && el.dataset.settingId === id);
      if (exactId) return exactId;
    }
    const want = String(def.name || "").trim().toLowerCase();
    if (!want) return null;
    const items = Array.from(this.containerEl.querySelectorAll(".setting-item"));
    let partial = null;
    for (const item of items) {
      const nameEl = item.querySelector(".setting-item-name");
      const txt = String((nameEl && nameEl.textContent) || "").trim().toLowerCase();
      if (!txt) continue;
      if (txt === want) return item;
      if (!partial && (txt.includes(want) || want.includes(txt))) partial = item;
    }
    return partial;
  }

  getSettingDefinitions() {
    return [
      { id: "literatureFolder", name: "Literature notes folder", desc: "Vault folder scanned for Literature Notes and Constellation synthesis cards.", type: "text" },
      { id: "outputFolder", name: "Manuscript export folder", desc: "Vault folder where compiled manuscripts and companion .bib files are saved (indexed automatically in Command Center Assets and the Share Kit Cart).", type: "text" },
      { id: "defaultStyle", name: "Default CSL citation style", desc: "APA 7th, Chicago (Author-Date), MLA 9th, or IEEE.", type: "dropdown" },
      { id: "includeWordComments", name: "Native Word margin comments", desc: "Convert Obsidian %% ... %% comments into native word/comments.xml margin comments.", type: "toggle" },
      { id: "zoteroFieldCodes", name: "Zotero Word Field Codes", desc: "Embed live Zotero citation fields inside .docx exports so Zotero's Word add-in can refresh bibliography styles automatically.", type: "toggle" },
      { id: "requireProvenanceGate", name: "Require gate check before export", desc: "Pause export when Layer 4 or local tct_audit detects blocking issues (explicit override allowed).", type: "toggle" },
      { id: "minGateScore", name: "Minimum gate score", desc: "Minimum Layer 4 audit score (0-100) before export requires override.", type: "slider" },
      { id: "embedAuditMetadata", name: "Embed audit metadata", desc: "Attach gate status, score, and override justification to exported manuscripts.", type: "toggle" },
      { id: "commentAuthor", name: "Word comment author", desc: "Author name stored on generated Word margin comments.", type: "text" },
      { id: "themeMode", name: "Workspace theme", desc: "Follow Obsidian theme (default), OLED near-black (#05070a), or Light mode.", type: "dropdown" },
    ];
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    const settingsTheme = getEffectiveUiTheme(this.plugin, containerEl);
    const uhead = renderUnifiedHeader(containerEl, this.app, {
      variant: "modal",
      extraClass: "el-settings-brand",
      tone: "loom",
      stageId: "l35",
      bentoSvg: core.renderLoomLogoBentoSVG(settingsTheme),
      title: "Evidence Loom",
      subtitle: "Manuscript outliner, provenance export gate, Word/BibTeX/LaTeX compiler & rebuttal studio",
      rightClass: "el-settings-brand-right",
    });
    const brandRight = uhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(brandRight, this.app, {
        sourcePluginId: "evidence-loom",
        sourcePluginName: "Evidence Loom Settings",
      });
    }
    if (typeof appendSuiteDoctorButton === "function") {
      appendSuiteDoctorButton(brandRight, this.app, {
        compact: true,
        sourcePluginId: "evidence-loom",
        sourcePluginName: "Evidence Loom Settings",
      });
    }
    const settingsGuideBtn = brandRight.createEl("button", {
      type: "button",
      cls: "aa-guide-icon-btn is-compact",
      attr: { "aria-label": "Open 60-Second Evidence Loom Manuscript & Provenance Gate Guide" },
    });
    mountGuideQuestionIcon(settingsGuideBtn, 13);
    setObsTip(settingsGuideBtn, "Open 60-Second Evidence Loom Manuscript & Provenance Gate Guide");
    settingsGuideBtn.addEventListener("click", () => {
      this.plugin.openModalInWindow(new EvidenceLoomQuickGuideModal(this.app, this.plugin), settingsGuideBtn);
    });
    appendElAporiaAtelierMark(brandRight, "Evidence Loom Settings", settingsTheme, false);

    const s = this.plugin.settings;
    const save = () => this.plugin.saveState();
    const tagSetting = (settingObj, id) => {
      if (settingObj && settingObj.settingEl) {
        if (settingObj.settingEl.dataset) settingObj.settingEl.dataset.settingId = id;
        else if (typeof settingObj.settingEl.setAttribute === "function") settingObj.settingEl.setAttribute("data-setting-id", id);
      }
      return settingObj;
    };

    new Setting(containerEl).setName("Sources & Export Paths").setHeading();
    tagSetting(
      new Setting(containerEl)
        .setName("Literature notes folder")
        .setDesc("Folder scanned for Literature Notes, Dialectical Pairs, and Constellation bridges (empty = whole vault).")
        .addText((t) => t.setPlaceholder("_Literature_Notes").setValue(s.literatureFolder).onChange(async (v) => { s.literatureFolder = v.trim(); await save(); })),
      "literatureFolder"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Manuscript export folder")
        .setDesc("Vault folder where compiled manuscripts and companion .bib files are saved (indexed automatically in Command Center Assets and the Share Kit Cart).")
        .addText((t) => t.setPlaceholder("_Manuscripts").setValue(s.outputFolder).onChange(async (v) => { s.outputFolder = v.trim(); await save(); })),
      "outputFolder"
    );

    new Setting(containerEl).setName("Pure-JS Compiler").setHeading();
    tagSetting(
      replaceSettingDropdownWithAvionicsSelect(
        new Setting(containerEl)
          .setName("Default CSL citation style")
          .setDesc("Pure-JS formatter style (zero external Pandoc required)."),
        (d) =>
          d
            .addOption("apa7", "APA 7th")
            .addOption("chicago", "Chicago (Author-Date)")
            .addOption("mla9", "MLA 9th")
            .addOption("ieee", "IEEE")
            .setValue(s.defaultStyle)
            .onChange(async (v) => { s.defaultStyle = v; await save(); }),
        { app: this.app }
      ),
      "defaultStyle"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Native Word margin comments")
        .setDesc("Turn Obsidian %% ... %% comments into Word margin comments (word/comments.xml).")
        .addToggle((t) => t.setValue(s.includeWordComments).onChange(async (v) => { s.includeWordComments = v; await save(); })),
      "includeWordComments"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Zotero Word Field Codes")
        .setDesc("Embed live Zotero citation fields inside .docx exports so Zotero's Word add-in can refresh bibliography styles automatically.")
        .addToggle((t) => t.setValue(s.zoteroFieldCodes).onChange(async (v) => { s.zoteroFieldCodes = v; await save(); })),
      "zoteroFieldCodes"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Word comment author")
        .setDesc("Display name written into Word margin comment metadata.")
        .addText((t) => t.setValue(s.commentAuthor).onChange(async (v) => { s.commentAuthor = v.trim() || "Evidence Loom"; await save(); })),
      "commentAuthor"
    );

    new Setting(containerEl).setName("Pre-Submission Provenance Gate").setHeading();
    tagSetting(
      new Setting(containerEl)
        .setName("Require gate check before export")
        .setDesc("Prompt for explicit override justification when retracted sources, unverified quotes, or low scores appear.")
        .addToggle((t) => t.setValue(s.requireProvenanceGate).onChange(async (v) => { s.requireProvenanceGate = v; await save(); })),
      "requireProvenanceGate"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Minimum gate score")
        .setDesc("Minimum Layer 4 provenance score (0-100) to pass without override.")
        .addSlider((sl) => sl.setLimits(0, 100, 5).setValue(s.minGateScore).setDynamicTooltip().onChange(async (v) => { s.minGateScore = v; await save(); })),
      "minGateScore"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Embed audit metadata")
        .setDesc("Attach Provenance Gate status, score, and override note to exported files.")
        .addToggle((t) => t.setValue(s.embedAuditMetadata).onChange(async (v) => { s.embedAuditMetadata = v; await save(); })),
      "embedAuditMetadata"
    );

    new Setting(containerEl).setName("Appearance").setHeading();
    tagSetting(
      replaceSettingDropdownWithAvionicsSelect(
        new Setting(containerEl)
          .setName("Workspace theme")
          .setDesc("Follow Obsidian theme (default), OLED near-black (#05070a), or Light mode."),
        (d) =>
          d
            .addOption("oled", "OLED Dark (#05070a)")
            .addOption("light", "Light")
            .addOption("follow", "Follow Obsidian theme")
            .setValue(s.themeMode)
            .onChange(async (v) => { s.themeMode = v; await save(); this.plugin.refreshViews(); }),
        { app: this.app }
      ),
      "themeMode"
    );
  }
}

// ── Plugin Entrypoint ────────────────────────────────────────────────────────

class EvidenceLoomPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.state = {
      outline: core.createOutlineState(),
      items: [],
      evidenceById: new Map(),
      lastAudit: null,
      lastGate: null,
      overrideAuditLog: [],
      rebuttal: { manuscriptTitle: "", journalName: "", cards: [] },
    };
    this._irbStoreCache = null;
    this._irbStoreError = null;
    this._irbStoreLoaded = false;
    await this.loadState();
    if (typeof installSuiteMultiWindowMenuGuard === "function") {
      installSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "evidence-loom");
    }
    await this.refreshVaultIrbStore({ throwOnError: false });
    if (typeof this.registerEvent === "function" && this.app && this.app.vault && typeof this.app.vault.on === "function") {
      const watchIrb = (file, oldPath) => {
        const p = (file && file.path) || "";
        if ((p && irbCore.isIrbKeyPath(p)) || (oldPath && irbCore.isIrbKeyPath(oldPath))) {
          void this.refreshVaultIrbStore({ throwOnError: false });
        }
      };
      this.registerEvent(this.app.vault.on("create", (f) => watchIrb(f)));
      this.registerEvent(this.app.vault.on("modify", (f) => watchIrb(f)));
      this.registerEvent(this.app.vault.on("delete", (f) => watchIrb(f)));
      this.registerEvent(this.app.vault.on("rename", (f, oldPath) => watchIrb(f, oldPath)));
    }

    this.registerView(VIEW_TYPE_EVIDENCE_LOOM, (leaf) => new EvidenceLoomView(leaf, this));
    this.addRibbonIcon("layers", "Open Evidence Loom", () => this.activateView());
    this.addSettingTab(new EvidenceLoomSettingTab(this.app, this));

    this.addCommand({
      id: "open-evidence-loom",
      name: "Open manuscript workspace",
      callback: () => this.activateView(),
    });
    this.addCommand({
      id: "harvest-vault-evidence",
      name: "Harvest literature notes and synthesis bridges",
      callback: () => this.harvestVaultEvidence(),
    });
    this.addCommand({
      id: "run-provenance-gate",
      name: "Run pre-submission provenance gate",
      callback: () => this.runProvenanceGate({ switchToGateTab: true }),
    });
    this.addCommand({
      id: "export-manuscript-docx",
      name: "Gate & export manuscript as .docx",
      callback: () => this.runGatedExport("docx"),
    });
    this.addCommand({
      id: "compile-active-note-docx",
      name: "Compile active Markdown note to Word (.docx)",
      callback: () => this.compileActiveMarkdownNote("docx"),
    });
    this.addCommand({
      id: "compile-active-note-tex",
      name: "Compile active Markdown note to LaTeX (.tex + .bib)",
      callback: () => this.compileActiveMarkdownNote("tex"),
    });
    this.addCommand({
      id: "compile-active-note-typst",
      name: "Compile active Markdown note to Typst (.typ + .bib)",
      callback: () => this.compileActiveMarkdownNote("typ"),
    });
    this.addCommand({
      id: "import-advisor-docx-comments",
      name: "Import advisor Word (.docx) margin comments into Markdown",
      callback: () => this.openModalInWindow(new AdvisorCommentImportModal(this.app, this)),
    });
    this.addCommand({
      id: "open-quick-guide",
      name: "Open quick guide",
      callback: () => this.openModalInWindow(new EvidenceLoomQuickGuideModal(this.app, this)),
    });
    this.addCommand({
      id: "load-demo-workspace",
      name: "Load synthetic demo workspace",
      callback: () => this.loadDemoWorkspace(),
    });
    this.addCommand({
      id: "open-rebuttal-studio",
      name: "Open peer-review R&R rebuttal studio",
      callback: async () => {
        this.settings.activeTab = "rebuttal";
        await this.saveState();
        await this.activateView();
        this.refreshViews();
      },
    });

    this.registerWithSuiteRegistry();
  }

  onunload() {
    if (typeof dismissActiveWorkspaceMenu === "function") {
      try { dismissActiveWorkspaceMenu(null, this.app); } catch (_) {}
    }
    if (typeof teardownFloatingSuiteDocks === "function") {
      try { teardownFloatingSuiteDocks(this.app); } catch (_) {}
    }
    if (typeof teardownSuiteWorkspaceHistoryIfEmpty === "function") {
      try { teardownSuiteWorkspaceHistoryIfEmpty(this.app); } catch (_) {}
    }
    if (typeof teardownSuiteMultiWindowMenuGuard === "function") {
      try { teardownSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "evidence-loom"); } catch (_) {}
    }
    this.unregisterFromSuiteRegistry();
  }

  async loadState() {
    try {
      const saved = (await this.loadData()) || {};
      if (saved.settings && typeof saved.settings === "object") {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, saved.settings);
      }
      if (saved.outline && Array.isArray(saved.outline.sections)) {
        this.state.outline = core.createOutlineState(saved.outline);
      }
      if (Array.isArray(saved.items)) {
        this.state.items = saved.items.map(core.normalizeEvidenceItem);
        this.rebuildEvidenceMap();
      }
      if (Array.isArray(saved.overrideAuditLog)) {
        this.state.overrideAuditLog = saved.overrideAuditLog.slice(-50);
      }
      if (saved.rebuttal && typeof saved.rebuttal === "object") {
        this.state.rebuttal = {
          manuscriptTitle: String(saved.rebuttal.manuscriptTitle || ""),
          journalName: String(saved.rebuttal.journalName || ""),
          cards: Array.isArray(saved.rebuttal.cards)
            ? saved.rebuttal.cards.map((c, i) => core.normalizeRebuttalCard(c, i))
            : [],
        };
      }
    } catch (e) {
      console.debug("[evidence-loom] loadState fallback", e);
    }
  }

  async saveState() {
    try {
      await this.saveData({
        settings: this.settings,
        outline: this.state.outline,
        items: this.state.items,
        overrideAuditLog: this.state.overrideAuditLog.slice(-50),
        rebuttal: this.state.rebuttal || { manuscriptTitle: "", journalName: "", cards: [] },
      });
    } catch (e) {
      console.debug("[evidence-loom] saveState failed", e);
    }
  }

  openModalInWindow(modal, sourceEl) {
    if (typeof openModalInHostDoc === "function") {
      return openModalInHostDoc(modal, sourceEl);
    }
    const doc = getDoc(sourceEl);
    const win = getWin(sourceEl);
    try {
      if (win && typeof win.focus === "function") win.focus();
    } catch (_) {}
    modal.open();
    try {
      if (doc && modal.containerEl && modal.containerEl.ownerDocument !== doc && doc.body) {
        doc.body.appendChild(modal.containerEl);
      }
    } catch (_) {}
    return modal;
  }

  ensureRebuttalState() {
    if (!this.state.rebuttal || typeof this.state.rebuttal !== "object") {
      this.state.rebuttal = { manuscriptTitle: "", journalName: "", cards: [] };
    }
    if (!Array.isArray(this.state.rebuttal.cards)) this.state.rebuttal.cards = [];
    return this.state.rebuttal;
  }

  async refreshVaultIrbStore({ throwOnError = false } = {}) {
    const vault = this.app && this.app.vault;
    const keyPath = normalizePath(irbCore.IRB_KEY_PATH || "_IRB_Key_Local_Only/pseudonyms.json");
    if (!vault) {
      this._irbStoreCache = null;
      this._irbStoreError = null;
      this._irbStoreLoaded = true;
      return null;
    }
    const rawAbstract = typeof vault.getAbstractFileByPath === "function"
      ? vault.getAbstractFileByPath(keyPath)
      : null;
    const keyFile =
      rawAbstract && typeof rawAbstract === "object" && (rawAbstract instanceof TFile || typeof rawAbstract.path === "string")
        ? rawAbstract
        : null;
    const adapter = vault.adapter;
    let existsViaAdapter = false;
    if (!keyFile && adapter && typeof adapter.exists === "function") {
      try {
        existsViaAdapter = Boolean(await adapter.exists(keyPath));
      } catch (err) {
        const failErr = new Error(
          `IRB Pseudonym Shield fail-closed: could not inspect ${keyPath} (${err && err.message ? err.message : String(err)}). Export blocked.`
        );
        this._irbStoreCache = null;
        this._irbStoreError = failErr;
        this._irbStoreLoaded = true;
        if (throwOnError) throw failErr;
        return null;
      }
    }
    if (!keyFile && !existsViaAdapter) {
      this._irbStoreCache = null;
      this._irbStoreError = null;
      this._irbStoreLoaded = true;
      return null;
    }

    let rawText = "";
    try {
      if (keyFile && typeof vault.read === "function") {
        rawText = await vault.read(keyFile);
      } else if (adapter && typeof adapter.read === "function") {
        rawText = await adapter.read(keyPath);
      } else {
        throw new Error("Vault reader unavailable for IRB key file.");
      }
    } catch (err) {
      const failErr = new Error(
        `IRB Pseudonym Shield fail-closed: ${keyPath} exists but could not be read (${err && err.message ? err.message : String(err)}). Export blocked.`
      );
      this._irbStoreCache = null;
      this._irbStoreError = failErr;
      this._irbStoreLoaded = true;
      if (throwOnError) throw failErr;
      return null;
    }

    let parsed;
    try {
      parsed = JSON.parse(String(rawText || ""));
    } catch (err) {
      const failErr = new Error(
        `IRB Pseudonym Shield fail-closed: ${keyPath} contains corrupt JSON (${err && err.message ? err.message : String(err)}). Export blocked.`
      );
      this._irbStoreCache = null;
      this._irbStoreError = failErr;
      this._irbStoreLoaded = true;
      if (throwOnError) throw failErr;
      return null;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || (parsed.entries !== undefined && !Array.isArray(parsed.entries))) {
      const failErr = new Error(
        `IRB Pseudonym Shield fail-closed: ${keyPath} has an invalid schema (expected JSON object with entries array). Export blocked.`
      );
      this._irbStoreCache = null;
      this._irbStoreError = failErr;
      this._irbStoreLoaded = true;
      if (throwOnError) throw failErr;
      return null;
    }

    this._irbStoreCache = irbCore.normalizePseudonymStore(parsed);
    this._irbStoreError = null;
    this._irbStoreLoaded = true;
    return this._irbStoreCache;
  }

  scrubTextForIrb(str) {
    if (this._irbStoreError) throw this._irbStoreError;
    if (typeof str !== "string" || !str) return { text: str, replacements: 0, scrubbed: false };
    let out = str;
    let replacements = 0;
    // Direct fail-closed vault key scrub FIRST (immune to stale registry cache — B2-W2-FA-04)
    if (this._irbStoreCache && this._irbStoreCache.enabled !== false && Array.isArray(this._irbStoreCache.entries) && this._irbStoreCache.entries.length > 0) {
      const localRes = irbCore.scrubTextWithShield(out, this._irbStoreCache);
      if (localRes && typeof localRes.text === "string") {
        out = localRes.text;
        replacements += Number(localRes.replacements) || 0;
      }
    }
    const g = typeof window !== "undefined" ? window : globalThis;
    const reg = g && g.__researcherSuiteRegistry;
    if (reg && typeof reg.scrubIrbText === "function") {
      try {
        const res = reg.scrubIrbText(out);
        if (!res || typeof res.text !== "string") {
          throw new Error("Registry IRB scrubber returned invalid output.");
        }
        out = res.text;
        replacements += Number(res.replacements) || 0;
      } catch (err) {
        throw new Error(
          `IRB Pseudonym Shield fail-closed: ${err && err.message ? err.message : String(err)}. Export blocked.`
        );
      }
    }
    return {
      text: out,
      replacements,
      scrubbed: replacements > 0,
    };
  }

  async scrubTextForIrbAsync(str) {
    await this.refreshVaultIrbStore({ throwOnError: true });
    return this.scrubTextForIrb(str);
  }

  async verifyRebuttalCitations() {
    const rb = this.ensureRebuttalState();
    const byKey = new Map();
    for (const it of this.state.items || []) {
      if (it && it.citekey) byKey.set(String(it.citekey).toLowerCase(), it);
    }
    let passCount = 0;
    let flaggedCount = 0;
    for (const card of rb.cards) {
      const norm = core.normalizeRebuttalCard(card);
      card.citekeys = norm.citekeys;
      if (!card.citekeys.length) {
        card.provenanceStatus = "unaudited";
        continue;
      }
      let anyRetracted = false;
      let anyWarn = false;
      let allPass = true;
      for (const k of card.citekeys) {
        const hit = byKey.get(String(k).toLowerCase());
        const st = hit ? core.normalizeAuditStatus(hit.auditStatus) : "unaudited";
        if (st === "retracted") anyRetracted = true;
        else if (st === "concern" || st === "warn" || st === "preprint-upgraded") anyWarn = true;
        if (st !== "pass") allPass = false;
      }
      if (anyRetracted) {
        card.provenanceStatus = "retracted";
        flaggedCount++;
      } else if (anyWarn) {
        card.provenanceStatus = "warn";
        flaggedCount++;
      } else if (allPass) {
        card.provenanceStatus = "pass";
        if (card.status === "drafted") card.status = "verified";
        passCount++;
      } else {
        card.provenanceStatus = "unaudited";
      }
    }
    await this.saveState();
    new Notice(`R&R Citation Check: ${passCount} verified · ${flaggedCount} flagged across ${rb.cards.length} card(s).`);
  }

  async exportRebuttalPacket(format) {
    const rb = this.ensureRebuttalState();
    if (!rb.cards.length) {
      new Notice("Add or import at least one reviewer critique card before exporting.");
      return null;
    }
    try {
      await this.refreshVaultIrbStore({ throwOnError: true });
    } catch (err) {
      new Notice(err && err.message ? err.message : String(err), 8000);
      throw err;
    }
    let irbTotal = 0;
    const sc = (s) => {
      const r = this.scrubTextForIrb(s);
      irbTotal += r.replacements || 0;
      return r.text;
    };
    const scrubbedCards = rb.cards.map((c, i) =>
      core.normalizeRebuttalCard(
        Object.assign({}, c, {
          reviewer: sc(c.reviewer),
          sectionRef: sc(c.sectionRef),
          manuscriptDiff: sc(c.manuscriptDiff),
          critique: sc(c.critique),
          response: sc(c.response),
          beforeExcerpt: sc(c.beforeExcerpt),
          afterExcerpt: sc(c.afterExcerpt),
        }),
        i
      )
    );
    const scrubbedItems = (this.state.items || []).map((v) =>
      v && typeof v === "object"
        ? Object.assign({}, v, {
            title: sc(v.title),
            author: sc(v.author),
            sourceTitle: sc(v.sourceTitle),
            commentAuthor: sc(v.commentAuthor),
            text: sc(v.text),
            counterText: sc(v.counterText),
            gloss: sc(v.gloss),
            comment: sc(v.comment),
          })
        : v
    );
    const title = sc(rb.manuscriptTitle || this.state.outline.heading || "Manuscript");
    const journal = sc(rb.journalName || "");
    const style = this.settings.defaultStyle || "apa7";
    const slug = `${sanitizeFileSlug(title).slice(0, 42).replace(/-+$/, "")}-response-to-reviewers`;
    const outDir = await this.ensureFolder(this.settings.outputFolder || "_Manuscripts");
    const fmt = String(format || "docx").toLowerCase();

    if (fmt === "docx") {
      const compiled = core.compileRebuttalDocx(scrubbedCards, {
        manuscriptTitle: title,
        journalName: journal,
        style,
        items: scrubbedItems,
      });
      const file = await this.writeVaultBinary(`${outDir}/${slug}.docx`, compiled.bytes);
      new Notice(`Exported R&R Rebuttal: ${file.path} (${compiled.stats.total} cards${irbTotal ? `, ${irbTotal} IRB-scrubbed` : ""})`);
      return file;
    }
    const compiled = core.compileRebuttalMarkdown(scrubbedCards, {
      manuscriptTitle: title,
      journalName: journal,
      style,
      items: scrubbedItems,
    });
    const file = await this.writeVaultText(`${outDir}/${slug}.md`, compiled.markdown);
    new Notice(`Exported R&R Rebuttal: ${file.path} (${compiled.stats.total} cards${irbTotal ? `, ${irbTotal} IRB-scrubbed` : ""})`);
    return file;
  }

  rebuildEvidenceMap() {
    const map = new Map();
    for (const it of this.state.items) {
      if (it && it.id) map.set(it.id, it);
    }
    this.state.evidenceById = map;
  }

  // ── Researcher Suite Registry Integration ──────────────────────────────────

  getSuiteRegistry() {
    const g = typeof window !== "undefined" ? window : globalThis;
    if (!g) return null;
    if (!g.__researcherSuiteRegistry || typeof g.__researcherSuiteRegistry.registerPlugin !== "function") {
      const plugins = new Map();
      g.__researcherSuiteRegistry = {
        version: "1.0",
        plugins,
        registerPlugin(spec) {
          if (!spec || !spec.id) return null;
          plugins.set(String(spec.id), spec);
          return spec;
        },
        unregisterPlugin(id) {
          return plugins.delete(String(id || ""));
        },
        getPlugin(id) {
          return plugins.get(String(id || "")) || null;
        },
        listPlugins() {
          return [...plugins.values()];
        },
      };
    }
    return g.__researcherSuiteRegistry;
  }

  getChronicleLevelReport(opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const isDemo = Boolean(this.state && this.state.isDemoMode);
    const secs = Array.isArray(this.state && this.state.outline && this.state.outline.sections)
      ? this.state.outline.sections.length
      : 0;
    const cards = Array.isArray(this.state && this.state.items) ? this.state.items.length : 0;
    const assigned = typeof this.getAssignedItems === "function" ? this.getAssignedItems().length : 0;
    const rebuttalCards = Array.isArray(this.state && this.state.rebuttal && this.state.rebuttal.cards)
      ? this.state.rebuttal.cards.length
      : 0;
    const hasActivity = (cards > 0 || assigned > 0 || rebuttalCards > 0) && !(o.autoSnapshot && isDemo);
    const citekeys = hasActivity && !isDemo
      ? [...new Set((this.state.items || []).map((it) => it && it.citekey).filter(Boolean))].slice(0, 300)
      : [];
    return {
      levelCode: "L3.5",
      hasRun: hasActivity,
      runAt: hasActivity ? new Date().toISOString() : "",
      pluginId: "evidence-loom",
      pluginName: "Evidence Loom",
      platform: "obsidian",
      headline: hasActivity
        ? `${secs} manuscript sections · ${cards} evidence cards (${assigned} woven)${rebuttalCards > 0 ? ` · ${rebuttalCards} R&R cards` : ""}${isDemo ? " (Demo Workspace)" : ""}`
        : "No Evidence Loom draft sections or cards staged yet",
      metrics: hasActivity
        ? {
            manuscriptSections: secs,
            evidenceCards: cards,
            assignedCards: assigned,
            rebuttalCards,
          }
        : {},
      rehydration: citekeys.length ? { citekeys } : {},
    };
  }

  registerWithSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.registerPlugin !== "function") return;
    try {
      reg.registerPlugin({
        id: "evidence-loom",
        name: "Evidence Loom",
        layer: 3.5,
        version: (this.manifest && this.manifest.version) || "1.4.6",
        getHealth: () => ({
          id: "evidence-loom",
          active: true,
          version: (this.manifest && this.manifest.version) || "1.4.6",
          items: this.state.items.length,
          sections: this.state.outline.sections.length,
          assigned: this.getAssignedItems().length,
          lastGateStatus: this.state.lastGate ? this.state.lastGate.status : null,
          lastGateScore: this.state.lastGate ? this.state.lastGate.score : null,
        }),
        getAssetFolders: () => [this.settings.outputFolder || "_Manuscripts"],
        getChronicleLevelReport: (opts) => this.getChronicleLevelReport(opts),
        compileManuscript: (format, opts) => this.compileCurrentManuscript(format, opts),
        computeMeters: (opts) =>
          core.computeEpistemicMeters(this.getAssignedItems(), Object.assign({
            outline: this.state.outline,
            evidenceById: this.state.evidenceById,
            slots: this.getActiveSlots(),
          }, opts || {})),
        getActions: () => [
          { label: "Open Evidence Loom", tooltip: "Open Layer 3.5 manuscript workspace", run: () => this.activateView() },
          { label: "Run Provenance Gate", tooltip: "Run Layer 4 pre-submission audit", run: () => this.runProvenanceGate({ switchToGateTab: true }) },
          { label: "Export .docx", tooltip: "Compile submission-ready Word document", run: () => this.runGatedExport("docx") },
        ],
      });
    } catch (_) {
      // Non-fatal if another plugin provides a locked registry.
    }
  }

  unregisterFromSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.unregisterPlugin !== "function") return;
    try {
      reg.unregisterPlugin("evidence-loom");
    } catch (_) {}
  }

  getZoteroDeskApi() {
    const reg = this.getSuiteRegistry();
    const fromReg = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("taxonomy-zotero-sync") : null;
    if (fromReg && Number(fromReg.apiVersion) >= 1) return fromReg;
    const fromApp = this.app && this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["taxonomy-zotero-sync"];
    const direct = fromApp && fromApp.api ? fromApp.api : null;
    return direct && Number(direct.apiVersion) >= 1 ? direct : null;
  }

  async openEvidenceItemPdf(item, opts = {}) {
    if (!item) return false;
    const api = this.getZoteroDeskApi();
    if (!api || typeof api.openPdfInReaderTab !== "function") {
      new Notice("Zotero Desk (Layer 0) is not active.");
      return false;
    }
    const paneMode = opts && opts.newWindow ? "window" : "split-right";
    const ok = await api.openPdfInReaderTab({
      itemKey: item.zoteroItemKey || undefined,
      citekey: item.citekey || undefined,
      page: parseInt(String(item.page || ""), 10) || 1,
    }, paneMode);
    if (!ok) {
      new Notice(`No linked PDF found in Zotero Desk for @${item.citekey || item.zoteroItemKey || "item"}.`);
    }
    return Boolean(ok);
  }

  getSuiteConnections() {
    const reg = this.getSuiteRegistry();
    const getP = (id) => (reg && typeof reg.getPlugin === "function" ? reg.getPlugin(id) : null);
    const prov = getP("citation-provenance");
    return {
      zoteroDesk: Boolean(this.getZoteroDeskApi()),
      notetaker: Boolean(getP("taxonomy-notetaker")),
      constellation: Boolean(getP("taxonomy-constellation")),
      provenance: Boolean(prov),
      provenanceHasFolder: Boolean(prov && typeof prov.auditFolderDrafts === "function"),
    };
  }

  getActiveSlots() {
    const reg = this.getSuiteRegistry();
    if (reg && typeof reg.getPlugin === "function") {
      for (const id of ["taxonomy-notetaker", "taxonomy-constellation"]) {
        const p = reg.getPlugin(id);
        if (p && typeof p.getPalette === "function") {
          try {
            const pal = p.getPalette();
            const arr = Array.isArray(pal) ? pal : pal && Array.isArray(pal.slots) ? pal.slots : null;
            if (arr && arr.length) {
              return arr
                .filter((s) => s && Number(s.num) >= 1 && Number(s.num) <= 9)
                .map((s) => ({
                  num: Number(s.num),
                  id: s.id || String(s.num),
                  hex: s.hex || "#fb923c",
                  name: s.name || `Slot ${s.num}`,
                  label: s.label || "",
                  dot: "\u25CF",
                }));
            }
          } catch (_) {}
        }
      }
    }
    return core.DEFAULT_TAXONOMY_SLOTS;
  }

  getAssignedItems() {
    const seen = new Set();
    const out = [];
    for (const sec of this.state.outline.sections) {
      for (const id of sec.itemIds || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const it = this.state.evidenceById.get(id);
        if (it) out.push(it);
      }
    }
    return out;
  }

  isCommandCenterInstalled() {
    const plugins = this.app && this.app.plugins && this.app.plugins.plugins;
    return Boolean(plugins && plugins["taxonomy-pdf-triage"]);
  }

  async openCommandCenter(tab = "objectives") {
    const plugins = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    const tpt = plugins["taxonomy-pdf-triage"];
    if (tpt && typeof tpt.activateCommandCenterView === "function") {
      return await tpt.activateCommandCenterView(tab);
    }
    if (this.app && this.app.commands && typeof this.app.commands.executeCommandById === "function") {
      const ok = this.app.commands.executeCommandById("taxonomy-pdf-triage:open-command-center");
      if (ok) return true;
    }
    new Notice("Install or update Taxonomy Triage (v1.13.0+) to open the Aporia Atelier Command Center.");
    return null;
  }

  async activateView(sourceEl = null) {
    const sourceDoc = getDoc(sourceEl);
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_EVIDENCE_LOOM)[0];
    const wasExisting = Boolean(leaf);
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      if (!leaf) return null;
      await leaf.setViewState({ type: VIEW_TYPE_EVIDENCE_LOOM, active: true });
    }
    await workspace.revealLeaf(leaf);
    if (wasExisting) {
      focusRevealedElLeaf(leaf, sourceDoc, "Evidence Loom");
    }
    return leaf.view;
  }

  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_EVIDENCE_LOOM)) {
      if (leaf.view instanceof EvidenceLoomView) leaf.view.render();
    }
  }

  // ── Vault Harvesting & Demo Workspace ──────────────────────────────────────

  async harvestVaultEvidence() {
    const rawFolders = String(this.settings.literatureFolder || "")
      .split(",")
      .map((s) => normalizePath(s.trim()).replace(/^\/+|\/+$/g, ""))
      .filter(Boolean);
    const isDefaultSingle = rawFolders.length === 1 && rawFolders[0] === "_Literature_Notes";
    const files = this.app.vault.getMarkdownFiles().filter((f) => {
      if (!rawFolders.length) return true;
      if (rawFolders.some((fld) => f.path.startsWith(fld + "/"))) return true;
      if (isDefaultSingle && f.path.startsWith("05_Full_Suite_Stress_Corpus/")) return true;
      return false;
    });
    const mc = this.app.metadataCache;
    const reg = this.getSuiteRegistry();
    const prov = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("citation-provenance") : null;
    const constell = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("taxonomy-constellation") : null;
    const deskApi = this.getZoteroDeskApi();

    const harvested = [];
    const seenIds = new Set();

    for (const file of files) {
      try {
        const text = await this.app.vault.cachedRead(file);
        const cache = mc && typeof mc.getFileCache === "function" ? mc.getFileCache(file) : null;
        const fm = (cache && cache.frontmatter) || {};
        const parsed = core.extractEvidenceFromMarkdown(text, { sourcePath: file.path, frontmatter: fm });
        for (const it of parsed.items) {
          if (prov && typeof prov.getItemIntegrityStatus === "function" && it.doi) {
            try {
              const liveStatus = prov.getItemIntegrityStatus(it.doi);
              if (liveStatus) it.auditStatus = core.normalizeAuditStatus(liveStatus);
            } catch (_) {}
          }
          if (deskApi && typeof deskApi.getItemByCitekey === "function" && it.citekey && (!it.zoteroItemKey || !it.year || !it.workTitle)) {
            try {
              const zItem = deskApi.getItemByCitekey(it.citekey);
              if (zItem) {
                if (!it.zoteroItemKey && zItem.key) it.zoteroItemKey = zItem.key;
                if (!it.year && zItem.year) it.year = zItem.year;
                if (!it.workTitle && zItem.title) it.workTitle = zItem.title;
              }
            } catch (_) {}
          }
          if (!seenIds.has(it.id)) {
            seenIds.add(it.id);
            harvested.push(it);
          }
        }
        // Pull Constellation bridge neighbors when Layer 3 is connected
        if (constell && typeof constell.getEgoNeighbors === "function") {
          try {
            const neighbors = constell.getEgoNeighbors(file.path, { limit: 3 });
            if (Array.isArray(neighbors)) {
              for (const n of neighbors) {
                if (!n || (n.kind !== "swanson-abc" && n.kind !== "gap-resolved" && n.kind !== "contradicts")) continue;
                const bId = `bridge-${core.normalizeCitekey(n.citekey || file.basename)}-${core.normalizeCitekey(n.key || "x")}`;
                if (seenIds.has(bId)) continue;
                seenIds.add(bId);
                harvested.push(
                  core.normalizeEvidenceItem({
                    id: bId,
                    kind: n.kind === "contradicts" ? "dialectical-pair" : "constellation-bridge",
                    citekey: fm.citationKey || fm.citekey || file.basename,
                    counterCitekey: n.citekey || "",
                    page: n.pageActive || "",
                    counterPage: n.pageNeighbor || "",
                    text: n.quoteActive || n.summary || n.title,
                    counterText: n.kind === "contradicts" ? n.quoteNeighbor || "" : "",
                    pivot: n.pivot || n.edgeType || "",
                    stance: n.kind === "contradicts" ? "contrasting" : "neutral",
                    slot: n.kind === "contradicts" ? 2 : 7,
                    sourcePath: file.path,
                  })
                );
              }
            }
          } catch (_) {}
        }
      } catch (e) {
        console.debug("[evidence-loom] skipped file", file.path, e);
      }
    }

    this.state.isDemoMode = false;
    this._preDemoSnapshot = null;
    this.state.items = harvested;
    this.rebuildEvidenceMap();
    await this.saveState();
    await this.activateView();
    this.refreshViews();
    new Notice(`Evidence Loom harvested ${harvested.length} evidence card(s) from ${files.length} note(s).`);
  }

  isDemoActive() {
    if (this.state && this.state.isDemoMode) return true;
    const items = this.state && Array.isArray(this.state.items) ? this.state.items : [];
    return items.length > 0 && items.every((it) => it && /^demo-\d+$/.test(String(it.id || "")));
  }

  async loadDemoWorkspace() {
    if (!this.isDemoActive() && !this._preDemoSnapshot) {
      this._preDemoSnapshot = {
        items: JSON.parse(JSON.stringify(this.state.items || [])),
        outline: JSON.parse(JSON.stringify(this.state.outline || null)),
        lastGate: this.state.lastGate ? JSON.parse(JSON.stringify(this.state.lastGate)) : null,
        lastAudit: this.state.lastAudit ? JSON.parse(JSON.stringify(this.state.lastAudit)) : null,
      };
    }
    const demo = core.buildDemoWorkspace();
    this.state.isDemoMode = true;
    this.state.items = demo.items;
    this.state.outline = demo.outline;
    this.state.lastGate = null;
    this.state.lastAudit = null;
    this.rebuildEvidenceMap();
    await this.saveState();
    await this.activateView();
    this.refreshViews();
    new Notice("Loaded synthetic Evidence Loom demo workspace (12 cards, §2.1-§2.5) — click Clear Demo when done.");
  }

  async clearDemoWorkspace() {
    if (this._preDemoSnapshot) {
      this.state.items = this._preDemoSnapshot.items || [];
      this.state.outline = this._preDemoSnapshot.outline || core.createOutlineState();
      this.state.lastGate = this._preDemoSnapshot.lastGate || null;
      this.state.lastAudit = this._preDemoSnapshot.lastAudit || null;
      this._preDemoSnapshot = null;
    } else {
      this.state.items = [];
      this.state.outline = core.createOutlineState();
      this.state.lastGate = null;
      this.state.lastAudit = null;
    }
    if (this.state && this.state.rebuttal && Array.isArray(this.state.rebuttal.cards)) {
      const hadSampleRr = this.state.rebuttal.cards.some((c) => c && /^rr-sample-/.test(String(c.id || "")));
      if (hadSampleRr) {
        this.state.rebuttal.cards = this.state.rebuttal.cards.filter((c) => c && !/^rr-sample-/.test(String(c.id || "")));
        if (this.state.rebuttal.journalName === "Journal of Empirical Synthesis (Revision 1)") {
          this.state.rebuttal.journalName = "";
        }
        if (
          !this.state.rebuttal.cards.length &&
          (this.state.rebuttal.manuscriptTitle === "Synthetic Study Manuscript" ||
            this.state.rebuttal.manuscriptTitle === "From Coded Literature Notes to Submission-Ready Manuscripts")
        ) {
          this.state.rebuttal.manuscriptTitle = "";
        }
      }
    }
    this.state.isDemoMode = false;
    this.rebuildEvidenceMap();
    await this.saveState();
    this.refreshViews();
    new Notice("Cleared Evidence Loom demo workspace.");
  }

  // ── Compilation & Export (Mobile-Safe Vault API) ───────────────────────────

  scrubOutlineForIrb(outline, evidenceById) {
    if (this._irbStoreError) throw this._irbStoreError;
    const g = typeof window !== "undefined" ? window : globalThis;
    const reg = g && g.__researcherSuiteRegistry;
    const hasReg = Boolean(reg && typeof reg.scrubIrbText === "function");
    const hasLocal = Boolean(
      this._irbStoreCache &&
        this._irbStoreCache.enabled !== false &&
        Array.isArray(this._irbStoreCache.entries) &&
        this._irbStoreCache.entries.length > 0
    );
    if (!hasReg && !hasLocal) {
      return { outline, evidenceById, irbCount: 0 };
    }
    let irbCount = 0;
    const scrub = (s) => {
      if (typeof s !== "string" || !s) return s;
      const r = this.scrubTextForIrb(s);
      if (r && r.replacements) irbCount += r.replacements;
      return r ? r.text : s;
    };
    const nextOutline = Object.assign({}, outline, {
      heading: scrub(outline && outline.heading),
      authors: scrub(outline && outline.authors),
      sections: Array.isArray(outline && outline.sections)
        ? outline.sections.map((sec) =>
            Object.assign({}, sec, {
              heading: scrub(sec.heading),
              description: scrub(sec.description),
              prose: scrub(sec.prose),
            })
          )
        : [],
    });
    const nextEv = new Map();
    const entries = evidenceById instanceof Map ? [...evidenceById.entries()] : Object.entries(evidenceById || {});
    for (const [k, v] of entries) {
      nextEv.set(
        k,
        v && typeof v === "object"
          ? Object.assign({}, v, {
              title: scrub(v.title),
              author: scrub(v.author),
              sourceTitle: scrub(v.sourceTitle),
              commentAuthor: scrub(v.commentAuthor),
              text: scrub(v.text),
              counterText: scrub(v.counterText),
              gloss: scrub(v.gloss),
              comment: scrub(v.comment),
            })
          : v
      );
    }
    return { outline: nextOutline, evidenceById: nextEv, irbCount };
  }

  compileCurrentManuscript(format, opts) {
    const o = opts || {};
    const fmt = String(format || "docx").toLowerCase();
    const style = o.style || this.settings.defaultStyle || "apa7";
    const rawOverride = o.overrideReason || "";
    const safeOverride = rawOverride ? (this.scrubTextForIrb(rawOverride).text || "") : "";
    const safeCommentAuthor = this.scrubTextForIrb(this.settings.commentAuthor || "Evidence Loom").text || "Evidence Loom";
    const auditMetadata =
      o.auditMetadata !== undefined
        ? o.auditMetadata
        : this.settings.embedAuditMetadata && this.state.lastGate
        ? {
            status: this.state.lastGate.status,
            score: this.state.lastGate.score,
            overrideReason: safeOverride,
          }
        : null;
    const scrubbed = this.scrubOutlineForIrb(this.state.outline, this.state.evidenceById);
    const input = { outline: scrubbed.outline, evidenceById: scrubbed.evidenceById };

    if (fmt === "docx") {
      return core.compileDocx(input, {
        style,
        includeComments: this.settings.includeWordComments,
        zoteroFieldCodes: this.settings.zoteroFieldCodes,
        commentAuthor: safeCommentAuthor,
        auditMetadata,
      });
    }
    if (fmt === "tex") return core.compileLatex(input, { style, auditMetadata });
    if (fmt === "qmd") return core.compileQuarto(input, { style, auditMetadata });
    if (fmt === "typ") return core.compileTypst(input, { style, auditMetadata });
    return core.compileCleanMarkdown(input, {
      style,
      includeFrontmatter: true,
      includeReferences: true,
      auditMetadata,
    });
  }

  buildTextPreview(format) {
    const fmt = String(format || "docx").toLowerCase();
    const compiled = this.compileCurrentManuscript(fmt);
    if (fmt === "docx") {
      const entries = core.parseZipEntries(compiled.bytes);
      const header = `OOXML .docx Package (${compiled.bytes.length} bytes, ${entries.length} entries, ${compiled.stats.comments} Word comment(s), ${compiled.stats.citations} citation(s))\nFiles: ${entries.map((e) => e.name).join(", ")}\n\n`;
      const scrubbed = this.scrubOutlineForIrb(this.state.outline, this.state.evidenceById);
      const mdPreview = core.compileCleanMarkdown(
        { outline: scrubbed.outline, evidenceById: scrubbed.evidenceById },
        { style: this.settings.defaultStyle || "apa7", includeFrontmatter: false, includeReferences: true }
      );
      return header + mdPreview.markdown;
    }
    if (fmt === "tex") return `${compiled.tex}\n% --- Companion references.bib ---\n${compiled.bib}`;
    if (fmt === "qmd") return `${compiled.qmd}\n<!-- Companion references.bib -->\n${compiled.bib}`;
    if (fmt === "typ") return `${compiled.typ}\n// --- Companion references.bib ---\n${compiled.bib}`;
    return compiled.markdown;
  }

  getCompiledStats(format) {
    const fmt = String(format || "docx").toLowerCase();
    const c = this.compileCurrentManuscript(fmt);
    if (fmt === "docx") {
      return `${c.stats.paragraphs} paras · ${c.stats.comments} Word comments · ${c.stats.citations} cites · ${c.stats.references} refs · ${c.stats.byteLength} B`;
    }
    if (fmt === "md" && c.stats) {
      return `${c.stats.citations} cites · ${c.stats.references} refs · ${c.stats.comments} comments stripped`;
    }
    if (c.stats) {
      return `${c.stats.citations} cites · ${c.stats.references} refs · ${c.stats.comments} comments`;
    }
    return `${this.getAssignedItems().length} assigned cards`;
  }

  async ensureFolder(folderPath) {
    const clean = normalizePath(String(folderPath || "")).replace(/^\/+|\/+$/g, "");
    if (!clean) return "";
    const parts = clean.split("/");
    let cur = "";
    for (const part of parts) {
      cur = cur ? `${cur}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(cur)) {
        await this.app.vault.createFolder(cur);
      }
    }
    return clean;
  }

  async writeVaultText(relPath, content) {
    const norm = normalizePath(relPath);
    const dir = norm.includes("/") ? norm.slice(0, norm.lastIndexOf("/")) : "";
    if (dir) await this.ensureFolder(dir);
    const existing = this.app.vault.getAbstractFileByPath(norm);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, content);
      return existing;
    }
    return await this.app.vault.create(norm, content);
  }

  async writeVaultBinary(relPath, uint8Bytes) {
    const norm = normalizePath(relPath);
    const dir = norm.includes("/") ? norm.slice(0, norm.lastIndexOf("/")) : "";
    if (dir) await this.ensureFolder(dir);
    const copyBuf = uint8Bytes.buffer.slice(uint8Bytes.byteOffset, uint8Bytes.byteOffset + uint8Bytes.byteLength);
    const existing = this.app.vault.getAbstractFileByPath(norm);
    if (existing instanceof TFile) {
      await this.app.vault.modifyBinary(existing, copyBuf);
      return existing;
    }
    return await this.app.vault.createBinary(norm, copyBuf);
  }

  // ── Pre-Submission Provenance Gate ─────────────────────────────────────────

  async runProvenanceGate(opts) {
    const o = opts || {};
    const reg = this.getSuiteRegistry();
    const prov = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("citation-provenance") : null;
    const directProv =
      this.app &&
      this.app.plugins &&
      typeof this.app.plugins.getPlugin === "function"
        ? this.app.plugins.getPlugin("citation-provenance")
        : null;
    const auditFn =
      prov && typeof prov.auditActiveDraft === "function"
        ? (f) => prov.auditActiveDraft(f)
        : directProv && typeof directProv.auditActiveDraft === "function"
        ? (f) => directProv.auditActiveDraft(f)
        : directProv && typeof directProv.runAudit === "function"
        ? (f) => directProv.runAudit(f)
        : null;
    const histFn =
      prov && typeof prov.getLastAuditForFile === "function"
        ? (p) => prov.getLastAuditForFile(p)
        : directProv && directProv.auditHistory && typeof directProv.auditHistory.get === "function"
        ? (p) => directProv.auditHistory.get(p) || null
        : null;
    const assignedItems = this.getAssignedItems();
    let auditResult = null;
    let layer4Connected = false;

    if (auditFn) {
      layer4Connected = true;
      try {
        const stagingMd = core.emitOutlineMarkdown(this.state.outline, this.state.evidenceById, {
          style: this.settings.defaultStyle,
          includeComments: true,
          includeReferences: true,
        });
        const stageDir = await this.ensureFolder(this.settings.stagingFolder || "_Manuscripts/_Loom_Staging");
        const stagePath = normalizePath(`${stageDir}/loom-staging-draft.md`);
        const stageFile = await this.writeVaultText(stagePath, stagingMd);
        auditResult = await auditFn(stageFile);
        if (!auditResult && histFn) {
          const hist = histFn(stageFile.path);
          if (hist && hist.audit) {
            auditResult = Object.assign({}, hist.audit, { shield: hist.shield || null });
          }
        }
      } catch (e) {
        console.debug("[evidence-loom] Layer 4 auditActiveDraft warning", e);
      }
    }

    const gate = core.evaluateProvenanceGate(auditResult, assignedItems, {
      minGateScore: this.settings.minGateScore,
      layer4Connected,
    });
    this.state.lastAudit = auditResult;
    this.state.lastGate = gate;

    if (o.switchToGateTab) {
      this.settings.activeTab = "gate";
      await this.saveState();
      await this.activateView();
    }
    this.refreshViews();
    new Notice(`Provenance Gate: ${gate.status.toUpperCase()}${gate.score != null ? ` (${gate.score}/100)` : ""}`);
    return gate;
  }

  async runFolderProvenanceGate() {
    const reg = this.getSuiteRegistry();
    const prov = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("citation-provenance") : null;
    if (!prov || typeof prov.auditFolderDrafts !== "function") {
      new Notice("Layer 4 auditFolderDrafts is unavailable.");
      return null;
    }
    try {
      const folder = normalizePath(this.settings.outputFolder || "_Manuscripts");
      const auditResult = await prov.auditFolderDrafts(folder);
      const gate = core.evaluateProvenanceGate(auditResult, this.getAssignedItems(), {
        minGateScore: this.settings.minGateScore,
        layer4Connected: true,
      });
      this.state.lastAudit = auditResult;
      this.state.lastGate = gate;
      this.refreshViews();
      new Notice(`Folder Provenance Gate: ${gate.status.toUpperCase()}`);
      return gate;
    } catch (e) {
      console.debug("[evidence-loom] auditFolderDrafts failed", e);
      new Notice("Folder audit failed. See developer console.");
      return null;
    }
  }

  async stagePathsInShareKit(paths, { openShareStudio = false } = {}) {
    const clean = (Array.isArray(paths) ? paths : [paths]).map((p) => normalizePath(String(p || "").trim())).filter(Boolean);
    if (!clean.length) return false;
    const g = typeof window !== "undefined" ? window : globalThis;
    const reg = g && g.__researcherSuiteRegistry;
    const stager =
      (reg && typeof reg.stageAssetsInShareKit === "function" && reg.stageAssetsInShareKit) ||
      (reg && typeof reg.getPlugin === "function" && reg.getPlugin("taxonomy-pdf-triage")?.stageAssetsInShareKit) ||
      null;
    if (typeof stager === "function") {
      await stager(clean, { openShareStudio, sourceLabel: "Evidence Loom" });
      return true;
    }
    if (typeof stageUniversalShareKitAssets === "function") {
      const uRes = await stageUniversalShareKitAssets(this.app, clean, {
        openDrawer: openShareStudio,
        sourceLabel: "Evidence Loom",
        stageId: "l3.5",
      });
      return Boolean(uRes && uRes.ok);
    }
    new Notice(`Saved to ${clean[0]} and ready for Colleague Share Kit staging.`);
    return false;
  }

  async stageExportsInShareKit() {
    const outPrefix = `${normalizePath(this.settings.outputFolder || "_Manuscripts")}/`.toLowerCase();
    const stagingPrefix = `${normalizePath(this.settings.stagingFolder || "_Manuscripts/_Loom_Staging")}/`.toLowerCase();
    const existing = this.app.vault
      .getFiles()
      .filter((f) => {
        const p = String((f && f.path) || "");
        const low = p.toLowerCase();
        if (!low.startsWith(outPrefix)) return false;
        if (/\/_archive\//i.test(p)) return false;
        if (/(?:^|\/)_loom_staging(?:\/|$)/i.test(p)) return false;
        if (stagingPrefix && low.startsWith(stagingPrefix)) return false;
        return true;
      });
    if (existing.length > 0) {
      return await this.stagePathsInShareKit(existing.map((f) => f.path));
    }
    const f = await this.runGatedExport("docx");
    if (f && f.path) return await this.stagePathsInShareKit([f.path]);
    return false;
  }

  async runGatedExport(format) {
    const fmt = String(format || "docx").toLowerCase();
    try {
      await this.refreshVaultIrbStore({ throwOnError: true });
    } catch (err) {
      new Notice(err && err.message ? err.message : String(err), 8000);
      throw err;
    }
    let overrideReason = "";
    const gate = await this.runProvenanceGate({ switchToGateTab: false });

    if (this.settings.requireProvenanceGate && gate.status === "block") {
      const decision = await new Promise((resolve) => this.openModalInWindow(new ProvenanceOverrideModal(this.app, gate, fmt, resolve, this)));
      if (!decision || !decision.proceed) {
        new Notice("Export cancelled by Pre-Submission Provenance Gate.");
        return null;
      }
      overrideReason = decision.reason;
      const rec = core.createOverrideRecord({ reason: overrideReason, format: fmt, gate });
      this.state.overrideAuditLog.push(rec);
      console.warn("[evidence-loom] Provenance Gate override logged:", rec);
      await this.saveState();
      this.refreshViews();
    }

    const safeHeadingForSlug = this.scrubTextForIrb(this.state.outline.heading || "").text || this.state.outline.heading;
    const slug = sanitizeFileSlug(safeHeadingForSlug);
    const outDir = await this.ensureFolder(this.settings.outputFolder || "_Manuscripts");
    const compiled = this.compileCurrentManuscript(fmt, { overrideReason });

    if (fmt === "docx") {
      const file = await this.writeVaultBinary(`${outDir}/${slug}.docx`, compiled.bytes);
      new Notice(`Exported ${file.path} (${compiled.stats.comments} Word comment(s))`);
      return file;
    }
    if (fmt === "tex") {
      const f = await this.writeVaultText(`${outDir}/${slug}.tex`, compiled.tex);
      await this.writeVaultText(`${outDir}/references.bib`, compiled.bib);
      new Notice(`Exported ${f.path} + references.bib`);
      return f;
    }
    if (fmt === "qmd") {
      const f = await this.writeVaultText(`${outDir}/${slug}.qmd`, compiled.qmd);
      await this.writeVaultText(`${outDir}/references.bib`, compiled.bib);
      new Notice(`Exported ${f.path} + references.bib`);
      return f;
    }
    if (fmt === "typ") {
      const f = await this.writeVaultText(`${outDir}/${slug}.typ`, compiled.typ);
      await this.writeVaultText(`${outDir}/references.bib`, compiled.bib);
      new Notice(`Exported ${f.path} + references.bib`);
      return f;
    }
    const mdFile = await this.writeVaultText(`${outDir}/${slug}.md`, compiled.markdown);
    new Notice(`Exported ${mdFile.path}`);
    return mdFile;
  }

  async compileActiveMarkdownNote(format = "docx") {
    const fmt = String(format || "docx").toLowerCase();
    let targetFile = this.app.workspace.getActiveFile();
    if (!targetFile || targetFile.extension !== "md") {
      const mdLeaves = this.app.workspace.getLeavesOfType("markdown");
      for (const l of mdLeaves) {
        if (l.view && l.view.file && l.view.file.extension === "md") {
          targetFile = l.view.file;
          break;
        }
      }
    }
    if (!targetFile || targetFile.extension !== "md") {
      new Notice("Open or focus a Markdown (.md) note to compile.");
      return null;
    }
    let rawMd;
    try {
      rawMd = (await this.scrubTextForIrbAsync(await this.app.vault.read(targetFile))).text;
    } catch (err) {
      new Notice(err && err.message ? err.message : String(err), 8000);
      throw err;
    }
    if (!this.state.items.length) {
      try { await this.harvestVaultEvidence(); } catch (_) {}
    }
    const style = this.settings.defaultStyle || "apa7";
    const scStr = (v) => (typeof v === "string" && v ? (this.scrubTextForIrb(v).text || v) : v);
    const safeHeading = scStr(targetFile.basename) || "manuscript";
    const slug = sanitizeFileSlug(safeHeading);
    const safeCommentAuthor = scStr(this.settings.commentAuthor || "Evidence Loom") || "Evidence Loom";
    const scrubbedItems = (this.state.items || []).map((v) =>
      v && typeof v === "object"
        ? Object.assign({}, v, {
            title: scStr(v.title),
            author: scStr(v.author),
            sourceTitle: scStr(v.sourceTitle),
            commentAuthor: scStr(v.commentAuthor),
            text: scStr(v.text),
            counterText: scStr(v.counterText),
            gloss: scStr(v.gloss),
            comment: scStr(v.comment),
          })
        : v
    );
    const outDir = await this.ensureFolder(this.settings.outputFolder || "_Manuscripts");
    const input = { markdown: rawMd, items: scrubbedItems, heading: safeHeading };

    if (fmt === "docx") {
      const compiled = core.compileDocx(input, {
        style,
        includeComments: this.settings.includeWordComments,
        zoteroFieldCodes: this.settings.zoteroFieldCodes,
        commentAuthor: safeCommentAuthor,
      });
      const out = await this.writeVaultBinary(`${outDir}/${slug}.docx`, compiled.bytes);
      new Notice(`Compiled ${targetFile.basename} → ${out.path} (${compiled.stats.comments} Word comment(s), ${compiled.stats.citations} citation(s)).`);
      return out;
    }
    if (fmt === "tex") {
      const compiled = core.compileLatex(input, { style });
      const out = await this.writeVaultText(`${outDir}/${slug}.tex`, compiled.tex);
      await this.writeVaultText(`${outDir}/${slug}.bib`, compiled.bib);
      new Notice(`Compiled ${targetFile.basename} → ${out.path} + ${slug}.bib`);
      return out;
    }
    if (fmt === "qmd") {
      const compiled = core.compileQuarto(input, { style });
      const out = await this.writeVaultText(`${outDir}/${slug}.qmd`, compiled.qmd);
      await this.writeVaultText(`${outDir}/${slug}.bib`, compiled.bib);
      new Notice(`Compiled ${targetFile.basename} → ${out.path} + ${slug}.bib`);
      return out;
    }
    if (fmt === "typ") {
      const compiled = core.compileTypst(input, { style });
      const out = await this.writeVaultText(`${outDir}/${slug}.typ`, compiled.typ);
      await this.writeVaultText(`${outDir}/${slug}.bib`, compiled.bib);
      new Notice(`Compiled ${targetFile.basename} → ${out.path} + ${slug}.bib`);
      return out;
    }
    const compiled = core.compileCleanMarkdown(input, { style, includeFrontmatter: false, includeReferences: true });
    const out = await this.writeVaultText(`${outDir}/${slug}-clean.md`, compiled.markdown);
    new Notice(`Compiled ${targetFile.basename} → ${out.path}`);
    return out;
  }

  async downloadExport(format, sourceEl) {
    const fmt = String(format || "docx").toLowerCase();
    try {
      await this.refreshVaultIrbStore({ throwOnError: true });
    } catch (err) {
      new Notice(err && err.message ? err.message : String(err), 8000);
      throw err;
    }
    const compiled = this.compileCurrentManuscript(fmt);
    const slug = sanitizeFileSlug(this.scrubTextForIrb(this.state.outline.heading || "").text || this.state.outline.heading);
    const doc = getDoc(sourceEl || null);
    const win = getWin(sourceEl || null);
    if (!doc || !win || typeof Blob === "undefined" || !win.URL || typeof win.URL.createObjectURL !== "function") {
      new Notice("Browser download unavailable; use Export to Vault.");
      return;
    }
    let blob;
    let filename;
    if (fmt === "docx") {
      blob = new Blob([compiled.bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
      filename = `${slug}.docx`;
    } else if (fmt === "tex") {
      blob = new Blob([compiled.tex], { type: "text/plain;charset=utf-8" });
      filename = `${slug}.tex`;
    } else if (fmt === "qmd") {
      blob = new Blob([compiled.qmd], { type: "text/markdown;charset=utf-8" });
      filename = `${slug}.qmd`;
    } else if (fmt === "typ") {
      blob = new Blob([compiled.typ], { type: "text/plain;charset=utf-8" });
      filename = `${slug}.typ`;
    } else {
      blob = new Blob([compiled.markdown], { type: "text/markdown;charset=utf-8" });
      filename = `${slug}.md`;
    }
    const url = win.URL.createObjectURL(blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => win.URL.revokeObjectURL(url), 1500);
    new Notice(`Downloaded ${filename}`);
  }
}

module.exports = EvidenceLoomPlugin;
module.exports.default = EvidenceLoomPlugin;
