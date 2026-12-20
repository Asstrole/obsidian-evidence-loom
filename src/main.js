"use strict";

const obsidian = require("obsidian");
const core = require("./core/loom-core.js");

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
    desc: "Run Citation Provenance Auditor checks prior to export, inspect blockers or retracted DOIs, and keep an explicit override audit trail.",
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

  const fgCircle = doc.createElementNS(SVG_NS, "circle");
  fgCircle.setAttribute("cx", "22");
  fgCircle.setAttribute("cy", "22");
  fgCircle.setAttribute("r", "18");
  const tone = score == null ? "is-neutral" : numeric >= 85 ? "is-ok" : numeric >= 60 ? "is-warn" : "is-bad";
  fgCircle.setAttribute("class", `el-ring-fg ${tone}`);
  fgCircle.setAttribute("stroke-dasharray", `${(circ * numeric) / 100} ${circ}`);
  fgCircle.setAttribute("transform", "rotate(-90 22 22)");
  svg.appendChild(fgCircle);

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

class ProvenanceOverrideModal extends Modal {
  constructor(app, gate, format, resolve) {
    super(app);
    this.gate = gate;
    this.format = format;
    this.resolve = resolve;
    this.answered = false;
    this.reason = "";
  }

  onOpen() {
    this.setTitle("Pre-Submission Provenance Gate Blocked Export");
    const box = this.contentEl;
    box.addClass("el-modal");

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

    new Setting(box)
      .addButton((b) =>
        b
          .setButtonText("Cancel export")
          .setCta()
          .onClick(() => this.finish({ proceed: false, reason: "" }))
      )
      .addButton((b) =>
        b
          .setButtonText("Override & export anyway")
          .setWarning()
          .onClick(() => {
            const val = reasonInput ? reasonInput.getValue().trim() : this.reason;
            this.finish({ proceed: true, reason: val || "Explicit user override (no reason provided)" });
          })
      );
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
  constructor(app, onSubmit) {
    super(app);
    this.onSubmit = onSubmit;
    this.code = "";
    this.heading = "";
    this.objectiveId = "";
    this.slotNum = "";
  }

  onOpen() {
    this.setTitle("Add Outline Section");
    const box = this.contentEl;
    box.addClass("el-modal");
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
      dragItemId: null,
      dragFromSectionId: null,
    };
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
    this.render();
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
    this.ensureActiveSelection();
    const root = this.contentEl;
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
    const header = root.createDiv({ cls: "el-header" });
    const brand = header.createDiv({ cls: "el-brand" });
    const logoHost = brand.createDiv({ cls: "el-logo-host" });
    appendSafeSvg(logoHost, core.renderLoomLogoBentoSVG(uiTheme));

    const brandCopy = brand.createDiv({ cls: "el-brand-copy" });
    const titleRow = brandCopy.createDiv({ cls: "el-brand-title-row" });
    titleRow.createSpan({ cls: "el-brand-name", text: "Evidence Loom" });
    titleRow.createSpan({ cls: "el-layer-pill", text: "Layer 3.5" });
    const suiteLine = brandCopy.createDiv({ cls: "el-suite-status-row" });
    const health = this.plugin.getSuiteConnections();
    this.renderSuiteDot(suiteLine, "L1", health.notetaker, "Taxonomy Note-Taker");
    this.renderSuiteDot(suiteLine, "L3", health.constellation, "Taxonomy Constellation");
    this.renderSuiteDot(suiteLine, "L4", health.provenance, "Citation Provenance Auditor");

    const actions = header.createDiv({ cls: "el-cc-btn-row" });
    this.mkActionBtn(actions, "folder-sync", "Harvest Vault", "Scan Literature Notes and Constellation bridges", () =>
      this.plugin.harvestVaultEvidence()
    );
    this.mkActionBtn(actions, "sparkles", "Load Demo", "Load synthetic zero-PII demo workspace", () =>
      this.plugin.loadDemoWorkspace()
    );
    this.mkActionBtn(actions, "shield-check", "Run Gate", "Invoke Layer 4 Pre-Submission Provenance Gate", () =>
      this.plugin.runProvenanceGate({ switchToGateTab: true })
    );
    this.mkActionBtn(
      actions,
      "file-output",
      "Export .docx",
      "Run gate and compile submission-ready .docx with Word margin comments",
      () => this.plugin.runGatedExport("docx"),
      true
    );
    const curPref = this.plugin.settings.themeMode || "follow";
    const themeBtn = actions.createEl("button", {
      cls: "el-btn el-btn-sm",
      text: curPref === "follow" ? "OLED" : curPref === "oled" ? "Light" : "Theme",
    });
    setObsTip(themeBtn, "Cycle Obsidian native theme, optional OLED (#05070a), and Light mode");
    themeBtn.addEventListener("click", async () => {
      this.plugin.settings.themeMode =
        curPref === "follow" ? "oled" : curPref === "oled" ? "light" : "follow";
      await this.plugin.saveState();
      this.render();
    });

    // ── Recessed Tab Tray ────────────────────────────────────────────────────
    const tabs = root.createDiv({ cls: "el-cc-tabs" });
    const assignedItems = this.plugin.getAssignedItems();
    const gate = this.plugin.state.lastGate;
    const tabDefs = [
      { id: "outline", label: `Outline Loom (${this.plugin.state.items.length})` },
      { id: "meters", label: `Evidence Meters (${assignedItems.length})` },
      { id: "compiler", label: "Compiler & Export" },
      { id: "gate", label: gate ? `Pre-Submission Gate (${gate.status.toUpperCase()})` : "Pre-Submission Gate" },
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
    btn.addEventListener("click", handler);
    return btn;
  }

  attachSplitResizer(resizerEl, splitEl, mode, onChange) {
    const doc = getDoc(resizerEl);
    if (!doc) return;
    resizerEl.addEventListener("pointerdown", (ev) => {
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
      const onUp = () => {
        resizerEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        onChange(null, true);
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
    });
  }

  // ── Tab 1: Outline Loom ────────────────────────────────────────────────────

  renderOutlineTab(body) {
    const st = this.plugin.state;
    const allItems = st.items;
    const slots = this.plugin.getActiveSlots();

    // Filter Bar: search + segmented filter pills with .is-zero counts
    const filterBar = body.createDiv({ cls: "el-cc-filter-bar" });
    const searchInp = filterBar.createEl("input", {
      cls: "el-cc-search-input",
      attr: { type: "search", placeholder: "Filter quotes, citekeys, labs, comments...", value: this.ui.search },
    });
    searchInp.addEventListener("input", () => {
      this.ui.search = searchInp.value;
      this.render();
    });

    const kindGroup = filterBar.createDiv({ cls: "el-cc-pill-group" });
    const kindDefs = [
      ["all", "All"],
      ["quote", "Quotes"],
      ["dialectical-pair", "Pairs"],
      ["constellation-bridge", "Bridges"],
      ["note-claim", "Claims"],
    ];
    for (const [val, label] of kindDefs) {
      const cnt = val === "all" ? allItems.length : allItems.filter((it) => it.kind === val).length;
      const p = kindGroup.createEl("button", {
        cls: `el-cc-pill${this.ui.kindFilter === val ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
        text: `${label} (${cnt})`,
      });
      p.addEventListener("click", () => {
        this.ui.kindFilter = val;
        this.render();
      });
    }

    const stanceGroup = filterBar.createDiv({ cls: "el-cc-pill-group" });
    for (const [val, label] of [
      ["all", "Any stance"],
      ["supporting", "Support"],
      ["contrasting", "Contrast"],
      ["methodological", "Method"],
      ["neutral", "Neutral"],
    ]) {
      const cnt = val === "all" ? allItems.length : allItems.filter((it) => it.stance === val).length;
      const p = stanceGroup.createEl("button", {
        cls: `el-cc-pill${this.ui.stanceFilter === val ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
        text: `${label} (${cnt})`,
      });
      p.addEventListener("click", () => {
        this.ui.stanceFilter = val;
        this.render();
      });
    }

    const slotGroup = filterBar.createDiv({ cls: "el-cc-pill-group" });
    const allSlotBtn = slotGroup.createEl("button", {
      cls: `el-cc-pill${this.ui.slotFilter === "all" ? " is-active" : ""}`,
      text: "All ●",
    });
    allSlotBtn.addEventListener("click", () => {
      this.ui.slotFilter = "all";
      this.render();
    });
    for (const s of slots) {
      const cnt = allItems.filter((it) => Number(it.slot) === Number(s.num)).length;
      const p = slotGroup.createEl("button", {
        cls: `el-cc-pill${String(this.ui.slotFilter) === String(s.num) ? " is-active" : ""}${cnt === 0 ? " is-zero" : ""}`,
      });
      createDotSpan(p, s.hex, "is-xs");
      p.createSpan({ text: `${s.num}:${cnt}` });
      setObsTip(p, `Slot ${s.num} (${s.name}): ${s.label}`);
      p.addEventListener("click", () => {
        this.ui.slotFilter = String(s.num);
        this.render();
      });
    }

    // Main Vertical Split: Left Evidence Cart | Resizer | Right Outline + Inspector Stack
    const filtered = this.getFilteredCartItems(allItems);
    const assignedSet = new Set();
    for (const sec of st.outline.sections) {
      for (const id of sec.itemIds || []) assignedSet.add(id);
    }

    const outerSplit = body.createDiv({ cls: "el-cc-split" });
    setCssVar(outerSplit, "--el-cart-pct", `${this.plugin.settings.cartSplitPct || 30}%`);

    if (!this.plugin.settings.cartOpen) {
      const rail = outerSplit.createDiv({ cls: "el-cc-collapsed-drawer" });
      const expBtn = rail.createEl("button", { cls: "el-cc-drawer-expand-btn", text: "\u25B6" });
      setObsTip(expBtn, "Expand Evidence Cart drawer");
      const vlabel = rail.createDiv({ cls: "el-cc-drawer-vlabel", text: `Evidence Cart (${filtered.length})` });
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
      cartHead.createSpan({ cls: "el-pane-title", text: `Evidence Cart (${filtered.length})` });
      const collapseBtn = cartHead.createEl("button", { cls: "el-btn el-btn-xs", text: "\u25C0" });
      setObsTip(collapseBtn, "Collapse Evidence Cart into slim rail");
      collapseBtn.addEventListener("click", async () => {
        this.plugin.settings.cartOpen = false;
        await this.plugin.saveState();
        this.render();
      });

      const cartList = cartPane.createDiv({ cls: "el-cart-list" });
      if (!filtered.length) {
        cartList.createDiv({
          cls: "el-empty-box",
          text: allItems.length ? "No cards match active filters." : "Click Harvest Vault or Load Demo to stage evidence cards.",
        });
      }
      for (const item of filtered) {
        this.renderEvidenceCartCard(cartList, item, assignedSet.has(item.id), slots);
      }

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
    const assignBtn = foot.createEl("button", {
      cls: `el-cc-cell-pill ${isAssigned ? "is-ok" : "is-missing"}`,
      text: isAssigned ? "Assigned" : "+ Assign",
    });
    setObsTip(assignBtn, `Assign card to active section`);
    assignBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const targetId = this.ui.selectedSectionId || (this.plugin.state.outline.sections[0] && this.plugin.state.outline.sections[0].id);
      if (!targetId) return;
      this.plugin.state.outline = core.assignEvidenceToSection(this.plugin.state.outline, item.id, targetId);
      await this.plugin.saveState();
      this.render();
    });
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
      new AddSectionModal(this.app, async (sec) => {
        st.outline = core.addSection(st.outline, sec);
        await this.plugin.saveState();
        this.render();
      }).open();
    });
  }

