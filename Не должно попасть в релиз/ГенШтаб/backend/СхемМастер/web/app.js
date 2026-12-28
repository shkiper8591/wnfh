/* СхемМастер — клиентская часть. Работает без сборщиков и внешних библиотек. */
(function () {
  "use strict";

  const TYPE_LABELS = { choice: "ВЫБОР", flag: "ФЛАГ", points: "ОТНОШЕНИЯ" };
  const SVG_NS = "http://www.w3.org/2000/svg";

  const state = {
    schema: null,
    status: null,
    currentDay: null,
    selection: null, // {type: "node" | "edge", id}
    view: { x: 0, y: 0, scale: 0.75 },
    dirty: false,
    history: [],
    future: [],
    busyCount: 0,
    queue: Promise.resolve(),
    fitPending: true,
    lastDay: null,
    drag: null,
    pan: null,
    modalError: "",
  };

  const $ = (id) => document.getElementById(id);
  const dom = {};

  function cacheDom() {
    [
      "topStatus", "btnGenerate", "btnLoadBaked", "btnSave", "btnBake",
      "dayList", "dayTotal", "inspector", "selectionKind", "dayEyebrow",
      "dayTitle", "daySummary", "btnFit", "btnAutoLayout", "btnAddEdge",
      "viewport", "world", "edgesSvg", "nodesLayer", "emptyState",
      "zoomBadge", "busy", "busyText", "statusPanel", "validation",
      "report", "modal", "modalTitle", "modalClose", "modalCancel",
      "modalApply", "edgeFrom", "edgeTo", "edgeOption", "edgeOptionHint",
      "modalError", "toast",
    ].forEach((id) => { dom[id] = $(id); });
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function shortText(text, limit) {
    text = String(text === null || text === undefined ? "" : text);
    if (text.length <= limit) return text;
    if (limit <= 3) return text.slice(0, limit);
    return text.slice(0, limit - 3).replace(/\s+$/, "") + "...";
  }

  function dayTitle(day) {
    const value = Number(day);
    return value === 0 ? "Пролог" : "День " + value;
  }

  function optionToken(option) {
    return option === null || option === undefined ? "-" : String(option);
  }

  function canonicalEdgeId(from, option, to) {
    return "edge|" + from + "|" + optionToken(option) + "|" + to;
  }

  function sourceIsGrouped(node) {
    return !!(node && node.type === "choice" && node.branching === false);
  }

  function geometryKey(edge, grouped) {
    return grouped ? "g|" + edge.from + "|" + edge.to : "e|" + edge.from + "|" + optionToken(edge.option) + "|" + edge.to;
  }

  function ensureOverrides() {
    if (!state.schema) return null;
    if (!state.schema.overrides || typeof state.schema.overrides !== "object") {
      state.schema.overrides = { positions: {}, hidden_nodes: [], titles: {}, deleted_edges: [], manual_edges: {}, offsets: {} };
    }
    const ov = state.schema.overrides;
    if (!ov.positions) ov.positions = {};
    if (!Array.isArray(ov.hidden_nodes)) ov.hidden_nodes = [];
    if (!ov.titles) ov.titles = {};
    if (!Array.isArray(ov.deleted_edges)) ov.deleted_edges = [];
    if (!ov.manual_edges) ov.manual_edges = {};
    if (!ov.offsets) ov.offsets = {};
    return ov;
  }

  function charInfo(tag) {
    const chars = state.schema && state.schema.characters ? state.schema.characters : {};
    const info = chars[tag];
    if (info) return { name: info.name || tag, color: info.color || "#d8d8d8" };
    return { name: String(tag), color: "#d8d8d8" };
  }

  function characterKeyOrder(influence) {
    const chars = state.schema && state.schema.characters ? state.schema.characters : {};
    const known = Object.keys(chars).filter((key) => Object.prototype.hasOwnProperty.call(influence, key));
    const extras = Object.keys(influence).filter((key) => !Object.prototype.hasOwnProperty.call(chars, key)).sort();
    return known.concat(extras);
  }

  function influenceText(influence) {
    if (!influence) return "Без влияния";
    const parts = [];
    characterKeyOrder(influence).forEach((tag) => {
      const amount = parseInt(influence[tag], 10);
      if (!amount) return;
      const info = charInfo(tag);
      parts.push(info.name + (amount > 0 ? " +" + amount : " " + amount));
    });
    return parts.length ? parts.join(", ") : "Без влияния";
  }

  function flagText(value) {
    if (value === true) return "Да";
    if (value === false) return "Нет";
    return String(value);
  }

  function optionEffectText(option) {
    const parts = [];
    if (option && option.influence && Object.keys(option.influence).some((k) => parseInt(option.influence[k], 10))) {
      parts.push(influenceText(option.influence));
    }
    if (option && option.flags && Object.keys(option.flags).length) {
      const flagParts = Object.keys(option.flags).map((key) => key + "=" + flagText(option.flags[key]));
      parts.push("Флаг: " + flagParts.join(", "));
    }
    return parts.length ? parts.join("  ") : "Без влияния";
  }

  function allNodes() {
    return state.schema && state.schema.nodes ? state.schema.nodes : {};
  }

  function allEdges() {
    return state.schema && state.schema.edges ? state.schema.edges : {};
  }

  function daysWithNodes() {
    if (!state.schema) return [];
    const days = {};
    Object.keys(state.schema.days || {}).forEach((key) => {
      const day = parseInt(key, 10);
      if (!isNaN(day)) days[day] = true;
    });
    Object.values(allNodes()).forEach((node) => {
      const day = parseInt(node.day, 10);
      if (!isNaN(day)) days[day] = true;
    });
    return Object.keys(days).map(Number).sort((a, b) => a - b).filter((day) => {
      return Object.values(allNodes()).some((node) => Number(node.day) === day);
    });
  }

  function nodesForDay(day) {
    return Object.values(allNodes())
      .filter((node) => Number(node.day) === Number(day))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function edgesForDay(day) {
    return Object.values(allEdges())
      .filter((edge) => Number(edge.day) === Number(day))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function layoutForDay(day) {
    return state.schema.layouts && state.schema.layouts[String(day)] ? state.schema.layouts[String(day)] : null;
  }

  /* ---------- API и очередь ---------- */

  async function api(path, options) {
    const request = Object.assign({ headers: { "Content-Type": "application/json" } }, options || {});
    const response = await fetch(path, request);
    let payload = {};
    try {
      payload = await response.json();
    } catch (error) {
      payload = {};
    }
    if (!response.ok) {
      throw new Error(payload.error || ("Ошибка сервера: " + response.status));
    }
    return payload;
  }

  function setBusy(delta, text) {
    state.busyCount = Math.max(0, state.busyCount + delta);
    if (text) dom.busyText.textContent = text;
    dom.busy.hidden = state.busyCount === 0;
    document.body.classList.toggle("is-busy", state.busyCount > 0);
  }

  function enqueue(task, options) {
    const opts = options || {};
    const run = async () => {
      if (opts.busyText) setBusy(1, opts.busyText);
      try {
        await task();
      } catch (error) {
        console.error(error);
        showToast(error.message || String(error), "error", 6500);
      } finally {
        if (opts.busyText) setBusy(-1);
      }
    };
    state.queue = state.queue.then(run, run);
    return state.queue;
  }

  function applyServerSchema(payload) {
    if (payload.schema) state.schema = payload.schema;
    if (payload.status) state.status = payload.status;
    ensureOverrides();
    ensureCurrentDay();
    if (state.selection) {
      if (state.selection.type === "node" && !allNodes()[state.selection.id]) state.selection = null;
      if (state.selection.type === "edge" && !allEdges()[state.selection.id]) state.selection = null;
    }
  }

  function ensureCurrentDay() {
    const days = daysWithNodes();
    if (!state.currentDay || days.indexOf(Number(state.currentDay)) === -1) {
      let stored = null;
      try { stored = parseInt(localStorage.getItem("schemmaster.day"), 10); } catch (error) { stored = null; }
      if (stored !== null && days.indexOf(stored) !== -1) {
        state.currentDay = stored;
      } else if (days.indexOf(8) !== -1) {
        state.currentDay = 8;
      } else {
        state.currentDay = days.length ? days[0] : null;
      }
      state.selection = null;
      state.fitPending = true;
    }
  }

  /* ---------- Уведомления ---------- */

  let toastTimer = null;
  function showToast(message, type, duration) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.className = "toast" + (type ? " " + type : "");
    dom.toast.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { dom.toast.hidden = true; }, duration || 4500);
  }

  function markDirty() {
    state.dirty = true;
    renderTopStatus();
    renderStatusPanel();
  }

  function pushHistory() {
    if (!state.schema) return;
    state.history.push(clone(state.schema));
    if (state.history.length > 60) state.history.shift();
    state.future = [];
  }

  function undo() {
    if (state.busyCount > 0) return;
    if (!state.history.length) return;
    state.future.push(clone(state.schema));
    state.schema = state.history.pop();
    ensureOverrides();
    state.dirty = true;
    state.selection = null;
    ensureCurrentDay();
    state.fitPending = true;
    renderAll();
  }

  function redo() {
    if (state.busyCount > 0) return;
    if (!state.future.length) return;
    state.history.push(clone(state.schema));
    state.schema = state.future.pop();
    ensureOverrides();
    state.dirty = true;
    state.selection = null;
    ensureCurrentDay();
    state.fitPending = true;
    renderAll();
  }

  /* ---------- Статус ---------- */

  function chip(text, kind) {
    return '<span class="chip ' + (kind || "") + '">' + escapeHtml(text) + "</span>";
  }

  function currentSourceStale() {
    if (!state.status) return false;
    if (state.schema && state.schema.source && state.status.source_fingerprint) {
      return state.schema.source.fingerprint !== state.status.source_fingerprint;
    }
    return !!state.status.source_stale;
  }

  function projectBakedMatches() {
    return !state.dirty && !!(state.status && state.status.baked_exists && state.status.baked_matches_project && !currentSourceStale());
  }

  function renderTopStatus() {
    if (!dom.topStatus) return;
    const chips = [];
    chips.push(chip(state.dirty ? "Есть несохранённые правки" : "Проект сохранён", state.dirty ? "dirty" : "ok"));
    if (currentSourceStale()) {
      chips.push(chip("Сценарий обновлён — нужна пересборка", "warn"));
    } else {
      chips.push(chip("Исходники совпадают", "ok"));
    }
    if (!state.status || !state.status.baked_exists) {
      chips.push(chip("В моде ещё нет запечённой схемы", "warn"));
    } else if (projectBakedMatches()) {
      chips.push(chip("В моде актуальная схема", "ok"));
    } else {
      chips.push(chip("В моде другая версия схемы", "warn"));
    }
    dom.topStatus.innerHTML = chips.join("");
  }

  function statusRow(kind, title, detail, path) {
    let html = '<div class="status-row ' + kind + '"><span class="dot"></span><div><b>' + escapeHtml(title) + "</b>";
    if (detail) html += "<br>" + escapeHtml(detail);
    if (path) html += '<div class="status-path">' + escapeHtml(path) + "</div>";
    html += "</div></div>";
    return html;
  }

  function renderStatusPanel() {
    if (!dom.statusPanel) return;
    const status = state.status || {};
    const parts = [];
    if (state.dirty) {
      parts.push(statusRow("warn", "Рабочий проект", "Есть несохранённые изменения в редакторе."));
    } else {
      parts.push(statusRow("ok", "Рабочий проект", "Изменения сохранены в файл проекта.", status.project_path));
    }
    if (currentSourceStale()) {
      parts.push(statusRow("warn", "Сценарий", "Сценарий изменился после последней сборки. Нажмите «Обновить из сценария».", status.fingerprint_error || ""));
    } else {
      parts.push(statusRow("ok", "Сценарий", "Файлы .rpy совпадают с сохранённой схемой."));
    }
    if (!status.baked_exists) {
      parts.push(statusRow("warn", "Запечённая схема", "В моде ещё нет файла схемы. Нажмите «Запечь в мод».", status.baked_path));
    } else if (projectBakedMatches()) {
      parts.push(statusRow("ok", "Запечённая схема", "Файл в моде соответствует текущему проекту.", status.baked_path));
    } else if (status.baked && status.baked.error) {
      parts.push(statusRow("bad", "Запечённая схема", "Файл в моде повреждён: " + status.baked.error, status.baked_path));
    } else {
      parts.push(statusRow("warn", "Запечённая схема", "В моде лежит другая версия. Запеките схему после правок или пересборки.", status.baked_path));
    }
    if (status.source_fingerprint) {
      parts.push(statusRow("", "Отпечаток исходников", status.source_fingerprint.slice(0, 16) + "…"));
    }
    dom.statusPanel.innerHTML = parts.join("");
  }

  /* ---------- Список дней ---------- */

  function renderDayList() {
    const days = daysWithNodes();
    const total = Object.values(allNodes()).filter((node) => !node.hidden).length;
    dom.dayTotal.textContent = total + " узлов";
    if (!days.length) {
      dom.dayList.innerHTML = '<div class="insp-empty">Нет дней с узлами.</div>';
      return;
    }
    dom.dayList.innerHTML = days.map((day) => {
      const nodes = nodesForDay(day);
      const visible = nodes.filter((node) => !node.hidden).length;
      const edges = edgesForDay(day).filter((edge) => {
        const source = allNodes()[edge.from];
        const target = allNodes()[edge.to];
        return source && target && !source.hidden && !target.hidden;
      }).length;
      const active = Number(day) === Number(state.currentDay) ? " active" : "";
      return '<button class="day-item' + active + '" data-day="' + day + '">' +
        '<span class="day-name"><span class="day-mark">' + (day === 0 ? "П" : day) + "</span>" + escapeHtml(dayTitle(day)) + "</span>" +
        '<span class="day-count">' + visible + " узл. · " + edges + " св.</span></button>";
    }).join("");
    dom.dayList.querySelectorAll("[data-day]").forEach((button) => {
      button.addEventListener("click", () => switchDay(Number(button.getAttribute("data-day"))));
    });
  }

  function switchDay(day) {
    if (Number(day) === Number(state.currentDay)) return;
    state.currentDay = day;
    state.selection = null;
    state.fitPending = true;
    try { localStorage.setItem("schemmaster.day", String(day)); } catch (error) { /* ignore */ }
    renderAll();
  }

  /* ---------- Геометрия и отрисовка ---------- */

  function applyViewTransform() {
    dom.world.style.transform = "translate(" + state.view.x + "px, " + state.view.y + "px) scale(" + state.view.scale + ")";
    dom.zoomBadge.textContent = Math.round(state.view.scale * 100) + "%";
  }

  function fitView() {
    const layout = state.currentDay === null ? null : layoutForDay(state.currentDay);
    if (!layout) return;
    const rect = dom.viewport.getBoundingClientRect();
    const availableWidth = Math.max(200, rect.width - 52);
    const availableHeight = Math.max(160, rect.height - 52);
    const scale = Math.max(0.12, Math.min(1, Math.min(availableWidth / layout.width, availableHeight / layout.height)));
    state.view.scale = scale;
    state.view.x = Math.round((rect.width - layout.width * scale) / 2);
    state.view.y = Math.round((rect.height - layout.height * scale) / 2);
    state.fitPending = false;
    applyViewTransform();
  }

  function svgEl(tag, attrs) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach((key) => element.setAttribute(key, attrs[key]));
    return element;
  }

  function arrowPolygon(port, targetNode) {
    if (!port || !targetNode) return "";
    const cx = targetNode.x + targetNode.w / 2;
    const cy = targetNode.y + targetNode.h / 2;
    const dx = cx - port[0];
    const dy = cy - port[1];
    let ux = 0;
    let uy = 0;
    if (Math.abs(dx) >= Math.abs(dy)) {
      ux = dx >= 0 ? 1 : -1;
    } else {
      uy = dy >= 0 ? 1 : -1;
    }
    const tipX = port[0] + ux * 3;
    const tipY = port[1] + uy * 3;
    const baseX = port[0] - ux * 7;
    const baseY = port[1] - uy * 7;
    const px = -uy;
    const py = ux;
    const points = [
      [tipX, tipY],
      [baseX + px * 5, baseY + py * 5],
      [baseX - px * 5, baseY - py * 5],
    ];
    return points.map((item) => item[0].toFixed(1) + "," + item[1].toFixed(1)).join(" ");
  }

  function renderSvg(layout, dayNodes, dayEdges) {
    const svg = dom.edgesSvg;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute("width", layout.width);
    svg.setAttribute("height", layout.height);
    svg.setAttribute("viewBox", "0 0 " + layout.width + " " + layout.height);
    const nodeMap = {};
    dayNodes.forEach((node) => { nodeMap[node.id] = node; });
    const geo = layout.nodes || {};

    const edgeByKey = {};
    dayEdges.forEach((edge) => {
      const source = nodeMap[edge.from];
      const target = nodeMap[edge.to];
      if (!source || !target || source.hidden || target.hidden) return;
      edgeByKey[geometryKey(edge, sourceIsGrouped(source))] = edge;
    });

    // Заглушки «?» у вариантов выбора без исходящей стрелки.
    dayNodes.forEach((node) => {
      if (node.hidden || node.type !== "choice" || node.branching === false) return;
      const rect = geo[node.id];
      if (!rect) return;
      const outgoing = {};
      dayEdges.forEach((edge) => {
        if (edge.from === node.id && edge.option !== null && edge.option !== undefined) {
          const target = nodeMap[edge.to];
          if (target && !target.hidden) outgoing[String(edge.option)] = true;
        }
      });
      (node.options || []).forEach((option, index) => {
        if (outgoing[String(option.key)]) return;
        const startX = rect.x + rect.w;
        const rowCenter = rect.y + 88 + index * 38 + 12;
        const group = svgEl("g", { class: "stub-group" });
        group.appendChild(svgEl("line", { class: "stub-line", x1: startX, y1: rowCenter, x2: startX + 30, y2: rowCenter }));
        group.appendChild(svgEl("rect", { class: "stub-box", x: startX + 30, y: rowCenter - 8, width: 16, height: 16, rx: 1 }));
        const mark = svgEl("text", { class: "stub-mark", x: startX + 35, y: rowCenter + 4 });
        mark.textContent = "?";
        group.appendChild(mark);
        svg.appendChild(group);
      });
    });

    layout.routes.forEach((route) => {
      const grouped = !!route.grouped;
      const key = geometryKey(route, grouped);
      const edge = edgeByKey[key];
      if (!edge) return;
      const sourceNode = nodeMap[edge.from];
      const targetNode = nodeMap[edge.to];
      const group = svgEl("g", {
        class: "edge-group" + (edge.manual ? " manual" : "") + (state.selection && state.selection.type === "edge" && state.selection.id === edge.id ? " selected" : ""),
        "data-edge-id": edge.id,
      });
      (route.segments || []).forEach((segment) => {
        const x = segment[0];
        const y = segment[1];
        const w = segment[2];
        const h = segment[3];
        const orient = segment[4];
        let x1, y1, x2, y2;
        if (orient === "h") {
          x1 = x;
          x2 = x + w;
          y1 = y2 = y + h / 2;
        } else {
          x1 = x2 = x + w / 2;
          y1 = y;
          y2 = y + h;
        }
        group.appendChild(svgEl("line", { class: "edge-visible", x1: x1, y1: y1, x2: x2, y2: y2 }));
        group.appendChild(svgEl("line", { class: "edge-hit", x1: x1, y1: y1, x2: x2, y2: y2, "data-edge-id": edge.id }));
      });
      (route.bridges || []).forEach((bridge) => {
        const d = "M " + bridge[0] + " " + (bridge[1] + bridge[3]) +
          " Q " + (bridge[0] + bridge[2] / 2) + " " + (bridge[1] - 7) +
          " " + (bridge[0] + bridge[2]) + " " + (bridge[1] + bridge[3]);
        group.appendChild(svgEl("path", { class: "edge-bridge", d: d }));
      });
      if (route.target_port && targetNode && geo[targetNode.id]) {
        const targetGeo = geo[targetNode.id];
        group.appendChild(svgEl("polygon", {
          class: "edge-arrow",
          points: arrowPolygon(route.target_port, targetGeo),
        }));
      }
      group.addEventListener("click", (event) => {
        event.stopPropagation();
        selectObject("edge", edge.id);
      });
      svg.appendChild(group);
    });

    svg.querySelectorAll(".edge-hit").forEach((element) => {
      element.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
      });
    });
  }

  function nodeHtml(node) {
    const type = node.type;
    const typeLabel = type === "choice" && node.branching === false ? "ВЫБОР (ЛОКАЛЬНЫЙ)" : (TYPE_LABELS[type] || "СОБЫТИЕ");
    let html = '<div class="node-type">' + escapeHtml(typeLabel) + "</div>";
    if (node.hidden) html += '<div class="node-hidden-flag">СКРЫТ</div>';
    if (type === "choice") {
      html += '<div class="node-title">' + escapeHtml(shortText(node.title, 92)) + "</div>";
      html += '<div class="node-choice-rows">';
      (node.options || []).forEach((option) => {
        html += '<div class="node-option"><div class="node-option-label">' + escapeHtml(shortText(option.title, 40)) + "</div>" +
          '<div class="node-option-effect">' + escapeHtml(optionEffectText(option)) + "</div></div>";
      });
      html += "</div>";
    } else if (type === "flag") {
      html += '<div class="node-title">' + escapeHtml(shortText("Флаг: " + (node.flag || ""), 42)) + "</div>";
      html += '<div class="node-value">Значение: ' + escapeHtml(flagText(node.value)) + "</div>";
    } else if (type === "points") {
      html += '<div class="node-points">';
      const influence = node.influence || {};
      const keys = characterKeyOrder(influence).filter((tag) => parseInt(influence[tag], 10));
      if (!keys.length) {
        html += '<div class="node-point-row" style="color:#8ea9bd">Без изменений</div>';
      } else {
        keys.forEach((tag) => {
          const amount = parseInt(influence[tag], 10);
          const info = charInfo(tag);
          const text = shortText(info.name + (amount > 0 ? " +" + amount : " " + amount), 30);
          html += '<div class="node-point-row" style="color:' + escapeHtml(info.color) + '">' + escapeHtml(text) + "</div>";
        });
      }
      html += "</div>";
    } else {
      html += '<div class="node-title">' + escapeHtml(shortText(node.title, 64)) + "</div>";
    }
    return html;
  }

  function renderNodes(layout, dayNodes) {
    const layer = dom.nodesLayer;
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    const geo = layout.nodes || {};
    dayNodes.forEach((node) => {
      const rect = geo[node.id];
      if (!rect) return;
      const element = document.createElement("div");
      element.className = "node type-" + node.type +
        (node.hidden ? " hidden" : "") +
        (state.selection && state.selection.type === "node" && state.selection.id === node.id ? " selected" : "");
      element.setAttribute("data-node-id", node.id);
      element.style.left = rect.x + "px";
      element.style.top = rect.y + "px";
      element.style.width = rect.w + "px";
      element.style.height = rect.h + "px";
      element.innerHTML = nodeHtml(node);
      element.addEventListener("pointerdown", (event) => onNodePointerDown(event, node.id, element));
      layer.appendChild(element);
    });
  }

  function renderWorkspace() {
    const day = state.currentDay;
    if (!state.schema || day === null) {
      dom.nodesLayer.innerHTML = "";
      dom.edgesSvg.innerHTML = "";
      dom.dayTitle.textContent = "Схема";
      dom.dayEyebrow.textContent = "НЕТ ДАННЫХ";
      dom.daySummary.textContent = "Запустите генерацию из сценария.";
      dom.emptyState.hidden = false;
      return;
    }
    const layout = layoutForDay(day);
    const dayNodes = nodesForDay(day);
    const dayEdges = edgesForDay(day);
    const visibleNodes = dayNodes.filter((node) => !node.hidden).length;
    const visibleEdges = dayEdges.filter((edge) => {
      const source = allNodes()[edge.from];
      const target = allNodes()[edge.to];
      return source && target && !source.hidden && !target.hidden;
    }).length;
    dom.dayEyebrow.textContent = "СХЕМА · " + String(day).padStart(2, "0");
    dom.dayTitle.textContent = dayTitle(day);
    dom.daySummary.textContent = "Видимых узлов: " + visibleNodes +
      (dayNodes.length !== visibleNodes ? " (скрыто " + (dayNodes.length - visibleNodes) + ")" : "") +
      " · стрелок: " + visibleEdges;
    if (!layout) {
      dom.nodesLayer.innerHTML = "";
      dom.edgesSvg.innerHTML = "";
      dom.emptyState.hidden = false;
      return;
    }
    dom.world.style.width = layout.width + "px";
    dom.world.style.height = layout.height + "px";
    renderSvg(layout, dayNodes, dayEdges);
    renderNodes(layout, dayNodes);
    dom.emptyState.hidden = dayNodes.length > 0;
    if (state.fitPending || state.lastDay !== day) {
      state.lastDay = day;
      window.requestAnimationFrame(fitView);
    } else {
      applyViewTransform();
    }
  }

  /* ---------- Выделение и свойства ---------- */

  function selectObject(type, id) {
    state.selection = { type: type, id: id };
    dom.nodesLayer.querySelectorAll(".node.selected").forEach((element) => element.classList.remove("selected"));
    dom.edgesSvg.querySelectorAll(".edge-group.selected").forEach((element) => element.classList.remove("selected"));
    if (type === "node") {
      dom.nodesLayer.querySelectorAll(".node").forEach((element) => {
        if (element.getAttribute("data-node-id") === id) element.classList.add("selected");
      });
    } else {
      dom.edgesSvg.querySelectorAll(".edge-group").forEach((element) => {
        if (element.getAttribute("data-edge-id") === id) element.classList.add("selected");
      });
    }
    renderInspector();
  }

  function clearSelection() {
    state.selection = null;
    dom.nodesLayer.querySelectorAll(".node.selected").forEach((element) => element.classList.remove("selected"));
    dom.edgesSvg.querySelectorAll(".edge-group.selected").forEach((element) => element.classList.remove("selected"));
    renderInspector();
  }

  function nodeSourceText(node) {
    if (node.file_name) return node.file_name + (node.line ? ":" + node.line : "");
    return node.file || "—";
  }

  function renderInspector() {
    const selection = state.selection;
    dom.selectionKind.textContent = "";
    if (!selection || !state.schema) {
      const day = state.currentDay;
      const count = day === null ? 0 : nodesForDay(day).length;
      dom.inspector.innerHTML = '<div class="insp-empty">' +
        "Выберите блок или стрелку на поле. Для этого дня: <b>" + count + "</b> блоков.<br><br>" +
        "Блок можно перетаскивать, менять его заголовок и скрывать из игры. У стрелки можно поменять начало, конец и вариант выбора." +
        "</div>";
      return;
    }
    if (selection.type === "node") {
      const node = allNodes()[selection.id];
      if (!node) { state.selection = null; renderInspector(); return; }
      dom.selectionKind.textContent = "БЛОК";
      const rect = state.currentDay !== null ? (layoutForDay(state.currentDay).nodes || {})[node.id] : null;
      const badgeClass = node.type || "";
      const parts = [];
      parts.push('<div class="insp-card">');
      parts.push('<span class="insp-badge ' + escapeHtml(badgeClass) + '">' + escapeHtml(TYPE_LABELS[node.type] || "СОБЫТИЕ") + "</span>" +
        (node.hidden ? ' <span class="insp-badge manual">СКРЫТ</span>' : ""));
      parts.push('<div class="insp-title">' + escapeHtml(node.title || "") + "</div>");
      parts.push('<div class="insp-meta"><div><b>ID:</b> <code>' + escapeHtml(node.id) + "</code></div>" +
        "<div><b>Источник:</b> " + escapeHtml(nodeSourceText(node)) + "</div>" +
        "<div><b>Метка:</b> " + escapeHtml(node.label || "—") + "</div>" +
        (node.type === "choice" ? "<div><b>Вариантов:</b> " + ((node.options || []).length) + (node.branching === false ? " · локальный выбор" : "") + "</div>" : "") +
        "</div>");
      parts.push("</div>");

      parts.push('<div class="insp-card">');
      parts.push('<div class="insp-section-title">Позиция</div>');
      parts.push('<div class="field-row">' +
        '<label class="field"><span class="field-label">X</span><input type="number" id="inspNodeX" value="' + (rect ? rect.x : 0) + '" step="1"></label>' +
        '<label class="field"><span class="field-label">Y</span><input type="number" id="inspNodeY" value="' + (rect ? rect.y : 0) + '" step="1"></label>' +
        "</div>");
      parts.push('<div class="btn-row"><button class="btn small" id="inspApplyPos">Применить координаты</button>' +
        '<button class="btn small ghost" id="inspResetPos">Сбросить позицию</button></div>');
      parts.push('<div class="mini-note">Позиция сохраняется как ручная правка и переживает пересборку из сценария. Блок можно просто перетаскивать мышью.</div>');
      parts.push("</div>");

      parts.push('<div class="insp-card">');
      parts.push('<div class="insp-section-title">Заголовок</div>');
      parts.push('<label class="field"><span class="field-label">Показывать в игре</span><input type="text" id="inspNodeTitle" value="' + escapeHtml(node.title || "") + '" placeholder="' + escapeHtml(node.original_title || "") + '"></label>');
      parts.push('<div class="btn-row"><button class="btn small" id="inspApplyTitle">Применить заголовок</button>' +
        '<button class="btn small ghost" id="inspResetTitle"' + (node.title_overridden ? "" : " disabled") + '>Вернуть из сценария</button></div>');
      parts.push('<div class="mini-note">Пустое поле вернёт заголовок, сгенерированный из сценария.</div>');
      parts.push("</div>");

      parts.push('<div class="insp-card">');
      parts.push('<div class="insp-section-title">Видимость</div>');
      parts.push('<label class="check-field"><input type="checkbox" id="inspNodeHidden"' + (node.hidden ? " checked" : "") + "> Скрыть узел из игры</label>");
      parts.push('<div class="mini-note">Скрытый блок остаётся в проекте, но игра его не покажет. Связанные с ним стрелки тоже не рисуются, пока блок скрыт.</div>');
      parts.push("</div>");
      dom.inspector.innerHTML = parts.join("");

      $("inspApplyPos").addEventListener("click", () => {
        const x = parseInt($("inspNodeX").value, 10);
        const y = parseInt($("inspNodeY").value, 10);
        if (isNaN(x) || isNaN(y)) { showToast("Координаты должны быть числами.", "error"); return; }
        const day = Number(node.day);
        if (state.busyCount > 0) { showToast("Дождитесь окончания текущей операции.", "warn"); return; }
        pushHistory();
        const ov = ensureOverrides();
        ov.positions[node.id] = { x: x, y: y };
        const layout = layoutForDay(day);
        if (layout && layout.nodes && layout.nodes[node.id]) {
          layout.nodes[node.id].x = x;
          layout.nodes[node.id].y = y;
        }
        markDirty();
        renderWorkspace();
        relayoutDay(day);
      });
      $("inspResetPos").addEventListener("click", () => {
        const day = Number(node.day);
        if (state.busyCount > 0) { showToast("Дождитесь окончания текущей операции.", "warn"); return; }
        pushHistory();
        const ov = ensureOverrides();
        delete ov.positions[node.id];
        markDirty();
        relayoutDay(day);
      });
      $("inspApplyTitle").addEventListener("click", () => {
        const value = $("inspNodeTitle").value.trim();
        if (state.busyCount > 0) { showToast("Дождитесь окончания текущей операции.", "warn"); return; }
        pushHistory();
        const ov = ensureOverrides();
        if (value) {
          ov.titles[node.id] = value;
          node.title = value;
          node.title_overridden = true;
        } else {
          delete ov.titles[node.id];
          node.title = node.original_title || "";
          node.title_overridden = false;
        }
        markDirty();
        renderAll();
      });
      $("inspResetTitle").addEventListener("click", () => {
        if (state.busyCount > 0) return;
        pushHistory();
        const ov = ensureOverrides();
        delete ov.titles[node.id];
        node.title = node.original_title || "";
        node.title_overridden = false;
        markDirty();
        renderAll();
      });
      $("inspNodeHidden").addEventListener("change", (event) => {
        const hide = event.target.checked;
        const day = Number(node.day);
        if (state.busyCount > 0) { event.target.checked = !hide; showToast("Дождитесь окончания текущей операции.", "warn"); return; }
        pushHistory();
        const ov = ensureOverrides();
        const index = ov.hidden_nodes.indexOf(node.id);
        if (hide && index === -1) ov.hidden_nodes.push(node.id);
        if (!hide && index !== -1) ov.hidden_nodes.splice(index, 1);
        node.hidden = hide;
        markDirty();
        renderAll();
        relayoutDay(day);
      });
      return;
    }

    if (selection.type === "edge") {
      const edge = allEdges()[selection.id];
      if (!edge) { state.selection = null; renderInspector(); return; }
      dom.selectionKind.textContent = "СТРЕЛКА";
      const dayNodes = nodesForDay(edge.day).filter((item) => !item.hidden || item.id === edge.from || item.id === edge.to);
      const sourceNode = allNodes()[edge.from];
      const options = [];
      function nodeOptionHtml(node, selectedId) {
        return '<option value="' + escapeHtml(node.id) + '"' + (node.id === selectedId ? " selected" : "") + ">" +
          escapeHtml(shortText(node.title || node.id, 44)) + (node.hidden ? " (скрыт)" : "") + "</option>";
      }
      const parts = [];
      parts.push('<div class="insp-card">');
      parts.push('<span class="insp-badge ' + (edge.manual ? "manual" : "auto") + '">' + (edge.manual ? "РУЧНАЯ" : "АВТО") + "</span>" +
        (edge.manual ? ' <span class="insp-badge manual">ПРАВКА</span>' : ""));
      parts.push('<div class="insp-title">' + escapeHtml(shortText(sourceNode ? sourceNode.title : edge.from, 40)) + " → " + escapeHtml(shortText((allNodes()[edge.to] || {}).title || edge.to, 40)) + "</div>");
      parts.push('<div class="insp-meta"><div><b>ID:</b> <code>' + escapeHtml(edge.id) + "</code></div>" +
        (edge.manual ? "<div><b>Тип:</b> ручная стрелка</div>" : "<div><b>Тип:</b> автоматическая" + ((edge.collapsed_from || []).length > 1 ? " (объединяет " + edge.collapsed_from.length + " перехода)" : "") + "</div>") +
        "</div>");
      parts.push("</div>");

      parts.push('<div class="insp-card">');
      parts.push('<div class="insp-section-title">Параметры связи</div>');
      parts.push('<label class="field"><span class="field-label">Откуда</span><select id="inspEdgeFrom">' +
        dayNodes.map((node) => nodeOptionHtml(node, edge.from)).join("") + "</select></label>");
      parts.push('<label class="field"><span class="field-label">Куда</span><select id="inspEdgeTo">' +
        dayNodes.map((node) => nodeOptionHtml(node, edge.to)).join("") + "</select></label>");
      parts.push('<label class="field"><span class="field-label">Вариант выбора</span><select id="inspEdgeOption"></select></label>');
      parts.push('<div class="btn-row"><button class="btn small primary" id="inspApplyEdge">Применить</button>' +
        '<button class="btn small ghost" id="inspCloseEdge">Снять выделение</button>' +
        '<button class="btn small danger" id="inspDeleteEdge">Удалить связь</button>' +
        (edge.manual && edge.replaces && edge.replaces.length ? '<button class="btn small ghost" id="inspRevertEdge">Вернуть как в сценарии</button>' : "") +
        "</div>");
      parts.push('<div class="mini-note">Изменение автоматической стрелки превращает её в ручную и запоминается. После пересборки из сценария ручная стрелка останется, пока существуют её блоки.</div>');
      parts.push("</div>");
      dom.inspector.innerHTML = parts.join("");

      function fillOptionSelect() {
        const fromId = $("inspEdgeFrom").value;
        const fromNode = allNodes()[fromId];
        const select = $("inspEdgeOption");
        let values = [];
        if (fromNode && fromNode.type === "choice") {
          values = (fromNode.options || []).map((option) => ({ value: String(option.key), label: option.key + " — " + shortText(option.title, 34) }));
          if (edge.from === fromId && edge.option !== null && edge.option !== undefined &&
              !values.some((item) => item.value === String(edge.option))) {
            values.push({ value: String(edge.option), label: String(edge.option) + " (нет в вариантах)" });
          }
          values.unshift({ value: "", label: "— без привязки к варианту —" });
        } else {
          values = [{ value: "", label: "— не используется —" }];
        }
        select.innerHTML = values.map((item) => '<option value="' + escapeHtml(item.value) + '">' + escapeHtml(item.label) + "</option>").join("");
        let selected = "";
        if (edge.from === fromId && edge.option !== null && edge.option !== undefined) selected = String(edge.option);
        if (!values.some((item) => item.value === selected)) selected = fromNode && fromNode.type === "choice" ? values[1].value : "";
        select.value = selected;
        select.disabled = !(fromNode && fromNode.type === "choice");
      }
      fillOptionSelect();
      $("inspEdgeFrom").addEventListener("change", fillOptionSelect);
      $("inspApplyEdge").addEventListener("click", () => {
        if (state.busyCount > 0) { showToast("Дождитесь окончания текущей операции.", "warn"); return; }
        const from = $("inspEdgeFrom").value;
        const to = $("inspEdgeTo").value;
        const fromNode = allNodes()[from];
        const option = fromNode && fromNode.type === "choice" ? ($("inspEdgeOption").value || null) : null;
        applyEdgeEdit(edge.id, from, to, option);
      });
      $("inspDeleteEdge").addEventListener("click", () => deleteEdge(edge.id));
      const revertButton = $("inspRevertEdge");
      if (revertButton) revertButton.addEventListener("click", () => revertManualEdge(edge.id));
      $("inspCloseEdge").addEventListener("click", clearSelection);
      return;
    }
  }

  /* ---------- Правка стрелок ---------- */

  function validateNewEdge(from, to) {
    const source = allNodes()[from];
    const target = allNodes()[to];
    if (!source || !target) return "Выберите существующие блоки.";
    if (from === to) return "Нельзя соединить блок сам с собой.";
    if (Number(source.day) !== Number(target.day)) return "Оба блока должны быть из одного дня.";
    if (source.hidden || target.hidden) return "Нельзя добавить стрелку через скрытый блок. Сначала покажите его.";
    return "";
  }

  function relayoutDay(day) {
    return enqueue(async () => {
      const response = await api("/api/relayout", {
        method: "POST",
        body: JSON.stringify({ schema: state.schema, day: day }),
      });
      if (response.positions) {
        ensureOverrides().positions = response.positions;
      }
      if (response.offsets) {
        ensureOverrides().offsets = response.offsets;
      }
      if (!state.schema.layouts) state.schema.layouts = {};
      state.schema.layouts[String(day)] = response.layout;
      state.schema.validation = response.validation || state.schema.validation;
      // Если пользователь успел переключить день, просто обновим панель.
      renderAll();
    }, { busyText: "Пересчитываю стрелки…" });
  }

  function applyEdgeEdit(oldId, from, to, option) {
    if (state.busyCount > 0) { showToast("Дождитесь окончания пересчёта и повторите.", "warn"); return; }
    const oldEdge = allEdges()[oldId];
    if (!oldEdge) return;
    const error = validateNewEdge(from, to);
    if (error) { showToast(error, "error"); return; }
    if (from === oldEdge.from && to === oldEdge.to && (option === null ? null : String(option)) === (oldEdge.option === null || oldEdge.option === undefined ? null : String(oldEdge.option))) {
      showToast("Параметры связи не изменились.", "warn", 2500);
      return;
    }
    const newId = canonicalEdgeId(from, option, to);
    if (newId !== oldId && state.schema.edges[newId]) {
      showToast("Связь с такими параметрами уже существует. Удалите старую или выберите другой вариант.", "error", 6000);
      return;
    }
    const sourceNode = allNodes()[from];
    pushHistory();
    const ov = ensureOverrides();
    const originalIds = oldEdge.manual ? [] : ((oldEdge.collapsed_from && oldEdge.collapsed_from.length) ? oldEdge.collapsed_from.slice() : [oldId]);
    const replaces = oldEdge.manual ? (oldEdge.replaces || []).slice() : originalIds.slice();
    delete state.schema.edges[oldId];
    if (oldEdge.manual) delete ov.manual_edges[oldId];
    originalIds.forEach((id) => { if (ov.deleted_edges.indexOf(id) === -1) ov.deleted_edges.push(id); });
    let maxOrder = 0;
    Object.values(state.schema.edges).forEach((item) => { if ((item.order || 0) > maxOrder) maxOrder = item.order || 0; });
    const newEdge = {
      id: newId,
      from: from,
      to: to,
      option: option === null || option === undefined ? null : String(option),
      day: Number(sourceNode.day),
      order: oldEdge.order || (maxOrder + 1),
      manual: true,
      collapsed_from: [],
      replaces: replaces,
    };
    state.schema.edges[newId] = newEdge;
    ov.manual_edges[newId] = { id: newId, from: from, to: to, option: newEdge.option, day: newEdge.day, manual: true, replaces: replaces.slice() };
    state.selection = { type: "edge", id: newId };
    markDirty();
    renderAll();
    relayoutDay(Number(sourceNode.day));
  }

  function deleteEdge(edgeId) {
    if (state.busyCount > 0) { showToast("Дождитесь окончания пересчёта и повторите.", "warn"); return; }
    const edge = allEdges()[edgeId];
    if (!edge) return;
    pushHistory();
    const ov = ensureOverrides();
    if (edge.manual) {
      delete ov.manual_edges[edgeId];
    } else {
      const ids = (edge.collapsed_from && edge.collapsed_from.length) ? edge.collapsed_from : [edgeId];
      ids.forEach((id) => { if (ov.deleted_edges.indexOf(id) === -1) ov.deleted_edges.push(id); });
    }
    delete state.schema.edges[edgeId];
    state.selection = null;
    markDirty();
    renderAll();
    relayoutDay(Number(edge.day));
  }

  function revertManualEdge(edgeId) {
    if (state.busyCount > 0) { showToast("Дождитесь окончания пересчёта и повторите.", "warn"); return; }
    const edge = allEdges()[edgeId];
    if (!edge || !edge.manual) return;
    pushHistory();
    const ov = ensureOverrides();
    delete ov.manual_edges[edgeId];
    (edge.replaces || []).forEach((originalId) => {
      const index = ov.deleted_edges.indexOf(originalId);
      if (index !== -1) ov.deleted_edges.splice(index, 1);
    });
    delete state.schema.edges[edgeId];
    state.selection = null;
    markDirty();
    renderAll();
    enqueue(async () => {
      const payload = await api("/api/generate", {
        method: "POST",
        body: JSON.stringify({ schema: state.schema }),
      });
      finishServerAction(payload, "Автоматическая связь восстановлена из сценария.");
    }, { busyText: "Восстанавливаю связь из сценария…" });
  }

  function addManualEdge(from, to, option) {
    if (state.busyCount > 0) return "Дождитесь окончания пересчёта и повторите.";
    const error = validateNewEdge(from, to);
    if (error) return error;
    const source = allNodes()[from];
    const newId = canonicalEdgeId(from, option, to);
    if (state.schema.edges[newId]) {
      return "Связь с такими параметрами уже существует.";
    }
    pushHistory();
    const ov = ensureOverrides();
    let maxOrder = 0;
    Object.values(state.schema.edges).forEach((item) => { if ((item.order || 0) > maxOrder) maxOrder = item.order || 0; });
    const edge = {
      id: newId,
      from: from,
      to: to,
      option: option === null || option === undefined ? null : String(option),
      day: Number(source.day),
      order: maxOrder + 1,
      manual: true,
      collapsed_from: [],
      replaces: [],
    };
    state.schema.edges[newId] = edge;
    ov.manual_edges[newId] = { id: newId, from: from, to: to, option: edge.option, day: edge.day, manual: true, replaces: [] };
    state.selection = { type: "edge", id: newId };
    markDirty();
    renderAll();
    relayoutDay(Number(source.day));
    return "";
  }

  /* ---------- Добавление связи ---------- */

  function openAddEdgeModal() {
    if (state.busyCount > 0) { showToast("Дождитесь окончания пересчёта и повторите.", "warn"); return; }
    if (state.currentDay === null) return;
    const nodes = nodesForDay(state.currentDay).filter((node) => !node.hidden);
    if (nodes.length < 2) {
      showToast("Для новой связи нужно хотя бы два видимых блока в этом дне.", "warn");
      return;
    }
    state.modalError = "";
    dom.modalError.hidden = true;
    dom.modalError.textContent = "";
    dom.modalTitle.textContent = "Новая связь · " + dayTitle(state.currentDay);
    dom.edgeFrom.innerHTML = nodes.map((node) => '<option value="' + escapeHtml(node.id) + '">' + escapeHtml(shortText(node.title || node.id, 48)) + "</option>").join("");
    dom.edgeFrom.value = nodes[0].id;
    fillModalTargets(nodes);
    dom.modal.hidden = false;
    $("modal").querySelector("select").focus();
  }

  let modalNodes = [];
  function fillModalTargets(nodes) {
    modalNodes = nodes || modalNodes;
    const from = dom.edgeFrom.value;
    const targets = modalNodes.filter((node) => node.id !== from);
    const previous = dom.edgeTo.value;
    dom.edgeTo.innerHTML = targets.map((node) => '<option value="' + escapeHtml(node.id) + '">' + escapeHtml(shortText(node.title || node.id, 48)) + "</option>").join("");
    if (targets.some((node) => node.id === previous)) dom.edgeTo.value = previous;
    fillModalOptions();
  }

  function fillModalOptions() {
    const from = dom.edgeFrom.value;
    const source = allNodes()[from];
    const select = dom.edgeOption;
    if (source && source.type === "choice") {
      const values = (source.options || []).map((option) => ({ value: String(option.key), label: option.key + " — " + shortText(option.title, 38) }));
      values.unshift({ value: "", label: "— без привязки к варианту —" });
      select.innerHTML = values.map((item) => '<option value="' + escapeHtml(item.value) + '">' + escapeHtml(item.label) + "</option>").join("");
      if (values.length > 1) select.value = values[1].value;
      select.disabled = false;
      dom.edgeOptionHint.textContent = "Стрелка выйдет из строки выбранного варианта. «Без привязки» — из середины блока вариантов.";
    } else {
      select.innerHTML = '<option value="">— не используется —</option>';
      select.disabled = true;
      dom.edgeOptionHint.textContent = "Для флагов и изменений отношений вариант не используется.";
    }
  }

  function closeModal() {
    dom.modal.hidden = true;
    state.modalError = "";
  }

  function applyAddEdgeModal() {
    const from = dom.edgeFrom.value;
    const to = dom.edgeTo.value;
    const source = allNodes()[from];
    const option = source && source.type === "choice" ? (dom.edgeOption.value || null) : null;
    const error = addManualEdge(from, to, option);
    if (error) {
      state.modalError = error;
      dom.modalError.textContent = error;
      dom.modalError.hidden = false;
      return;
    }
    closeModal();
  }

  /* ---------- Перетаскивание и панорама ---------- */

  function onNodePointerDown(event, nodeId, element) {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (state.busyCount > 0) {
      selectObject("node", nodeId);
      return;
    }
    const layout = layoutForDay(state.currentDay);
    const rect = layout && layout.nodes ? layout.nodes[nodeId] : null;
    if (!rect) return;
    if (!state.selection || state.selection.type !== "node" || state.selection.id !== nodeId) {
      selectObject("node", nodeId);
    }
    state.drag = {
      id: nodeId,
      day: Number(state.currentDay),
      element: element,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origX: rect.x,
      origY: rect.y,
      x: rect.x,
      y: rect.y,
      moved: false,
    };
    element.classList.add("dragging");
    window.addEventListener("pointermove", onNodePointerMove);
    window.addEventListener("pointerup", onNodePointerUp);
    window.addEventListener("pointercancel", onNodePointerUp);
  }

  function onNodePointerMove(event) {
    const drag = state.drag;
    if (!drag) return;
    const dx = (event.clientX - drag.startClientX) / state.view.scale;
    const dy = (event.clientY - drag.startClientY) / state.view.scale;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
    if (!drag.moved) return;
    const snap = 5;
    drag.x = Math.round((drag.origX + dx) / snap) * snap;
    drag.y = Math.round((drag.origY + dy) / snap) * snap;
    drag.element.style.left = drag.x + "px";
    drag.element.style.top = drag.y + "px";
    event.preventDefault();
  }

  function onNodePointerUp() {
    const drag = state.drag;
    if (!drag) return;
    state.drag = null;
    window.removeEventListener("pointermove", onNodePointerMove);
    window.removeEventListener("pointerup", onNodePointerUp);
    window.removeEventListener("pointercancel", onNodePointerUp);
    drag.element.classList.remove("dragging");
    if (!drag.moved) return;
    if (state.busyCount > 0) {
      // На случай если блок начали тащить, пока в очереди была операция.
      renderWorkspace();
      return;
    }
    pushHistory();
    const ov = ensureOverrides();
    ov.positions[drag.id] = { x: drag.x, y: drag.y };
    const layout = layoutForDay(drag.day);
    if (layout && layout.nodes && layout.nodes[drag.id]) {
      layout.nodes[drag.id].x = drag.x;
      layout.nodes[drag.id].y = drag.y;
    }
    markDirty();
    if (state.selection && state.selection.type === "node" && state.selection.id === drag.id) {
      renderInspector();
    }
    relayoutDay(drag.day);
  }

  function startPan(event) {
    if (event.button !== 0 && event.button !== 1) return;
    if (event.target.closest && event.target.closest(".edge-hit")) return;
    if (event.target.closest && event.target.closest(".modal-card")) return;
    state.pan = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: state.view.x,
      startY: state.view.y,
      moved: false,
    };
    dom.viewport.classList.add("panning");
    window.addEventListener("pointermove", onPanMove);
    window.addEventListener("pointerup", onPanUp);
    window.addEventListener("pointercancel", onPanUp);
  }

  function onPanMove(event) {
    const pan = state.pan;
    if (!pan) return;
    const dx = event.clientX - pan.startClientX;
    const dy = event.clientY - pan.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) pan.moved = true;
    state.view.x = pan.startX + dx;
    state.view.y = pan.startY + dy;
    applyViewTransform();
  }

  function onPanUp(event) {
    const pan = state.pan;
    if (!pan) return;
    state.pan = null;
    dom.viewport.classList.remove("panning");
    window.removeEventListener("pointermove", onPanMove);
    window.removeEventListener("pointerup", onPanUp);
    window.removeEventListener("pointercancel", onPanUp);
    if (!pan.moved && event && event.button === 0) clearSelection();
  }

  function onWheel(event) {
    if (!layoutForDay(state.currentDay)) return;
    event.preventDefault();
    const rect = dom.viewport.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const worldX = (pointerX - state.view.x) / state.view.scale;
    const worldY = (pointerY - state.view.y) / state.view.scale;
    const factor = Math.exp(-event.deltaY * 0.0012);
    const nextScale = Math.max(0.12, Math.min(2.6, state.view.scale * factor));
    state.view.x = pointerX - worldX * nextScale;
    state.view.y = pointerY - worldY * nextScale;
    state.view.scale = nextScale;
    applyViewTransform();
  }

  /* ---------- Серверные действия ---------- */

  function finishServerAction(payload, message) {
    applyServerSchema(payload);
    state.dirty = false;
    renderAll();
    if (message) showToast(message, "ok", 5000);
  }

  function runGenerate() {
    if (currentSourceStale()) {
      if (!window.confirm("Сценарий изменился после последней сборки. Пересобрать схему? Ручные позиции, заголовки, скрытые узлы и правки стрелок сохранятся.")) return;
    } else if (state.dirty) {
      if (!window.confirm("В проекте есть несохранённые правки. Они будут учтены при пересборке. Продолжить?")) return;
    }
    enqueue(async () => {
      const payload = await api("/api/generate", {
        method: "POST",
        body: JSON.stringify({ schema: state.schema }),
      });
      finishServerAction(payload, payload.message || "Схема пересобрана.");
    }, { busyText: "Пересобираю схему из сценария…" });
  }

  function runSave() {
    if (!state.schema) return;
    enqueue(async () => {
      const payload = await api("/api/save", {
        method: "POST",
        body: JSON.stringify({ schema: state.schema }),
      });
      finishServerAction(payload, payload.message || "Проект сохранён.");
    }, { busyText: "Сохраняю проект…" });
  }

  function runBake() {
    if (!state.schema) return;
    if (currentSourceStale()) {
      showToast("Сценарий изменился. Сначала нажмите «Обновить из сценария», потом запекайте.", "warn", 7000);
      return;
    }
    enqueue(async () => {
      const payload = await api("/api/bake", {
        method: "POST",
        body: JSON.stringify({ schema: state.schema }),
      });
      finishServerAction(payload, payload.message || "Схема запечена в мод.");
    }, { busyText: "Запекаю схему в мод…" });
  }

  function runLoadBaked() {
    if (!state.status || !state.status.baked_exists) {
      showToast("В моде ещё нет запечённой схемы.", "warn");
      return;
    }
    if (!window.confirm("Загрузить запечённую схему из мода? Текущие ручные правки проекта будут заменены её состоянием.")) return;
    enqueue(async () => {
      const payload = await api("/api/load_baked", { method: "POST", body: "{}" });
      finishServerAction(payload, payload.message || "Загружена запечённая схема.");
    }, { busyText: "Загружаю схему из мода…" });
  }

  function runAutoLayout() {
    if (state.currentDay === null || state.busyCount > 0) return;
    const day = Number(state.currentDay);
    pushHistory();
    const ov = ensureOverrides();
    nodesForDay(day).forEach((node) => { delete ov.positions[node.id]; });
    markDirty();
    relayoutDay(day).then(() => showToast("Блоки дня расставлены автоматически. Ручные позиции этого дня сброшены.", "ok", 4000));
  }

  /* ---------- Отрисовка целиком ---------- */

  function renderValidation() {
    if (!dom.validation) return;
    const issues = (state.schema && state.schema.validation) || [];
    if (!issues.length) {
      dom.validation.innerHTML = '<div class="issue ok">Ошибок и предупреждений нет. Схему можно запекать.</div>';
      return;
    }
    const order = { error: 0, warning: 1 };
    const sorted = issues.slice().sort((a, b) => (order[a.level] || 9) - (order[b.level] || 9));
    dom.validation.innerHTML = sorted.slice(0, 40).map((issue) => {
      return '<div class="issue ' + escapeHtml(issue.level || "warning") + '">' + escapeHtml(issue.message) + "</div>";
    }).join("") + (sorted.length > 40 ? '<div class="issue">…и ещё ' + (sorted.length - 40) + "</div>" : "");
  }

  function renderReport() {
    if (!dom.report) return;
    if (!state.schema) { dom.report.innerHTML = ""; return; }
    const report = state.schema.report || {};
    const parts = [];
    parts.push("<div><b>Узлов:</b> " + Object.keys(allNodes()).length + " · <b>стрелок:</b> " + Object.keys(allEdges()).length + " · <b>дней:</b> " + daysWithNodes().length + "</div>");
    if (state.schema.source && state.schema.source.fingerprint) {
      parts.push("<div><b>Отпечаток:</b> <code>" + escapeHtml(state.schema.source.fingerprint.slice(0, 24)) + "…</code></div>");
    }
    if (state.schema.generated_at) {
      parts.push("<div><b>Собрано:</b> " + escapeHtml(formatDate(state.schema.generated_at)) + "</div>");
    }
    if (report.added_nodes && report.added_nodes.length) parts.push("<div><b>Новых узлов:</b> " + report.added_nodes.length + "</div>");
    if (report.removed_nodes && report.removed_nodes.length) parts.push("<div><b>Исчезло узлов:</b> " + report.removed_nodes.length + "</div>");
    if (report.added_edges && report.added_edges.length) parts.push("<div><b>Новых стрелок:</b> " + report.added_edges.length + "</div>");
    if (report.removed_edges && report.removed_edges.length) parts.push("<div><b>Исчезло стрелок:</b> " + report.removed_edges.length + "</div>");
    const orphans = report.orphan_overrides || [];
    if (orphans.length) {
      parts.push('<div class="report-orphan"><b>Неприменённые ручные правки:</b><br>' + orphans.slice(0, 6).map(escapeHtml).join("<br>") + (orphans.length > 6 ? "<br>…и ещё " + (orphans.length - 6) : "") + "</div>");
    }
    dom.report.innerHTML = parts.join("");
  }

  function formatDate(value) {
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    try {
      return date.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      return String(value);
    }
  }

  function renderAll() {
    if (!state.schema) return;
    ensureOverrides();
    ensureCurrentDay();
    renderTopStatus();
    renderDayList();
    renderWorkspace();
    renderInspector();
    renderStatusPanel();
    renderValidation();
    renderReport();
  }

  /* ---------- События ---------- */

  function bindEvents() {
    dom.btnGenerate.addEventListener("click", runGenerate);
    dom.btnSave.addEventListener("click", runSave);
    dom.btnBake.addEventListener("click", runBake);
    dom.btnLoadBaked.addEventListener("click", runLoadBaked);
    dom.btnFit.addEventListener("click", () => { state.fitPending = true; fitView(); });
    dom.btnAutoLayout.addEventListener("click", runAutoLayout);
    dom.btnAddEdge.addEventListener("click", openAddEdgeModal);
    dom.viewport.addEventListener("pointerdown", startPan);
    dom.viewport.addEventListener("wheel", onWheel, { passive: false });

    dom.modalClose.addEventListener("click", closeModal);
    dom.modalCancel.addEventListener("click", closeModal);
    dom.modalApply.addEventListener("click", applyAddEdgeModal);
    dom.edgeFrom.addEventListener("change", () => fillModalTargets(modalNodes));
    dom.modal.addEventListener("pointerdown", (event) => {
      if (event.target === dom.modal) closeModal();
    });

    window.addEventListener("keydown", (event) => {
      const active = document.activeElement;
      const inField = active && (active.tagName === "INPUT" || active.tagName === "SELECT" || active.tagName === "TEXTAREA");
      if (event.key === "Escape") {
        if (!dom.modal.hidden) { closeModal(); event.preventDefault(); return; }
        if (inField) { active.blur(); return; }
        if (state.selection) { clearSelection(); event.preventDefault(); }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        runSave();
        return;
      }
      if (inField) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === "y" || (event.shiftKey && event.key.toLowerCase() === "z"))) {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && state.selection && state.selection.type === "edge") {
        event.preventDefault();
        deleteEdge(state.selection.id);
      }
    });

    window.addEventListener("resize", () => {
      // Не сбрасываем ручной масштаб — только перерисовываем панели.
      renderWorkspace();
    });
    window.addEventListener("beforeunload", (event) => {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  async function boot() {
    cacheDom();
    bindEvents();
    setBusy(1, "Загружаю схему…");
    try {
      const payload = await api("/api/schema");
      state.schema = payload.schema;
      state.status = payload.status;
      ensureOverrides();
      ensureCurrentDay();
      state.dirty = false;
      renderAll();
    } catch (error) {
      console.error(error);
      showToast("Не удалось загрузить схему: " + (error.message || error), "error", 9000);
    } finally {
      setBusy(-1);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
