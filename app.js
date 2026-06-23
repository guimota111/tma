/* TMA Mapper — single "TMA result" field per core, copy stacked to clipboard.
   All data stays local (localStorage). No backend. */

(() => {
  "use strict";

  const STORAGE_KEY = "tma-mapper-v1";

  /** @type {{rows:number, cols:number, results:Object, current:number}} */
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
  function updatePreviewCount() {
    const r = parseInt(el("inputRows").value, 10) || 0;
    const c = parseInt(el("inputCols").value, 10) || 0;
    el("previewCount").textContent = r > 0 && c > 0 ? `${r} × ${c} = ${r * c} cores` : "";
  }

  function initSetup() {
    updatePreviewCount();
    el("inputRows").addEventListener("input", updatePreviewCount);
    el("inputCols").addEventListener("input", updatePreviewCount);

    el("setupForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const rows = Math.max(1, Math.min(40, parseInt(el("inputRows").value, 10) || 1));
      const cols = Math.max(1, Math.min(40, parseInt(el("inputCols").value, 10) || 1));
      state = { rows, cols, results: {}, current: 0 };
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
    el("mapMeta").textContent = `${state.rows} rows × ${state.cols} columns`;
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
      const hasValue = !!(state.results[key] && state.results[key].trim());
      core.classList.toggle("filled", hasValue);
      core.classList.toggle("current", key === keyOf(cr, cc));
    });

    const done = Object.values(state.results).filter((v) => v && v.trim()).length;
    const total = state.rows * state.cols;
    el("progressFill").style.width = `${(done / total) * 100}%`;
    el("progressText").textContent = `${done} of ${total} cores filled`;
  }

  function renderFocus() {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);

    el("focusCoord").textContent = coordOf(r, c);
    el("focusPosition").textContent =
      `Core ${state.current + 1} of ${order.length}  ·  row ${rowLabel(r)}, column ${colLabel(c)}`;

    const input = el("tmaResult");
    input.value = state.results[key] || "";
    setTimeout(() => input.focus(), 0);

    el("savedHint").textContent = (state.results[key] && state.results[key].trim())
      ? "Already filled — edit and save again if needed." : "";

    refreshGrid();
    document.querySelector(".core.current")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function commitCurrent() {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);
    const value = el("tmaResult").value.trim();
    if (value) state.results[key] = value;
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
  // Copy results — stacked, one per line (no numbering), in map order.
  // Empty cores are kept as blank lines to preserve position alignment.
  // ===================================================================
  function buildResultsText() {
    return order.map(([r, c]) => state.results[keyOf(r, c)] || "").join("\n");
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

    // Ctrl/Cmd+Enter saves and moves to next core
    el("tmaResult").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveAndNext(); }
    });

    const saved = load();
    if (saved && saved.rows && saved.cols) {
      state = saved;
      if (typeof state.current !== "number") state.current = 0;
      if (!state.results) state.results = {};
      startWork();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