  renderOutlineSections(parent, slots) {
    const st = this.plugin.state;
    const wrap = parent.createDiv({ cls: "el-sections-wrap" });

    st.outline.sections.forEach((sec, secIdx) => {
      const isSelected = this.ui.selectedSectionId === sec.id;
      const box = wrap.createDiv({ cls: `el-section-card${isSelected ? " is-selected" : ""}` });
      box.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        box.addClass("is-drop-target");
      });
      box.addEventListener("dragleave", () => box.removeClass("is-drop-target"));
      box.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        box.removeClass("is-drop-target");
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
      const slotMeta = slots.find((s) => Number(s.num) === Number(sec.slotNum));
      if (slotMeta) createDotSpan(leftHead, slotMeta.hex, "is-sm");
      leftHead.createSpan({ cls: "el-section-code", text: sec.code || `§${secIdx + 1}` });
      leftHead.createSpan({ cls: "el-section-heading", text: sec.heading });
      if (sec.objectiveId) leftHead.createSpan({ cls: "el-tag-chip", text: sec.objectiveId });

      const rightHead = head.createDiv({ cls: "el-cc-btn-row" });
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
        attr: { rows: "2", placeholder: "Section framing prose (supports [[wikilinks]] stripped on export and %% margin comments %%)..." },
      });
      proseArea.value = sec.prose || "";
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
    headRow.createSpan({ cls: "el-hint", text: "Click any missing slot pill to jump to that section." });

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

    const stanceSel = field("Stance").createEl("select", { cls: "el-select" });
    for (const sVal of core.VALID_STANCES) {
      const opt = stanceSel.createEl("option", { text: sVal, attr: { value: sVal } });
      if (item.stance === sVal) opt.selected = true;
    }
    stanceSel.addEventListener("change", async () => {
      item.stance = stanceSel.value;
      await this.plugin.saveState();
      this.render();
    });

    const slotSel = field("Taxonomy Slot (1-9)").createEl("select", { cls: "el-select" });
    slotSel.createEl("option", { text: "None", attr: { value: "" } });
    for (const s of slots) {
      const opt = slotSel.createEl("option", { text: `${s.num} · ${s.name}`, attr: { value: String(s.num) } });
      if (Number(item.slot) === Number(s.num)) opt.selected = true;
    }
    slotSel.addEventListener("change", async () => {
      item.slot = slotSel.value ? Number(slotSel.value) : null;
      await this.plugin.saveState();
      this.render();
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

  renderMetersTab(body) {
    const st = this.plugin.state;
    const assignedItems = this.plugin.getAssignedItems();
    const slots = this.plugin.getActiveSlots();
    const m = core.computeEpistemicMeters(assignedItems, {
      outline: st.outline,
      evidenceById: st.evidenceById,
      slots,
      referenceYear: this.plugin.settings.referenceYear || undefined,
    });

    // Summary readiness banner
    const summaryCard = body.createDiv({ cls: "el-meter-hero" });
    createScoreRing(summaryCard, assignedItems.length ? m.readinessScore : null);
    const heroCopy = summaryCard.createDiv({ cls: "el-meter-hero-copy" });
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

    // 4 Meter Bento Cards
    const grid = body.createDiv({ cls: "el-meters-grid" });

    // Card 1: Author / Lab Diversity
    const cDiv = grid.createDiv({ cls: "el-meter-card" });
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
      r.createSpan({ cls: "el-bar-name", text: d.entity });
      const track = r.createDiv({ cls: "el-bar-track" });
      const fill = track.createDiv({ cls: "el-bar-fill" });
      setCssVar(fill, "--el-bar-pct", `${Math.max(4, Math.round(d.share * 100))}%`);
      r.createSpan({ cls: "el-bar-val", text: `${d.count}` });
    }

    // Card 2: Stance Ratio
    const cSt = grid.createDiv({ cls: "el-meter-card" });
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

    // Card 3: Recency Distribution
    const cRec = grid.createDiv({ cls: "el-meter-card" });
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

    // Card 4: Retraction Safety
    const cRet = grid.createDiv({ cls: "el-meter-card" });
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

  // ── Tab 3: Compiler & Export ───────────────────────────────────────────────

  renderCompilerTab(body) {
    const s = this.plugin.settings;
    const ctrlCard = body.createDiv({ cls: "el-compiler-controls" });

    const fmtRow = ctrlCard.createDiv({ cls: "el-ctrl-row" });
    fmtRow.createSpan({ cls: "el-field-label", text: "Format" });
    const fmtGroup = fmtRow.createDiv({ cls: "el-cc-pill-group" });
    for (const [id, label] of [
      ["docx", "Word (.docx)"],
      ["tex", "LaTeX (.tex + .bib)"],
      ["qmd", "Quarto (.qmd + .bib)"],
      ["typ", "Typst (.typ + .bib)"],
      ["md", "Clean Markdown (.md)"],
    ]) {
      const b = fmtGroup.createEl("button", {
        cls: `el-cc-pill${this.ui.exportFormat === id ? " is-active" : ""}`,
        text: label,
      });
      b.addEventListener("click", () => {
        this.ui.exportFormat = id;
        this.render();
      });
    }

    const styleRow = ctrlCard.createDiv({ cls: "el-ctrl-row" });
    styleRow.createSpan({ cls: "el-field-label", text: "CSL Style" });
    const styleGroup = styleRow.createDiv({ cls: "el-cc-pill-group" });
    for (const [id, label] of [
      ["apa7", "APA 7th"],
      ["chicago", "Chicago"],
      ["mla9", "MLA 9th"],
      ["ieee", "IEEE"],
    ]) {
      const b = styleGroup.createEl("button", {
        cls: `el-cc-pill${s.defaultStyle === id ? " is-active" : ""}`,
        text: label,
      });
      b.addEventListener("click", async () => {
        s.defaultStyle = id;
        await this.plugin.saveState();
        this.render();
      });
    }

    const optRow = ctrlCard.createDiv({ cls: "el-ctrl-row el-ctrl-wrap" });
    this.mkToggleChip(optRow, "Native Word comments (%%...%%)", s.includeWordComments, async (v) => {
      s.includeWordComments = v;
      await this.plugin.saveState();
    });
    this.mkToggleChip(optRow, "Zotero Word Field Codes", s.zoteroFieldCodes, async (v) => {
      s.zoteroFieldCodes = v;
      await this.plugin.saveState();
    });
    this.mkToggleChip(optRow, "Embed audit metadata", s.embedAuditMetadata, async (v) => {
      s.embedAuditMetadata = v;
      await this.plugin.saveState();
    });
    this.mkToggleChip(optRow, "Enforce Provenance Gate", s.requireProvenanceGate, async (v) => {
      s.requireProvenanceGate = v;
      await this.plugin.saveState();
    });

    const actRow = ctrlCard.createDiv({ cls: "el-cc-btn-row" });
    this.mkActionBtn(actRow, "file-output", `Gate & Export .${this.ui.exportFormat} to Vault`, "Run Provenance Gate and write output into vault", () =>
      this.plugin.runGatedExport(this.ui.exportFormat), true
    );
    this.mkActionBtn(actRow, "download", "Download Copy", "Download compiled manuscript through browser/OS", () =>
      this.plugin.downloadExport(this.ui.exportFormat)
    );
    this.mkActionBtn(actRow, "copy", "Copy Text Preview", "Copy compiled text representation to clipboard", async () => {
      const text = this.plugin.buildTextPreview(this.ui.exportFormat);
      const win = getWin(body);
      if (win && win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === "function") {
        await win.navigator.clipboard.writeText(text);
        new Notice("Copied compiled manuscript preview.");
      }
    });

    // Live Preview
    const previewCard = body.createDiv({ cls: "el-preview-card" });
    const stats = this.plugin.getCompiledStats(this.ui.exportFormat);
    const pHead = previewCard.createDiv({ cls: "el-pane-head" });
    pHead.createSpan({ cls: "el-pane-title", text: `Live Preview (${this.ui.exportFormat.toUpperCase()} · ${s.defaultStyle.toUpperCase()})` });
    pHead.createSpan({ cls: "el-hint", text: stats });
    const pre = previewCard.createEl("pre", { cls: "el-preview-pre" });
    pre.textContent = this.plugin.buildTextPreview(this.ui.exportFormat);
  }

  mkToggleChip(parent, label, active, onToggle) {
    const btn = parent.createEl("button", { cls: `el-cc-pill${active ? " is-active" : ""}` });
    btn.createSpan({ text: `${active ? "\u2713 " : ""}${label}` });
    btn.addEventListener("click", () => {
      onToggle(!active);
      this.render();
    });
  }

  // ── Tab 4: Pre-Submission Provenance Gate ──────────────────────────────────

  renderGateTab(body) {
    const health = this.plugin.getSuiteConnections();
    const gate = this.plugin.state.lastGate;
    const assignedItems = this.plugin.getAssignedItems();

    const statusBar = body.createDiv({ cls: "el-gate-hero" });
    createScoreRing(statusBar, gate ? gate.score : null);
    const copy = statusBar.createDiv({ cls: "el-meter-hero-copy" });
    copy.createEl("h4", {
      cls: "el-hero-title",
      text: gate
        ? `Provenance Gate Verdict: ${gate.status.toUpperCase()}`
        : "Pre-Submission Provenance Gate (Not Run Yet)",
    });
    copy.createDiv({
      cls: "el-hero-sub",
      text: health.provenance
        ? "Connected to Layer 4 (Citation Provenance Auditor). Checks live verbatim quotes, page locators, missing refs, and DOI shield."
        : "Layer 4 (Citation Provenance Auditor) not detected in suite registry. Gate will check local tct_audit metadata only.",
    });

    const actRow = body.createDiv({ cls: "el-cc-btn-row" });
    this.mkActionBtn(actRow, "shield-check", "Run Provenance Gate", "Audit staged outline via Layer 4", () =>
      this.plugin.runProvenanceGate({ switchToGateTab: false }), true
    );
    if (health.provenanceHasFolder) {
      this.mkActionBtn(actRow, "folder-search", "Audit Output Folder", "Call Layer 4 auditFolderDrafts on output folder", () =>
        this.plugin.runFolderProvenanceGate()
      );
    }

    // Findings sticky-header table
    const findingsWrap = body.createDiv({ cls: "el-cc-table-wrap" });
    const table = findingsWrap.createEl("table", { cls: "el-cc-table" });
    const thead = table.createEl("thead");
    const hr = thead.createEl("tr");
    hr.createEl("th", { text: "Severity" });
    hr.createEl("th", { text: "Finding" });
    hr.createEl("th", { text: "Count" });
    hr.createEl("th", { text: "Recommended Action" });
    const tbody = table.createEl("tbody");

    const previewGate = gate || core.evaluateProvenanceGate(null, assignedItems, {
      minGateScore: this.plugin.settings.minGateScore,
      layer4Connected: health.provenance,
    });
    if (!previewGate.findings.length) {
      const tr = tbody.createEl("tr");
      const td = tr.createEl("td", { attr: { colspan: "4" } });
      td.createSpan({ cls: "el-cc-cell-pill is-ok", text: "All checks clear — ready for submission export." });
    } else {
      for (const f of previewGate.findings) {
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
}

// ── Plugin Settings Tab (Obsidian 1.13+ getSettingDefinitions) ───────────────

class EvidenceLoomSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions() {
    return [
      { id: "literatureFolder", name: "Literature notes folder", desc: "Vault folder scanned for Literature Notes and Constellation synthesis cards.", type: "text" },
      { id: "outputFolder", name: "Manuscript export folder", desc: "Vault folder where compiled .docx, .tex, .qmd, .typ, and .md files are written.", type: "text" },
      { id: "defaultStyle", name: "Default CSL citation style", desc: "APA 7th, Chicago (Author-Date), MLA 9th, or IEEE.", type: "dropdown" },
      { id: "includeWordComments", name: "Native Word margin comments", desc: "Convert Obsidian %% ... %% comments into native word/comments.xml margin comments.", type: "toggle" },
      { id: "zoteroFieldCodes", name: "Zotero Word Field Codes", desc: "Embed ADDIN ZOTERO_ITEM CSL_CITATION field codes inside .docx output.", type: "toggle" },
      { id: "requireProvenanceGate", name: "Enforce Pre-Submission Provenance Gate", desc: "Pause export when Layer 4 or local tct_audit detects blocking issues (explicit override allowed).", type: "toggle" },
      { id: "minGateScore", name: "Minimum Provenance Gate score", desc: "Minimum Layer 4 audit score (0-100) before export requires override.", type: "slider" },
      { id: "embedAuditMetadata", name: "Embed audit metadata on export", desc: "Attach gate status, score, and override justification to exported manuscripts.", type: "toggle" },
      { id: "commentAuthor", name: "Word comment author", desc: "Author name stored on generated Word margin comments.", type: "text" },
      { id: "themeMode", name: "Workspace theme", desc: "Follow Obsidian theme (default), optional OLED (#05070a), or Light mode.", type: "dropdown" },
    ];
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    const brand = containerEl.createDiv({ cls: "el-settings-brand" });
    const logoHost = brand.createDiv({ cls: "el-logo-host" });
    appendSafeSvg(logoHost, core.renderLoomLogoBentoSVG(getEffectiveUiTheme(this.plugin, containerEl)));
    brand.createEl("h2", { cls: "el-brand-name", text: "Evidence Loom" });

    const s = this.plugin.settings;
    const save = () => this.plugin.saveState();

    new Setting(containerEl).setName("Sources & Export Paths").setHeading();
    new Setting(containerEl)
      .setName("Literature notes folder")
      .setDesc("Folder scanned for Literature Notes, Dialectical Pairs, and Constellation bridges (empty = whole vault).")
      .addText((t) => t.setPlaceholder("_Literature_Notes").setValue(s.literatureFolder).onChange(async (v) => { s.literatureFolder = v.trim(); await save(); }));
    new Setting(containerEl)
      .setName("Manuscript export folder")
      .setDesc("Vault folder where compiled manuscripts and companion .bib files are saved.")
      .addText((t) => t.setPlaceholder("_Manuscripts").setValue(s.outputFolder).onChange(async (v) => { s.outputFolder = v.trim(); await save(); }));

    new Setting(containerEl).setName("Pure-JS Compiler").setHeading();
    new Setting(containerEl)
      .setName("Default CSL citation style")
      .setDesc("Pure-JS formatter style (zero external Pandoc required).")
      .addDropdown((d) =>
        d
          .addOption("apa7", "APA 7th")
          .addOption("chicago", "Chicago (Author-Date)")
          .addOption("mla9", "MLA 9th")
          .addOption("ieee", "IEEE")
          .setValue(s.defaultStyle)
          .onChange(async (v) => { s.defaultStyle = v; await save(); })
      );
    new Setting(containerEl)
      .setName("Native Word margin comments")
      .setDesc("Turn Obsidian %% ... %% comments into Word margin comments (word/comments.xml).")
      .addToggle((t) => t.setValue(s.includeWordComments).onChange(async (v) => { s.includeWordComments = v; await save(); }));
    new Setting(containerEl)
      .setName("Zotero Word Field Codes")
      .setDesc("Embed ADDIN ZOTERO_ITEM CSL_CITATION complex fields inside .docx exports.")
      .addToggle((t) => t.setValue(s.zoteroFieldCodes).onChange(async (v) => { s.zoteroFieldCodes = v; await save(); }));
    new Setting(containerEl)
      .setName("Word comment author")
      .setDesc("Display name written into Word margin comment metadata.")
      .addText((t) => t.setValue(s.commentAuthor).onChange(async (v) => { s.commentAuthor = v.trim() || "Evidence Loom"; await save(); }));

    new Setting(containerEl).setName("Pre-Submission Provenance Gate").setHeading();
    new Setting(containerEl)
      .setName("Require gate check before export")
      .setDesc("Prompt for explicit override justification when retracted sources, unverified quotes, or low scores appear.")
      .addToggle((t) => t.setValue(s.requireProvenanceGate).onChange(async (v) => { s.requireProvenanceGate = v; await save(); }));
    new Setting(containerEl)
      .setName("Minimum gate score")
      .setDesc("Minimum Layer 4 provenance score (0-100) to pass without override.")
      .addSlider((sl) => sl.setLimits(0, 100, 5).setValue(s.minGateScore).setDynamicTooltip().onChange(async (v) => { s.minGateScore = v; await save(); }));
    new Setting(containerEl)
      .setName("Embed audit metadata")
      .setDesc("Attach Provenance Gate status, score, and override note to exported files.")
      .addToggle((t) => t.setValue(s.embedAuditMetadata).onChange(async (v) => { s.embedAuditMetadata = v; await save(); }));

    new Setting(containerEl).setName("Appearance").setHeading();
    new Setting(containerEl)
      .setName("Workspace theme")
      .setDesc("Default OLED near-black (#05070a) or Light mode.")
      .addDropdown((d) =>
        d
          .addOption("oled", "OLED Dark (#05070a)")
          .addOption("light", "Light")
          .addOption("follow", "Follow Obsidian theme")
          .setValue(s.themeMode)
          .onChange(async (v) => { s.themeMode = v; await save(); this.plugin.refreshViews(); })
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
    };
    await this.loadState();

    this.registerView(VIEW_TYPE_EVIDENCE_LOOM, (leaf) => new EvidenceLoomView(leaf, this));
    this.addRibbonIcon("layers", "Open Evidence Loom", () => this.activateView());
    this.addSettingTab(new EvidenceLoomSettingTab(this.app, this));

    this.addCommand({
      id: "open-evidence-loom",
      name: "Open Evidence Loom workspace",
      callback: () => this.activateView(),
    });
    this.addCommand({
      id: "harvest-vault-evidence",
      name: "Harvest literature notes and synthesis bridges",
      callback: () => this.harvestVaultEvidence(),
    });
    this.addCommand({
      id: "run-provenance-gate",
      name: "Run Pre-Submission Provenance Gate",
      callback: () => this.runProvenanceGate({ switchToGateTab: true }),
    });
    this.addCommand({
      id: "export-manuscript-docx",
      name: "Gate & export manuscript as .docx",
      callback: () => this.runGatedExport("docx"),
    });
    this.addCommand({
      id: "load-demo-workspace",
      name: "Load synthetic demo workspace",
      callback: () => this.loadDemoWorkspace(),
    });

    this.registerWithSuiteRegistry();
  }

  onunload() {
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
      });
    } catch (e) {
      console.debug("[evidence-loom] saveState failed", e);
    }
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

  registerWithSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.registerPlugin !== "function") return;
    try {
      reg.registerPlugin({
        id: "evidence-loom",
        name: "Evidence Loom",
        layer: 3.5,
        version: (this.manifest && this.manifest.version) || "1.0.0",
        getHealth: () => ({
          id: "evidence-loom",
          active: true,
          version: (this.manifest && this.manifest.version) || "1.0.0",
          items: this.state.items.length,
          sections: this.state.outline.sections.length,
          assigned: this.getAssignedItems().length,
          lastGateStatus: this.state.lastGate ? this.state.lastGate.status : null,
          lastGateScore: this.state.lastGate ? this.state.lastGate.score : null,
        }),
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

  getSuiteConnections() {
    const reg = this.getSuiteRegistry();
    const getP = (id) => (reg && typeof reg.getPlugin === "function" ? reg.getPlugin(id) : null);
    const prov = getP("citation-provenance");
    return {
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

  async activateView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_EVIDENCE_LOOM)[0];
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      if (!leaf) return null;
      await leaf.setViewState({ type: VIEW_TYPE_EVIDENCE_LOOM, active: true });
    }
    await workspace.revealLeaf(leaf);
    return leaf.view;
  }

  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_EVIDENCE_LOOM)) {
      if (leaf.view instanceof EvidenceLoomView) leaf.view.render();
    }
  }

  // ── Vault Harvesting & Demo Workspace ──────────────────────────────────────

  async harvestVaultEvidence() {
    const folder = normalizePath(this.settings.literatureFolder || "").replace(/^\/+|\/+$/g, "");
    const files = this.app.vault.getMarkdownFiles().filter((f) => !folder || f.path.startsWith(folder + "/"));
    const mc = this.app.metadataCache;
    const reg = this.getSuiteRegistry();
    const prov = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("citation-provenance") : null;
    const constell = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("taxonomy-constellation") : null;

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

    this.state.items = harvested;
    this.rebuildEvidenceMap();
    await this.saveState();
    await this.activateView();
    this.refreshViews();
    new Notice(`Evidence Loom harvested ${harvested.length} evidence card(s) from ${files.length} note(s).`);
  }

  async loadDemoWorkspace() {
    const demo = core.buildDemoWorkspace();
    this.state.items = demo.items;
    this.state.outline = demo.outline;
    this.state.lastGate = null;
    this.state.lastAudit = null;
    this.rebuildEvidenceMap();
    await this.saveState();
    await this.activateView();
    this.refreshViews();
    new Notice("Loaded synthetic Evidence Loom demo workspace (12 cards, §2.1-§2.5).");
  }

  // ── Compilation & Export (Mobile-Safe Vault API) ───────────────────────────

  compileCurrentManuscript(format, opts) {
    const o = opts || {};
    const fmt = String(format || "docx").toLowerCase();
    const style = o.style || this.settings.defaultStyle || "apa7";
    const auditMetadata =
      o.auditMetadata !== undefined
        ? o.auditMetadata
        : this.settings.embedAuditMetadata && this.state.lastGate
        ? {
            status: this.state.lastGate.status,
            score: this.state.lastGate.score,
            overrideReason: o.overrideReason || "",
          }
        : null;
    const input = { outline: this.state.outline, evidenceById: this.state.evidenceById };

    if (fmt === "docx") {
      return core.compileDocx(input, {
        style,
        includeComments: this.settings.includeWordComments,
        zoteroFieldCodes: this.settings.zoteroFieldCodes,
        commentAuthor: this.settings.commentAuthor,
        auditMetadata,
      });
    }
    if (fmt === "tex") return core.compileLatex(input, { style, auditMetadata });
    if (fmt === "qmd") return core.compileQuarto(input, { style, auditMetadata });
    if (fmt === "typ") return core.compileTypst(input, { style, auditMetadata });
    return {
      markdown: core.emitOutlineMarkdown(this.state.outline, this.state.evidenceById, {
        style,
        includeComments: true,
        includeReferences: true,
        includeFrontmatter: true,
      }),
    };
  }

  buildTextPreview(format) {
    const fmt = String(format || "docx").toLowerCase();
    const compiled = this.compileCurrentManuscript(fmt);
    if (fmt === "docx") {
      const entries = core.parseZipEntries(compiled.bytes);
      const header = `OOXML .docx Package (${compiled.bytes.length} bytes, ${entries.length} entries, ${compiled.stats.comments} Word comment(s), ${compiled.stats.citations} citation(s))\nFiles: ${entries.map((e) => e.name).join(", ")}\n\n`;
      return header + core.emitOutlineMarkdown(this.state.outline, this.state.evidenceById, { style: this.settings.defaultStyle });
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

  async runGatedExport(format) {
    const fmt = String(format || "docx").toLowerCase();
    let overrideReason = "";
    const gate = await this.runProvenanceGate({ switchToGateTab: false });

    if (this.settings.requireProvenanceGate && gate.status === "block") {
      const decision = await new Promise((resolve) => new ProvenanceOverrideModal(this.app, gate, fmt, resolve).open());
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

    const slug = sanitizeFileSlug(this.state.outline.heading);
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

  downloadExport(format) {
    const fmt = String(format || "docx").toLowerCase();
    const compiled = this.compileCurrentManuscript(fmt);
    const slug = sanitizeFileSlug(this.state.outline.heading);
    const doc = getDoc(null);
    const win = getWin(null);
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
