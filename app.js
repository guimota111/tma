/* TMA Mapper — one or more named result fields per core.
   Copy stacked to clipboard: one core per line, the core's results
   tab-separated (so they land in separate spreadsheet columns).
   All data stays local (localStorage). No backend. */

(() => {
  "use strict";

  const STORAGE_KEY = "tma-mapper-v2";
  const DEFAULT_FIELDS = ["TMA result"];

  /** @type {{rows:number, cols:number, fields:string[], results:Object, current:number}} */
  let state = null;

  // ---------- Coordinate helpers ----------
  // Rows = letters (A, B, C…), columns = numbers (1, 2, 3…)
  const colLabel = (c) => String(c + 1);
  const rowLabel = (r) => {
    let n = r, s = "";
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return s;
  };
  const coordOf = (r, c) => `${rowLabel(r)}${colLabel(c)}`;
  const keyOf = (r, c) => `${r}-${c}`;

  // Walkthrough order: row by row, left to right
  function buildOrder() {
    const seq = [];
    for (let r = 0; r < state.rows; r++)
      for (let c = 0; c < state.cols; c++) seq.push([r, c]);
    return seq;
  }

  const hasAnyValue = (data) => !!data && Object.values(data).some((v) => v && String(v).trim());

  // ---------- Persistence ----------
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} };
  const load = () => {
    try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : null; }
    catch (_) { return null; }
  };

  const el = (id) => document.getElementById(id);
  const setupScreen = el("setupScreen");
  const workScreen = el("workScreen");
  const topbarActions = el("topbarActions");

  // ===================================================================
  // STEP 1 — Setup
  // ===================================================================
  function renderFieldRows(fields) {
    const list = el("fieldsList");
    list.innerHTML = "";
    fields.forEach((name) => {
      const row = document.createElement("div");
      row.className = "field-row";
      const input = document.createElement("input");
      input.type = "text";
      input.value = name;
      input.placeholder = "Result name (e.g. TMA result, IHC, score)";
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn-remove";
      rm.textContent = "×";
      rm.title = "Remove field";
      rm.addEventListener("click", () => row.remove());
      row.append(input, rm);
      list.append(row);
    });
  }

  function collectFields() {
    return [...document.querySelectorAll("#fieldsList input")]
      .map((i) => i.value.trim())
      .filter(Boolean);
  }

  function updatePreviewCount() {
    const r = parseInt(el("inputRows").value, 10) || 0;
    const c = parseInt(el("inputCols").value, 10) || 0;
    el("previewCount").textContent = r > 0 && c > 0 ? `${r} × ${c} = ${r * c} cores` : "";
  }

  function initSetup() {
    renderFieldRows(DEFAULT_FIELDS);
    updatePreviewCount();
    el("inputRows").addEventListener("input", updatePreviewCount);
    el("inputCols").addEventListener("input", updatePreviewCount);
    el("btnAddField").addEventListener("click", () => {
      const list = el("fieldsList");
      const current = collectFields();
      current.push("");
      renderFieldRows(current);
      list.querySelector(".field-row:last-child input")?.focus();
    });

    el("setupForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const rows = Math.max(1, Math.min(40, parseInt(el("inputRows").value, 10) || 1));
      const cols = Math.max(1, Math.min(40, parseInt(el("inputCols").value, 10) || 1));
      let fields = collectFields();
      if (fields.length === 0) fields = [...DEFAULT_FIELDS];
      state = { rows, cols, fields, results: {}, current: 0 };
      save();
      startWork();
    });
  }

  // ===================================================================
  // STEP 2 — Map + guided walkthrough
  // ===================================================================
  let order = [];

  function startWork() {
    order = buildOrder();
    if (state.current >= order.length) state.current = 0;
    setupScreen.hidden = true;
    workScreen.hidden = false;
    topbarActions.hidden = false;
    el("mapMeta").textContent =
      `${state.rows} rows × ${state.cols} columns · ${state.fields.length} field${state.fields.length > 1 ? "s" : ""} per core`;
    buildGrid();
    renderFocus();
  }

  function buildGrid() {
    const grid = el("mapGrid");
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = `repeat(${state.cols + 1}, auto)`;

    // corner + column headers
    const corner = document.createElement("div");
    corner.className = "corner";
    grid.append(corner);
    for (let c = 0; c < state.cols; c++) {
      const h = document.createElement("div");
      h.className = "head";
      h.textContent = colLabel(c);
      grid.append(h);
    }

    // rows
    for (let r = 0; r < state.rows; r++) {
      const rh = document.createElement("div");
      rh.className = "head";
      rh.textContent = rowLabel(r);
      grid.append(rh);
      for (let c = 0; c < state.cols; c++) {
        const core = document.createElement("button");
        core.type = "button";
        core.className = "core";
        core.dataset.key = keyOf(r, c);
        core.title = coordOf(r, c);
        core.addEventListener("click", () => jumpTo(r, c));
        grid.append(core);
      }
    }
    refreshGrid();
  }

  function refreshGrid() {
    const [cr, cc] = order[state.current];
    document.querySelectorAll(".core").forEach((core) => {
      const key = core.dataset.key;
      core.classList.toggle("filled", hasAnyValue(state.results[key]));
      core.classList.toggle("current", key === keyOf(cr, cc));
    });

    const done = Object.values(state.results).filter(hasAnyValue).length;
    const total = state.rows * state.cols;
    el("progressFill").style.width = `${(done / total) * 100}%`;
    el("progressText").textContent = `${done} of ${total} cores filled`;
  }

  function renderFocus() {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);
    const data = state.results[key] || {};

    el("focusCoord").textContent = coordOf(r, c);
    el("focusPosition").textContent =
      `Core ${state.current + 1} of ${order.length}  ·  row ${rowLabel(r)}, column ${colLabel(c)}`;

    const form = el("focusForm");
    form.innerHTML = "";
    state.fields.forEach((field, idx) => {
      const label = document.createElement("label");
      const span = document.createElement("span");
      span.textContent = field;
      const input = document.createElement("textarea");
      input.rows = state.fields.length > 2 ? 2 : 3;
      input.placeholder = `Type ${field} for this core…`;
      input.value = data[field] || "";
      input.dataset.field = field;
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveAndNext(); }
      });
      label.append(span, input);
      form.append(label);
      if (idx === 0) setTimeout(() => input.focus(), 0);
    });

    el("savedHint").textContent = hasAnyValue(data)
      ? "Already filled — edit and save again if needed." : "";

    refreshGrid();
    document.querySelector(".core.current")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function commitCurrent() {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);
    const data = {};
    document.querySelectorAll("#focusForm [data-field]").forEach((inp) => {
      const v = inp.value.trim();
      if (v) data[inp.dataset.field] = v;
    });
    if (Object.keys(data).length) state.results[key] = data;
    else delete state.results[key];
    save();
  }

  function saveAndNext() {
    commitCurrent();
    if (state.current < order.length - 1) {
      state.current++;
      renderFocus();
    } else {
      flashSaved("End of map! All cores visited. 🎉");
      refreshGrid();
    }
    save();
  }

  function prev() {
    commitCurrent();
    if (state.current > 0) state.current--;
    renderFocus();
    save();
  }

  function jumpTo(r, c) {
    commitCurrent();
    const idx = order.findIndex(([rr, cc]) => rr === r && cc === c);
    if (idx >= 0) { state.current = idx; renderFocus(); save(); }
  }

  let flashTimer = null;
  function flashSaved(msg) {
    const hint = el("savedHint");
    hint.textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { hint.textContent = ""; }, 2500);
  }

  // ===================================================================
  // Copy results — one core per line, the core's fields tab-separated
  // (so each field lands in its own spreadsheet column). No numbering.
  // Empty cores are kept as blank lines to preserve position alignment.
  // ===================================================================
  const cleanCell = (v) => String(v || "").replace(/[\t\r\n]+/g, " ").trim();

  function buildResultsText() {
    return order.map(([r, c]) => {
      const data = state.results[keyOf(r, c)] || {};
      return state.fields.map((f) => cleanCell(data[f])).join("\t");
    }).join("\n");
  }

  async function copyResults() {
    commitCurrent();
    const text = buildResultsText();
    try {
      await navigator.clipboard.writeText(text);
      flashSaved("Results copied to clipboard ✓");
    } catch (_) {
      // Fallback for browsers without clipboard API / non-secure context
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try { document.execCommand("copy"); flashSaved("Results copied to clipboard ✓"); }
      catch (e) { flashSaved("Could not copy automatically — please copy manually."); }
      ta.remove();
    }
  }

  function resetAll() {
    if (!confirm("Start a new map? Copy your current results first if you want to keep them.")) return;
    localStorage.removeItem(STORAGE_KEY);
    state = null;
    workScreen.hidden = true;
    topbarActions.hidden = true;
    setupScreen.hidden = false;
    renderFieldRows(DEFAULT_FIELDS);
    updatePreviewCount();
  }

  // ===================================================================
  // Bootstrap
  // ===================================================================
  function init() {
    initSetup();
    el("btnNext").addEventListener("click", saveAndNext);
    el("btnPrev").addEventListener("click", prev);
    el("btnReset").addEventListener("click", resetAll);
    el("btnCopy").addEventListener("click", copyResults);
    el("btnCopyBottom").addEventListener("click", copyResults);

    const saved = load();
    if (saved && saved.rows && saved.cols) {
      state = saved;
      if (typeof state.current !== "number") state.current = 0;
      if (!Array.isArray(state.fields) || state.fields.length === 0) state.fields = [...DEFAULT_FIELDS];
      if (!state.results) state.results = {};
      startWork();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
