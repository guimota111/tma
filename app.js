/* Fluxo de TMA — app de mapeamento de Tissue Microarray
   Dados 100% locais (localStorage). Sem backend. */

(() => {
  "use strict";

  const STORAGE_KEY = "tma-fluxo-v1";
  const DEFAULT_FIELDS = ["Identificação", "Diagnóstico", "Observações"];

  /** @type {{rows:number, cols:number, rowLabel:string, order:string, fields:string[], cores:Object, current:number}} */
  let state = null;

  // ---------- Helpers de coordenada ----------
  const colLabel = (c) => String(c + 1); // colunas sempre numéricas
  const rowLabel = (r, type) => {
    if (type === "numbers") return String(r + 1);
    // letras: A..Z, depois AA, AB...
    let n = r, s = "";
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return s;
  };
  const coordOf = (r, c) => `${rowLabel(r, state.rowLabel)}${colLabel(c)}`;
  const keyOf = (r, c) => `${r}-${c}`;

  // Ordem de percurso: lista de [r,c] na sequência que o usuário vai andar
  function buildOrder() {
    const seq = [];
    for (let r = 0; r < state.rows; r++) {
      const cols = [];
      for (let c = 0; c < state.cols; c++) cols.push(c);
      if (state.order === "serpentine" && r % 2 === 1) cols.reverse();
      for (const c of cols) seq.push([r, c]);
    }
    return seq;
  }

  // ---------- Persistência ----------
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  // ---------- Elementos ----------
  const el = (id) => document.getElementById(id);
  const setupScreen = el("setupScreen");
  const workScreen = el("workScreen");
  const topbarActions = el("topbarActions");

  // ===================================================================
  // ETAPA 1 — Configuração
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
      input.placeholder = "Nome do campo";
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn-remove";
      rm.textContent = "×";
      rm.title = "Remover campo";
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
    el("previewCount").textContent = r > 0 && c > 0 ? `${r} × ${c} = ${r * c} focos` : "";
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
      state = {
        rows, cols,
        rowLabel: document.querySelector('input[name="rowLabel"]:checked').value,
        order: document.querySelector('input[name="order"]:checked').value,
        fields,
        cores: {},   // key "r-c" -> { status:'filled'|'skip', data:{campo:valor} }
        current: 0,  // índice na sequência de percurso
      };
      save();
      startWork();
    });
  }

  // ===================================================================
  // ETAPA 2 — Mapa + percurso guiado
  // ===================================================================
  let order = [];

  function startWork() {
    order = buildOrder();
    if (state.current >= order.length) state.current = 0;
    setupScreen.hidden = true;
    workScreen.hidden = false;
    topbarActions.hidden = false;
    el("mapMeta").textContent =
      `${state.rows} linhas × ${state.cols} colunas · percurso ${state.order === "serpentine" ? "serpentina" : "linha por linha"}`;
    buildGrid();
    renderFocus();
  }

  function buildGrid() {
    const grid = el("mapGrid");
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = `repeat(${state.cols + 1}, auto)`;

    // canto + cabeçalho de colunas
    const corner = document.createElement("div");
    corner.className = "corner";
    grid.append(corner);
    for (let c = 0; c < state.cols; c++) {
      const h = document.createElement("div");
      h.className = "head";
      h.textContent = colLabel(c);
      grid.append(h);
    }

    // linhas
    for (let r = 0; r < state.rows; r++) {
      const rh = document.createElement("div");
      rh.className = "head";
      rh.textContent = rowLabel(r, state.rowLabel);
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
      const entry = state.cores[key];
      core.classList.toggle("filled", entry?.status === "filled");
      core.classList.toggle("skip", entry?.status === "skip");
      core.classList.toggle("current", key === keyOf(cr, cc));
    });

    const done = Object.values(state.cores).filter((e) => e.status === "filled").length;
    const total = state.rows * state.cols;
    el("progressFill").style.width = `${(done / total) * 100}%`;
    el("progressText").textContent = `${done} de ${total} focos preenchidos`;
  }

  function renderFocus() {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);
    const entry = state.cores[key];

    el("focusCoord").textContent = coordOf(r, c);
    el("focusPosition").textContent = `Foco ${state.current + 1} de ${order.length}  ·  linha ${rowLabel(r, state.rowLabel)}, coluna ${colLabel(c)}`;

    const form = el("focusForm");
    form.innerHTML = "";
    state.fields.forEach((field, idx) => {
      const label = document.createElement("label");
      const span = document.createElement("span");
      span.textContent = field;
      const multiline = /observ|nota|coment/i.test(field);
      const input = document.createElement(multiline ? "textarea" : "input");
      if (!multiline) input.type = "text";
      input.value = entry?.data?.[field] || "";
      input.dataset.field = field;
      if (idx === 0) setTimeout(() => input.focus(), 0);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !multiline) { e.preventDefault(); saveAndNext(); }
      });
      label.append(span, input);
      form.append(label);
    });

    el("savedHint").textContent = entry?.status === "filled"
      ? "Já preenchido — edite e salve novamente se precisar."
      : entry?.status === "skip" ? "Foco marcado como pulado." : "";

    refreshGrid();
    // garante que o foco atual fique visível no mapa
    document.querySelector(".core.current")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function readForm() {
    const data = {};
    document.querySelectorAll("#focusForm [data-field]").forEach((inp) => {
      const v = inp.value.trim();
      if (v) data[inp.dataset.field] = v;
    });
    return data;
  }

  function commitCurrent(status) {
    const [r, c] = order[state.current];
    const key = keyOf(r, c);
    if (status === "filled") {
      const data = readForm();
      if (Object.keys(data).length === 0) {
        // nada preenchido: não marca como filled, apenas avança
        delete state.cores[key];
      } else {
        state.cores[key] = { status: "filled", data };
      }
    } else if (status === "skip") {
      state.cores[key] = { status: "skip", data: state.cores[key]?.data || {} };
    }
    save();
  }

  function saveAndNext() {
    commitCurrent("filled");
    if (state.current < order.length - 1) {
      state.current++;
      renderFocus();
    } else {
      flashSaved("Fim do mapa! Todos os focos percorridos. 🎉");
      refreshGrid();
    }
    save();
  }

  function skipCurrent() {
    commitCurrent("skip");
    if (state.current < order.length - 1) state.current++;
    renderFocus();
    save();
  }

  function prev() {
    // salva o que estiver digitado antes de voltar (sem marcar skip)
    commitCurrent("filled");
    if (state.current > 0) state.current--;
    renderFocus();
    save();
  }

  function jumpTo(r, c) {
    commitCurrent("filled");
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
  // Topbar: novo mapa / import / export
  // ===================================================================
  function exportCsv() {
    const headers = ["Coordenada", "Linha", "Coluna", "Status", ...state.fields];
    const rows = [headers];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const entry = state.cores[keyOf(r, c)];
        const status = entry?.status === "filled" ? "Preenchido"
          : entry?.status === "skip" ? "Pulado" : "Vazio";
        const data = entry?.data || {};
        rows.push([coordOf(r, c), rowLabel(r, state.rowLabel), colLabel(c), status,
          ...state.fields.map((f) => data[f] || "")]);
      }
    }
    const csv = rows.map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    ).join("\r\n");
    download("﻿" + csv, `tma-${stamp()}.csv`, "text/csv;charset=utf-8");
  }

  function exportJson() {
    download(JSON.stringify(state, null, 2), `tma-${stamp()}.json`, "application/json");
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj.rows || !obj.cols || !Array.isArray(obj.fields)) throw new Error("Formato inválido");
        state = obj;
        if (typeof state.current !== "number") state.current = 0;
        if (!state.cores) state.cores = {};
        save();
        startWork();
      } catch (err) {
        alert("Não foi possível importar este arquivo: " + err.message);
      }
    };
    reader.readAsText(file);
  }

  function download(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

  function resetAll() {
    if (!confirm("Começar um novo mapa? Exporte antes se quiser guardar os dados atuais.")) return;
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
    el("btnSkip").addEventListener("click", skipCurrent);
    el("btnReset").addEventListener("click", resetAll);
    el("btnExportCsv").addEventListener("click", exportCsv);
    el("btnExportJson").addEventListener("click", exportJson);
    el("btnImport").addEventListener("click", () => el("fileImport").click());
    el("fileImport").addEventListener("change", (e) => {
      if (e.target.files[0]) importJson(e.target.files[0]);
      e.target.value = "";
    });

    const saved = load();
    if (saved && saved.rows && saved.cols) {
      state = saved;
      if (typeof state.current !== "number") state.current = 0;
      if (!state.cores) state.cores = {};
      startWork();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
