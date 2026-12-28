(function () {
  "use strict";

  const Core = window.HubCore;
  const esc = Core.escapeHtml;
  const inline = Core.formatInline;
  const DEFAULT_BUILDER_ID = "wnfh_set_time";

  const state = {
    knowledge: null,
    categories: [],
    categoryById: {},
    entries: [],
    entryById: {},
    functions: [],
    articles: [],
    catalog: null,
    stats: null,
    schemaster: null,
    auditSummary: null,
    searchIndex: {},
    kb: { category: "all", query: "" },
    builder: {
      entryId: null,
      values: {},
      showAll: false,
      format: null,
      errors: {},
      lastCode: "",
    },
    audit: { loading: false, data: null, error: null, requestId: 0 },
    route: { name: "home", entryId: null },
    focusSearch: false,
    drawerEntry: null,
  };

  const ui = {};

  const ICONS = {
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v12H8.5A3.5 3.5 0 0 1 5 16.5v-12Z"/><path d="M8.5 4.5A3.5 3.5 0 0 0 5 8v8.5"/><path d="M9 9h6M9 12.5h6"/></svg>',
    graph: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="7" r="2.2"/><circle cx="12" cy="17.5" r="2.2"/><path d="M8.2 6.3 15.8 7M7.3 8l3.6 7.4M16.8 9l-3.6 6.6"/></svg>',
    tools: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.2a4 4 0 0 0-5.1 5.1L4 16.7V20h3.3l5.4-5.4a4 4 0 0 0 5.1-5.1l-2.4 2.4-2.7-.4-.4-2.7 2.2-2.6Z"/></svg>',
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.8 4.5l-3.6 15"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 19 6v5.4c0 4.4-2.7 7.5-7 9.1-4.3-1.6-7-4.7-7-9.1V6l7-2.5Z"/><path d="m9 12 2.1 2.1L15.2 10"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8"/></svg>',
  };

  function cacheDom() {
    ui.app = document.getElementById("app");
    ui.sidebar = document.getElementById("sidebar");
    ui.sidebarOverlay = document.getElementById("sidebarOverlay");
    ui.menuToggle = document.getElementById("menuToggle");
    ui.view = document.getElementById("view");
    ui.crumbs = document.getElementById("crumbs");
    ui.searchTrigger = document.getElementById("searchTrigger");
    ui.drawerRoot = document.getElementById("drawerRoot");
    ui.toast = document.getElementById("toast");
    ui.navKbCount = document.getElementById("navKbCount");
    ui.navSchemeDot = document.getElementById("navSchemeDot");
    ui.navAuditBadge = document.getElementById("navAuditBadge");
    ui.sideStatusBox = document.getElementById("sideStatusBox");
    ui.sideStatusText = document.getElementById("sideStatusText");
    ui.sideStatusDetail = document.getElementById("sideStatusDetail");
  }

  function plural(number, one, few, many) {
    const value = Math.abs(Number(number) || 0);
    const lastTwo = value % 100;
    if (lastTwo >= 11 && lastTwo <= 19) return many;
    const last = value % 10;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  function formatDateRu(iso) {
    if (!iso) return "—";
    const text = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T12:00:00" : iso;
    const date = new Date(text);
    if (isNaN(date.getTime())) return String(iso);
    try {
      return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date);
    } catch (error) {
      return String(iso);
    }
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (isNaN(date.getTime())) return String(iso);
    try {
      return new Intl.DateTimeFormat("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
    } catch (error) {
      return String(iso);
    }
  }

  function categoryOf(entry) {
    return state.categoryById[entry.category] || { id: entry.category, title: entry.category, accent: "#e7b35c", description: "" };
  }

  function kindLabel(entry) {
    if (entry.type === "article") return "Статья";
    if (entry.kind === "screen") return "Экран Ren'Py";
    if (entry.kind === "renpy") return "Встроенная функция Ren'Py";
    return "Python-функция";
  }

  function kindShort(entry) {
    if (entry.type === "article") return "Статья";
    if (entry.kind === "screen") return "Экран";
    if (entry.kind === "renpy") return "Ren'Py";
    return "Python";
  }

  function entrySearchText(entry) {
    if (Object.prototype.hasOwnProperty.call(state.searchIndex, entry.id)) {
      return state.searchIndex[entry.id];
    }
    const parts = [
      entry.title,
      entry.qualified,
      entry.signature,
      entry.summary,
      entry.description,
      entry.returns,
      (entry.tags || []).join(" "),
    ];
    (entry.params || []).forEach(function (param) {
      parts.push(param.name, param.type_label, param.description, param.default_label);
    });
    (entry.examples || []).forEach(function (example) {
      parts.push(example.caption, example.code);
    });
    (entry.notes || []).forEach(function (note) { parts.push(note); });
    if (entry.source && entry.source.path) parts.push(entry.source.path);
    (entry.blocks || []).forEach(function (block) {
      if (block.text) parts.push(block.text);
      if (block.title) parts.push(block.title);
      if (block.caption) parts.push(block.caption);
      if (block.code) parts.push(block.code);
      if (block.items) parts.push(block.items.join(" "));
      if (block.headers) parts.push(block.headers.join(" "));
      if (block.rows) parts.push(block.rows.map(function (row) { return row.join(" "); }).join(" "));
    });
    const normalized = Core.normalizeSearch(parts.filter(Boolean).join(" "));
    state.searchIndex[entry.id] = normalized;
    return normalized;
  }

  function schemeStatusInfo(schemes) {
    if (!schemes || !schemes.project_exists) {
      return {
        tone: "neutral",
        title: "Проект ещё не создан",
        detail: "Откройте СхемМастер — он соберёт схему из сценария.",
        badge: "Не инициализирован",
      };
    }
    if (schemes.fingerprint_error) {
      return {
        tone: "danger",
        title: "Не удалось прочитать исходники",
        detail: "Проверьте сообщение СхемМастера и повторите обновление.",
        badge: "Ошибка",
      };
    }
    if (schemes.source_stale) {
      return {
        tone: "warn",
        title: "Сценарий изменился",
        detail: "В СхемМастере нажмите «Обновить из сценария», затем «Запечь в мод».",
        badge: "Нужна пересборка",
      };
    }
    if (!schemes.baked_exists) {
      return {
        tone: "warn",
        title: "Схема ещё не запечена",
        detail: "Проект актуален, но в мод его нужно записать кнопкой «Запечь в мод».",
        badge: "Проект готов",
      };
    }
    if (schemes.baked_stale) {
      return {
        tone: "warn",
        title: "В моде устаревшая схема",
        detail: "Откройте СхемМастер и нажмите «Запечь в мод».",
        badge: "Нужно запечь",
      };
    }
    if (!schemes.baked_matches_project) {
      return {
        tone: "warn",
        title: "В моде другая версия схемы",
        detail: "Ручные правки проекта ещё не записаны в мод. Нажмите «Запечь в мод».",
        badge: "Есть отличия",
      };
    }
    return {
      tone: "ok",
      title: "Схема актуальна",
      detail: "Проект, сценарий и запечённая схема совпадают.",
      badge: "Актуально",
    };
  }

  function updateSidebar() {
    if (!state.knowledge) return;
    ui.navKbCount.textContent = String(state.entries.length);
    const info = schemeStatusInfo(state.schemaster);
    ui.sideStatusBox.dataset.tone = info.tone;
    ui.sideStatusText.textContent = info.title;
    ui.sideStatusDetail.textContent = info.detail;
    ui.navSchemeDot.dataset.tone = info.tone;
    const total = state.auditSummary && state.auditSummary.total ? state.auditSummary.total : 0;
    ui.navAuditBadge.hidden = total === 0;
    ui.navAuditBadge.textContent = String(total);
  }

  function setActiveNav(name) {
    document.querySelectorAll(".nav-link[data-nav]").forEach(function (link) {
      link.classList.toggle("is-active", link.getAttribute("data-nav") === name);
      if (link.getAttribute("data-nav") === name) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function setCrumbs(items) {
    ui.crumbs.innerHTML = items.map(function (item, index) {
      const prefix = index ? '<span class="crumb-sep" aria-hidden="true">/</span>' : "";
      if (item.href) {
        return prefix + '<a href="' + esc(item.href) + '">' + esc(item.label) + "</a>";
      }
      return prefix + '<span class="crumb-current">' + esc(item.label) + "</span>";
    }).join("");
  }

  function openSidebar() {
    ui.sidebar.classList.add("is-open");
    ui.sidebarOverlay.hidden = false;
    document.body.classList.add("sidebar-open");
    ui.menuToggle.setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    ui.sidebar.classList.remove("is-open");
    ui.sidebarOverlay.hidden = true;
    document.body.classList.remove("sidebar-open");
    if (ui.menuToggle) ui.menuToggle.setAttribute("aria-expanded", "false");
  }

  function toggleSidebar() {
    if (ui.sidebar.classList.contains("is-open")) closeSidebar();
    else openSidebar();
  }

  let toastTimer = null;
  function showToast(message, tone) {
    ui.toast.textContent = message;
    ui.toast.dataset.tone = tone || "ok";
    ui.toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      ui.toast.classList.remove("is-visible");
    }, 3200);
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast("Скопировано в буфер обмена.", "ok");
        return;
      }
    } catch (error) {
      // Ниже — запасной способ для окружений без Clipboard API.
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "readonly");
      area.style.position = "fixed";
      area.style.top = "-1000px";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      if (!ok) throw new Error("copy failed");
      showToast("Скопировано в буфер обмена.", "ok");
    } catch (error) {
      showToast("Не удалось скопировать. Выделите текст вручную.", "error");
    }
  }

  async function fetchJSON(url, options) {
    const request = Object.assign({ headers: { Accept: "application/json" } }, options || {});
    const response = await fetch(url, request);
    let payload = {};
    try {
      payload = await response.json();
    } catch (error) {
      payload = {};
    }
    if (!response.ok) {
      throw new Error(payload.error || "Ошибка сервера: " + response.status);
    }
    return payload;
  }

  function parseRoute() {
    const raw = window.location.hash.replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean).map(function (part) {
      try { return decodeURIComponent(part); } catch (error) { return part; }
    });
    const allowed = ["home", "kb", "tools", "builder", "audit", "schemes"];
    let name = parts[0] || "home";
    if (allowed.indexOf(name) === -1) name = "home";
    let entryId = null;
    if (name === "kb" || name === "builder") {
      entryId = parts.slice(1).join("/") || null;
    }
    return { name: name, entryId: entryId };
  }

  function startSearch() {
    closeSidebar();
    if (state.route.name === "kb" && !state.route.entryId) {
      focusKbSearch();
      return;
    }
    state.focusSearch = true;
    window.location.hash = "#/kb";
  }

  function focusKbSearch() {
    const input = document.getElementById("kbSearch");
    if (!input) {
      state.focusSearch = true;
      return;
    }
    state.focusSearch = false;
    input.focus();
    input.select();
    input.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function setView(className) {
    ui.view.className = className || "view";
  }

  /* ------------------------------------------------------------------ */
  /* Маршрутизация                                                       */
  /* ------------------------------------------------------------------ */

  function renderRoute() {
    const route = parseRoute();
    const previous = state.route || { name: null, entryId: null };
    state.route = route;
    closeSidebar();
    setActiveNav(route.name);
    document.body.dataset.view = route.name;

    if (route.name === "kb") {
      if (route.entryId) {
        const entry = state.entryById[route.entryId];
        if (!entry) {
          showToast("Материал не найден. Открыта база знаний.", "error");
          window.history.replaceState(null, "", "#/kb");
          state.route = { name: "kb", entryId: null };
          closeDrawerDom();
          renderKbView();
          ui.view.scrollTop = 0;
          setCrumbs([{ label: "База знаний" }]);
          return;
        }
        if (previous.name !== "kb") {
          renderKbView();
          ui.view.scrollTop = 0;
        }
        openDrawerFor(entry);
        return;
      }
      closeDrawerDom();
      if (previous.name !== "kb") {
        renderKbView();
        ui.view.scrollTop = 0;
      }
      setCrumbs([{ label: "База знаний" }]);
      if (state.focusSearch) focusKbSearch();
      return;
    }

    closeDrawerDom();

    if (route.name === "home") {
      renderHome();
      setCrumbs([{ label: "Обзор" }]);
      if (previous.name !== "home") ui.view.scrollTop = 0;
      if (previous.name === "schemes") refreshStatusAndRerender();
      return;
    }
    if (route.name === "tools") {
      renderTools();
      setCrumbs([{ label: "Инструменты" }]);
      if (previous.name !== "tools") ui.view.scrollTop = 0;
      if (previous.name === "schemes") refreshStatusAndRerender();
      return;
    }
    if (route.name === "builder") {
      if (route.entryId) {
        const entry = state.entryById[route.entryId];
        if (entry && entry.type === "function") setBuilderEntry(entry.id);
        else {
          showToast("Функция для конструктора не найдена.", "error");
          window.history.replaceState(null, "", "#/builder");
          state.route.entryId = null;
        }
      }
      if (!state.builder.entryId) setBuilderEntry(DEFAULT_BUILDER_ID);
      renderBuilder();
      const activeEntry = state.entryById[state.builder.entryId];
      setCrumbs([
        { label: "Инструменты", href: "#/tools" },
        { label: "Конструктор вызова" },
      ]);
      if (activeEntry) document.title = "Конструктор вызова — " + activeEntry.title + " — Штаб мода";
      if (previous.name !== "builder") ui.view.scrollTop = 0;
      return;
    }
    if (route.name === "audit") {
      renderAuditView();
      setCrumbs([
        { label: "Инструменты", href: "#/tools" },
        { label: "Проверка сценария" },
      ]);
      if (previous.name !== "audit") ui.view.scrollTop = 0;
      loadAudit();
      return;
    }
    if (route.name === "schemes") {
      renderSchemesView();
      setCrumbs([
        { label: "Инструменты", href: "#/tools" },
        { label: "СхемМастер" },
      ]);
      ui.view.scrollTop = 0;
      return;
    }
    renderHome();
  }

  async function refreshStatusAndRerender() {
    try {
      const data = await fetchJSON("/api/hub/status");
      state.schemaster = data.schemaster;
      Object.assign(state.stats, data.stats);
      updateSidebar();
      if (state.route.name === "home") {
        renderHome();
      } else if (state.route.name === "tools") {
        renderTools();
      }
    } catch (error) {
      // Состояние обновится при следующем явном действии; текущий экран не ломаем.
    }
  }

  /* ------------------------------------------------------------------ */
  /* Обзор                                                               */
  /* ------------------------------------------------------------------ */

  function renderHome() {
    setView("view");
    const stats = state.stats || {};
    const info = schemeStatusInfo(state.schemaster);
    const auditSummary = state.auditSummary || { total: 0, by_severity: {} };
    const bySeverity = auditSummary.by_severity || {};
    const totalIssues = auditSummary.total || 0;
    const auditTone = totalIssues > 0 ? "warn" : "ok";
    const auditText = totalIssues > 0
      ? "Найдено " + totalIssues + " " + plural(totalIssues, "замечание", "замечания", "замечаний") + ": " + (bySeverity.error || 0) + " " + plural(bySeverity.error || 0, "ошибка", "ошибки", "ошибок") + " и " + (bySeverity.warning || 0) + " " + plural(bySeverity.warning || 0, "предупреждение", "предупреждения", "предупреждений") + "."
      : "Явных проблем в вызовах не найдено.";
    const docCount = state.entries.length;

    ui.view.innerHTML = [
      '<div class="page home">',
      '  <section class="home-hero">',
      '    <div class="hero-copy">',
      '      <div class="eyebrow"><span class="eyebrow-dot"></span>Штаб команды · локальный центр</div>',
      '      <h1>Всё для мода —<br><em>в одном месте.</em></h1>',
      '      <p class="hero-lead">Справочник, который сверяется с кодом, инструменты для аккуратных вызовов и СхемМастер — без переключения между папками, чатами и старыми заметками.</p>',
      '      <div class="hero-actions">',
      '        <a class="btn btn-primary btn-lg" href="#/kb">Открыть базу знаний <span aria-hidden="true">→</span></a>',
      '        <a class="btn btn-ghost btn-lg" href="#/tools">К инструментам</a>',
      '      </div>',
      '      <div class="hero-meta">',
      '        <div><span>Сверено с кодом</span><b>' + esc(formatDateRu(state.knowledge.verified_at)) + '</b></div>',
      '        <div><span>В справочнике</span><b>' + stats.functions + ' ' + plural(stats.functions, "функция", "функции", "функций") + ' · ' + stats.articles + ' ' + plural(stats.articles, "статья", "статьи", "статей") + '</b></div>',
      '        <div><span>Версия базы</span><b>v' + esc(state.knowledge.version) + '</b></div>',
      '      </div>',
      '    </div>',
      '    <aside class="hero-pulse" aria-label="Пульс проекта">',
      '      <div class="pulse-head"><div><span class="kicker">Живые данные</span><h2>Пульс проекта</h2></div><span class="pulse-live"><span class="status-dot"></span>из файлов</span></div>',
      '      <div class="pulse-grid">',
      '        <div class="pulse-metric"><b>' + Number(stats.scheme_days || 0) + '</b><span>' + plural(stats.scheme_days || 0, "день", "дня", "дней") + ' в схеме</span></div>',
      '        <div class="pulse-metric"><b>' + Number(stats.scheme_nodes || 0) + '</b><span>' + plural(stats.scheme_nodes || 0, "узел", "узла", "узлов") + ' сюжета</span></div>',
      '        <div class="pulse-metric"><b>' + Number(stats.scheme_edges || 0) + '</b><span>' + plural(stats.scheme_edges || 0, "связь", "связи", "связей") + ' между ними</span></div>',
      '        <div class="pulse-metric"><b>' + Number(stats.functions || 0) + '</b><span>' + plural(stats.functions || 0, "функция", "функции", "функций") + ' в справочнике</span></div>',
      '      </div>',
      '      <div class="pulse-status" data-tone="' + esc(info.tone) + '"><span class="status-dot"></span><div><strong>' + esc(info.title) + '</strong><span>' + esc(info.detail) + '</span></div></div>',
      '    </aside>',
      '  </section>',

      '  <section class="home-section">',
      '    <div class="section-head"><div><span class="kicker">Рабочий стол</span><h2>Три входа в проект</h2></div></div>',
      '    <div class="desk-grid">',
      '      <a class="desk-card" data-color="gold" href="#/kb">',
      '        <div class="desk-top"><span class="desk-icon">' + ICONS.book + '</span><span class="desk-index">01 / KNOWLEDGE</span></div>',
      '        <h3>Справочник, который не врёт</h3>',
      '        <p>Функции, параметры, живые примеры и предупреждения. Всё сверено с исходниками, а не с устаревшим черновиком.</p>',
      '        <div class="desk-meta"><span>' + docCount + ' ' + plural(docCount, "материал", "материала", "материалов") + ' · поиск и фильтры</span><span class="arrow" aria-hidden="true">→</span></div>',
      '      </a>',
      '      <a class="desk-card" data-color="teal" href="#/schemes">',
      '        <div class="desk-top"><span class="desk-icon">' + ICONS.graph + '</span><span class="desk-index">02 / SCHEME</span></div>',
      '        <h3>СхемМастер</h3>',
      '        <p>Визуальный редактор схемы прохождений. Открывается здесь же и по-прежнему запекается в мод одной кнопкой.</p>',
      '        <div class="desk-meta"><span>' + esc(info.badge) + ' · ' + Number(stats.scheme_nodes || 0) + ' ' + plural(stats.scheme_nodes || 0, "узел", "узла", "узлов") + '</span><span class="arrow" aria-hidden="true">→</span></div>',
      '      </a>',
      '      <a class="desk-card" data-color="rose" href="#/tools">',
      '        <div class="desk-top"><span class="desk-icon">' + ICONS.tools + '</span><span class="desk-index">03 / TOOLKIT</span></div>',
      '        <h3>Проверить перед коммитом</h3>',
      '        <p>Конструктор соберёт строку вызова, а проверка сценария найдёт пропущенный $, неверные ключи и опасные значения.</p>',
      '        <div class="desk-meta"><span>Конструктор · проверка · СхемМастер</span><span class="arrow" aria-hidden="true">→</span></div>',
      '      </a>',
      '    </div>',
      '  </section>',

      '  <div class="home-bottom">',
      '    <section class="home-note">',
      '      <span class="kicker">Правило, которое экономит вечер</span>',
      '      <h3>Сначала <code>$</code>, потом скобки.</h3>',
      '      <p>Любая функция Python из справочника вызывается из сценария отдельной строкой с <code>$</code>. Даже если аргументов нет, круглые скобки обязательны.</p>',
      '      <div class="code-box"><pre><code>$ wnfh_set_time("sunset")</code></pre></div>',
      '      <a class="text-link" href="#/kb/rules">Все правила вызова →</a>',
      '    </section>',
      '    <section class="home-update">',
      '      <span class="kicker">Документация · v' + esc(state.knowledge.version) + '</span>',
      '      <h3>Что нового в справочнике</h3>',
      '      <ul class="update-list">',
      '        <li>Исправлены описания FlagSet, get_achievement, slot data, getChoice и таймскипа.</li>',
      '        <li>Добавлены команды дневника и галереи, которых не было в черновике.</li>',
      '        <li>Появились конструктор вызова и проверка сценария.</li>',
      '      </ul>',
      '      <a class="text-link" href="#/kb/changes">Полный список изменений →</a>',
      '    </section>',
      '  </div>',
      '</div>',
    ].join("");
  }

  /* ------------------------------------------------------------------ */
  /* База знаний                                                         */
  /* ------------------------------------------------------------------ */

  function kbEntriesFiltered() {
    const query = Core.normalizeSearch(state.kb.query);
    const tokens = query.split(" ").filter(Boolean);
    return state.entries.filter(function (entry) {
      if (state.kb.category !== "all" && entry.category !== state.kb.category) return false;
      if (!tokens.length) return true;
      const haystack = entrySearchText(entry);
      return tokens.every(function (token) { return haystack.indexOf(token) !== -1; });
    });
  }

  function kbCounts() {
    const counts = { all: state.entries.length };
    state.categories.forEach(function (cat) { counts[cat.id] = 0; });
    state.entries.forEach(function (entry) {
      counts[entry.category] = (counts[entry.category] || 0) + 1;
    });
    return counts;
  }

  function kbChipsMarkup() {
    const counts = kbCounts();
    const chips = [
      '<button type="button" class="chip' + (state.kb.category === "all" ? " is-active" : "") + '" data-kb-category="all">Все <span>' + counts.all + "</span></button>",
    ];
    state.categories.forEach(function (cat) {
      if (!counts[cat.id]) return;
      chips.push(
        '<button type="button" class="chip' + (state.kb.category === cat.id ? " is-active" : "") + '" data-kb-category="' + esc(cat.id) + '">' +
        esc(cat.title) + " <span>" + counts[cat.id] + "</span></button>"
      );
    });
    return chips.join("");
  }

  function renderCodeBlock(code, caption, withCopy) {
    const copy = withCopy === false ? "" : '<button type="button" class="copy-btn" data-copy="' + esc(encodeURIComponent(code)) + '" title="Скопировать пример">' + ICONS.copy + "Копировать</button>";
    return [
      '<div class="code-wrap">',
      caption ? '<p class="code-caption">' + esc(caption) + "</p>" : "",
      '<div class="code-box">' + copy + "<pre><code>" + esc(code) + "</code></pre></div>",
      "</div>",
    ].join("");
  }

  function renderTable(headers, rows) {
    return [
      '<div class="table-wrap"><table class="doc-table"><thead><tr>',
      headers.map(function (cell) { return "<th>" + inline(cell) + "</th>"; }).join(""),
      "</tr></thead><tbody>",
      rows.map(function (row) {
        return "<tr>" + row.map(function (cell) { return "<td>" + inline(cell) + "</td>"; }).join("") + "</tr>";
      }).join(""),
      "</tbody></table></div>",
    ].join("");
  }

  function renderBlocks(blocks) {
    return (blocks || []).map(function (block) {
      if (block.kind === "p") return '<p class="doc-p">' + inline(block.text) + "</p>";
      if (block.kind === "h") return '<h2 class="doc-h">' + inline(block.text) + "</h2>";
      if (block.kind === "list") {
        return '<ul class="doc-list">' + (block.items || []).map(function (item) {
          return "<li>" + inline(item) + "</li>";
        }).join("") + "</ul>";
      }
      if (block.kind === "code") return renderCodeBlock(block.code || "", block.caption || "");
      if (block.kind === "callout") {
        const tone = block.tone === "warning" ? "warning" : block.tone === "success" ? "success" : "info";
        const symbol = tone === "warning" ? "!" : tone === "success" ? "✓" : "i";
        return '<div class="callout callout-' + tone + '"><div class="callout-icon" aria-hidden="true">' + symbol + '</div><div><p class="callout-title">' + inline(block.title || "") + '</p><p>' + inline(block.text || "") + "</p></div></div>";
      }
      if (block.kind === "table") return renderTable(block.headers || [], block.rows || []);
      return "";
    }).join("");
  }

  function renderKbCard(entry) {
    const cat = categoryOf(entry);
    const isFunction = entry.type === "function";
    const title = isFunction
      ? "<code>" + esc(entry.title) + "</code>"
      : esc(entry.title);
    const fileName = isFunction && entry.source && entry.source.path && entry.source.path !== "Ren'Py API"
      ? entry.source.path.split("/").pop()
      : (isFunction ? "Ren'Py API" : "Материал базы");
    return [
      '<button type="button" class="kb-card" data-entry="' + esc(entry.id) + '" style="--accent:' + esc(cat.accent) + '">',
      '  <span class="kb-card-top"><span class="kb-card-cat">' + esc(cat.title) + '</span><span class="kb-card-kind">' + esc(kindShort(entry)) + "</span></span>",
      '  <span class="kb-card-title">' + title + "</span>",
      '  <p>' + inline(entry.summary || "") + "</p>",
      '  <span class="kb-card-foot"><span>' + esc(fileName) + '</span><span class="kb-card-open">Открыть →</span></span>',
      "</button>",
    ].join("");
  }

  function renderKbGroup(cat, items) {
    return [
      '<section class="kb-group">',
      '  <div class="kb-group-head"><div class="kb-group-title"><span class="dot" style="background:' + esc(cat.accent) + '"></span><h2>' + esc(cat.title) + '</h2></div><span class="kb-group-count">' + items.length + " " + plural(items.length, "материал", "материала", "материалов") + "</span></div>",
      '  <p class="kb-group-desc">' + inline(cat.description || "") + "</p>",
      '  <div class="kb-grid">' + items.map(renderKbCard).join("") + "</div>",
      "</section>",
    ].join("");
  }

  function renderKbList() {
    const chips = document.getElementById("kbChips");
    const meta = document.getElementById("kbMeta");
    const list = document.getElementById("kbList");
    if (!chips || !meta || !list) return;

    chips.innerHTML = kbChipsMarkup();
    const filtered = kbEntriesFiltered();
    const query = state.kb.query.trim();
    const activeCat = state.kb.category !== "all" ? state.categoryById[state.kb.category] : null;

    const metaParts = [];
    metaParts.push("<strong>" + filtered.length + "</strong> " + plural(filtered.length, "материал", "материала", "материалов"));
    if (query) metaParts.push("по запросу <code>" + esc(query) + "</code>");
    if (activeCat) metaParts.push("в разделе «" + esc(activeCat.title) + "»");
    meta.innerHTML = metaParts.join(" · ");

    const clear = document.getElementById("kbClear");
    if (clear) clear.hidden = !state.kb.query;

    if (!filtered.length) {
      list.innerHTML = [
        '<div class="empty-state kb-empty">',
        "  <h3>Ничего не найдено</h3>",
        "  <p>Попробуйте другое слово, имя функции или сбросьте фильтр. Например, ищите <code>FlagSet</code>, <code>канал</code> или <code>дневник</code>.</p>",
        '  <button type="button" class="btn btn-soft btn-small" data-kb-reset>Сбросить поиск и фильтры</button>',
        "</div>",
      ].join("");
      return;
    }

    if (query) {
      list.innerHTML = '<div class="kb-grid">' + filtered.map(renderKbCard).join("") + "</div>";
      return;
    }
    if (activeCat) {
      list.innerHTML = renderKbGroup(activeCat, filtered);
      return;
    }
    list.innerHTML = state.categories.map(function (cat) {
      const items = filtered.filter(function (entry) { return entry.category === cat.id; });
      return items.length ? renderKbGroup(cat, items) : "";
    }).join("");
  }

  function renderKbView() {
    setView("view");
    ui.view.innerHTML = [
      '<div class="page kb-page">',
      '  <section class="page-head">',
      '    <div class="eyebrow"><span class="eyebrow-dot"></span>База знаний · v' + esc(state.knowledge.version) + "</div>",
      '    <h1 class="page-title">Справочник,<br><em>сверенный с кодом.</em></h1>',
      '    <p class="page-lead">' + inline(state.knowledge.intro) + ' Ищите по имени функции, тегу, сообщению об ошибке или описанию. У каждой функции есть сигнатура, параметры, примеры и ссылка на исходник.</p>',
      '    <div class="kb-controls">',
      '      <div class="search-field">',
      '        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.7" cy="10.7" r="6"/><path d="m15.3 15.3 4.4 4.4"/></svg>',
      '        <input id="kbSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Имя функции, тег, ошибка или фраза…" aria-label="Поиск по базе знаний" value="' + esc(state.kb.query) + '">',
      '        <button type="button" class="kb-clear" id="kbClear" aria-label="Очистить поиск"' + (state.kb.query ? "" : " hidden") + '>×</button>',
      '      </div>',
      '    </div>',
      '    <div class="chips" id="kbChips" role="group" aria-label="Разделы базы знаний"></div>',
      '  </section>',
      '  <div class="kb-meta" id="kbMeta"></div>',
      '  <div class="kb-list" id="kbList"></div>',
      "</div>",
    ].join("");
    ui.kbSearch = document.getElementById("kbSearch");
    renderKbList();
  }

  /* ------------------------------------------------------------------ */
  /* Карточка материала и drawer                                         */
  /* ------------------------------------------------------------------ */

  function paramsTable(params) {
    const rows = (params || []).map(function (param) {
      const defaultCell = param.required
        ? '<span class="param-required">обязательно</span>'
        : "<code>" + esc(param.default_label || "—") + "</code>";
      return "<tr>" +
        "<td><code>" + esc(param.name) + "</code></td>" +
        '<td class="param-type">' + inline(param.type_label || "") + "</td>" +
        '<td class="param-default">' + defaultCell + "</td>" +
        "<td>" + inline(param.description || "") + "</td>" +
        "</tr>";
    }).join("");
    return [
      '<div class="table-wrap"><table class="doc-table param-table"><thead><tr>',
      "<th>Параметр</th><th>Тип</th><th>По умолчанию</th><th>Описание</th>",
      "</tr></thead><tbody>" + rows + "</tbody></table></div>",
    ].join("");
  }

  function relatedSection(entry) {
    const related = state.entries.filter(function (item) {
      return item.category === entry.category && item.id !== entry.id;
    }).slice(0, 6);
    if (!related.length) return "";
    return [
      '<section class="doc-section">',
      '  <h3 class="doc-section-title">Рядом в разделе</h3>',
      '  <div class="related-list">',
      related.map(function (item) {
        return '<button type="button" class="related-chip" data-goto-entry="' + esc(item.id) + '">' + esc(item.title) + "</button>";
      }).join(""),
      "  </div>",
      "</section>",
    ].join("");
  }

  function renderDrawerContent(entry) {
    const cat = categoryOf(entry);
    const isFunction = entry.type === "function";
    const parts = [];

    parts.push('<div class="drawer-backdrop" data-drawer-close></div>');
    parts.push('<aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawerTitle">');
    parts.push('<div class="drawer-top">');
    parts.push('  <div class="drawer-top-meta"><span class="drawer-kind">' + esc(kindLabel(entry)) + '</span><span class="drawer-category">' + esc(cat.title) + "</span></div>");
    parts.push('  <button type="button" class="icon-button drawer-close" data-drawer-close aria-label="Закрыть материал">×</button>');
    parts.push("</div>");
    parts.push('<div class="drawer-scroll">');
    parts.push('<div class="drawer-heading">');
    if (isFunction) {
      parts.push('  <h2 class="drawer-signature" id="drawerTitle"><code>' + esc(entry.signature) + "</code></h2>");
    } else {
      parts.push('  <h1 class="drawer-title" id="drawerTitle">' + esc(entry.title) + "</h1>");
    }
    parts.push('  <p class="drawer-lead">' + inline(entry.summary || "") + "</p>");
    parts.push("</div>");

    if (isFunction) {
      if (entry.description) parts.push('<p class="doc-p">' + inline(entry.description) + "</p>");
      if (entry.kind === "screen") {
        parts.push('<div class="callout callout-info"><div class="callout-icon" aria-hidden="true">i</div><div><p class="callout-title">Это экран, а не Python-функция</p><p>Вызывайте через <code>call screen</code>. Знак <code>$</code> перед таким вызовом не ставится.</p></div></div>');
      }
      parts.push('<div class="drawer-actions">');
      parts.push('  <a class="btn btn-primary btn-small" href="#/builder/' + encodeURIComponent(entry.id) + '">Собрать вызов в конструкторе →</a>');
      parts.push('  <a class="btn btn-ghost btn-small" href="#/kb">← Ко всем материалам</a>');
      parts.push("</div>");

      if (entry.params && entry.params.length) {
        parts.push('<section class="doc-section"><h3 class="doc-section-title">Параметры</h3>' + paramsTable(entry.params) + "</section>");
      }
      if (entry.returns) {
        parts.push('<section class="doc-section"><h3 class="doc-section-title">Что возвращает</h3><div class="returns-box"><strong>Результат</strong><span>' + inline(entry.returns) + "</span></div></section>");
      }
      if (entry.examples && entry.examples.length) {
        parts.push('<section class="doc-section"><h3 class="doc-section-title">Примеры</h3>');
        entry.examples.forEach(function (example) {
          parts.push(renderCodeBlock(example.code || "", example.caption || ""));
        });
        parts.push("</section>");
      }
      if (entry.notes && entry.notes.length) {
        parts.push('<section class="doc-section"><h3 class="doc-section-title">Важно знать</h3><ul class="notes-list">');
        entry.notes.forEach(function (note) { parts.push("<li>" + inline(note) + "</li>"); });
        parts.push("</ul></section>");
      }
      if (entry.source) {
        const line = entry.source.line ? ":" + entry.source.line : "";
        parts.push('<div class="doc-source"><span class="doc-source-label">Исходник</span><code>' + esc((entry.source.path || "") + line) + "</code></div>");
      }
      const related = relatedSection(entry);
      if (related) parts.push(related);
    } else {
      parts.push(renderBlocks(entry.blocks || []));
      const related = relatedSection(entry);
      if (related) parts.push(related);
    }

    parts.push("</div>");
    parts.push("</aside>");
    return parts.join("");
  }

  function openDrawerFor(entry) {
    state.drawerEntry = entry;
    ui.drawerRoot.innerHTML = renderDrawerContent(entry);
    ui.app.inert = true;
    document.body.classList.add("drawer-open");
    setCrumbs([
      { label: "База знаний", href: "#/kb" },
      { label: entry.title },
    ]);
    const close = ui.drawerRoot.querySelector(".drawer-close");
    if (close) close.focus({ preventScroll: true });
    document.title = entry.title + " — База знаний — Штаб мода";
  }

  function closeDrawerDom() {
    state.drawerEntry = null;
    ui.drawerRoot.innerHTML = "";
    ui.app.inert = false;
    document.body.classList.remove("drawer-open");
    document.title = "Штаб мода — Мы не отсюда";
  }

  function closeDrawerRoute() {
    if (state.route.name === "kb" && state.route.entryId) {
      window.location.hash = "#/kb";
    } else {
      closeDrawerDom();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Инструменты                                                         */
  /* ------------------------------------------------------------------ */

  function characterOptions() {
    const catalog = state.catalog || {};
    const characters = Array.isArray(catalog.characters) ? catalog.characters.slice() : [];
    const order = Array.isArray(catalog.relationship_tags) ? catalog.relationship_tags : [];
    const rank = {};
    order.forEach(function (tag, index) { rank[tag] = index; });
    characters.sort(function (left, right) {
      const leftRank = rank[left.tag] === undefined ? 1000 : rank[left.tag];
      const rightRank = rank[right.tag] === undefined ? 1000 : rank[right.tag];
      if (leftRank !== rightRank) return leftRank - rightRank;
      return String(left.name || "").localeCompare(String(right.name || ""), "ru");
    });
    return characters;
  }

  function renderTools() {
    setView("view");
    const stats = state.stats || {};
    const info = schemeStatusInfo(state.schemaster);
    const audit = state.auditSummary || { total: 0, by_severity: {} };
    const totalIssues = audit.total || 0;
    const issueTone = totalIssues > 0 ? "warn" : "ok";
    const issueBadge = totalIssues > 0
      ? totalIssues + " " + plural(totalIssues, "замечание", "замечания", "замечаний")
      : "Замечаний нет";

    ui.view.innerHTML = [
      '<div class="page tools-page">',
      '  <section class="page-head">',
      '    <div class="eyebrow"><span class="eyebrow-dot"></span>Инструменты команды</div>',
      '    <h1 class="page-title">Рабочие помощники<br><em>под рукой.</em></h1>',
      '    <p class="page-lead">Один набор инструментов для сценариста, режиссёра и разработчика. Штаб только читает файлы; менять проект схемы может лишь СхемМастер — и только по вашим явным действиям.</p>',
      "  </section>",
      '  <div class="tools-grid">',
      '    <a class="tool-card tool-card-main" href="#/schemes">',
      '      <div class="tool-top"><span class="tool-icon">' + ICONS.graph + '</span><span class="status-pill tone-' + esc(info.tone) + '"><span class="dot"></span>' + esc(info.badge) + "</span></div>",
      '      <span class="kicker">Визуальный редактор</span>',
      "      <h2>СхемМастер</h2>",
      "      <p>Тот же редактор схемы прохождения: обновление из сценария, ручные связи, раскладка и запекание в мод. Открывается внутри Штаба без второй копии проекта.</p>",
      '      <div class="tool-stats">',
      '        <div><b>' + Number(stats.scheme_days || 0) + '</b><span>' + plural(stats.scheme_days || 0, "день", "дня", "дней") + '</span></div>',
      '        <div><b>' + Number(stats.scheme_nodes || 0) + '</b><span>' + plural(stats.scheme_nodes || 0, "узел", "узла", "узлов") + '</span></div>',
      '        <div><b>' + Number(stats.scheme_edges || 0) + '</b><span>' + plural(stats.scheme_edges || 0, "связь", "связи", "связей") + '</span></div>',
      "      </div>",
      '      <div class="tool-cta"><span>Открыть редактор</span><span class="arrow" aria-hidden="true">→</span></div>',
      "    </a>",

      '    <a class="tool-card tool-card-builder" href="#/builder">',
      '      <div class="tool-top"><span class="tool-icon">' + ICONS.code + '</span><span class="status-pill tone-ok"><span class="dot"></span>Локально</span></div>',
      '      <span class="kicker">Без ошибок в синтаксисе</span>',
      "      <h2>Конструктор вызова</h2>",
      "      <p>Выберите функцию, заполните параметры и получите готовую строку для сценария: с нужным <code>$</code>, кавычками, словарём или вызовом экрана.</p>",
      '      <div class="tool-stats"><div><b>' + Number(stats.functions || 0) + '</b><span>' + plural(stats.functions || 0, "функция", "функции", "функций") + ' на выбор</span></div></div>',
      '      <div class="tool-cta"><span>Открыть конструктор</span><span class="arrow" aria-hidden="true">→</span></div>',
      "    </a>",

      '    <a class="tool-card tool-card-audit" href="#/audit">',
      '      <div class="tool-top"><span class="tool-icon">' + ICONS.shield + '</span><span class="status-pill tone-' + esc(issueTone) + '"><span class="dot"></span>' + esc(issueBadge) + "</span></div>",
      '      <span class="kicker">Только чтение</span>',
      "      <h2>Проверка сценария</h2>",
      "      <p>Ищет пропущенный <code>$</code>, неверные значения времени, строки вместо режимов и списков, неизвестные ключи и другие характерные ошибки в файлах <code>scripts/days</code>.</p>",
      '      <div class="tool-stats"><div><b>' + (state.stats && state.stats.functions ? state.stats.functions : 27) + '</b><span>функций в правилах</span></div></div>',
      '      <div class="tool-cta"><span>Проверить сценарий</span><span class="arrow" aria-hidden="true">→</span></div>',
      "    </a>",
      "  </div>",

      '  <section class="workflow">',
      '    <div class="workflow-number" aria-hidden="true">1</div>',
      "    <div>",
      '      <span class="kicker">Безопасный порядок работы</span>',
      "      <h3>Сначала собрать, потом проверить, потом записать в мод.</h3>",
      "      <p>Обновите схему из сценария в СхемМастере, проверьте изменения и запеките результат в мод. Если сценарий изменился после генерации, запекание остановится и попросит сначала обновить проект — старая схема случайно не попадёт в игру.</p>",
      "    </div>",
      "  </section>",
      "</div>",
    ].join("");
  }

  /* ------------------------------------------------------------------ */
  /* Конструктор вызова                                                  */
  /* ------------------------------------------------------------------ */

  function resetBuilderState(entry) {
    state.builder.values = Core.initialValues(entry);
    state.builder.showAll = false;
    state.builder.format = entry.format === "expression" ? "expression" : (entry.kind === "screen" ? "screen" : "statement");
    state.builder.errors = {};
    state.builder.lastCode = "";
  }

  function setBuilderEntry(entryId) {
    const entry = state.entryById[entryId];
    if (!entry || entry.type !== "function") return false;
    if (state.builder.entryId === entryId) return false;
    state.builder.entryId = entryId;
    resetBuilderState(entry);
    return true;
  }

  function builderOptionsMarkup() {
    return state.categories.map(function (cat) {
      const functions = state.functions.filter(function (entry) { return entry.category === cat.id; });
      if (!functions.length) return "";
      return '<optgroup label="' + esc(cat.title) + '">' +
        functions.map(function (entry) {
          return '<option value="' + esc(entry.id) + '"' + (entry.id === state.builder.entryId ? " selected" : "") + ">" + esc(entry.title) + "</option>";
        }).join("") +
        "</optgroup>";
    }).join("");
  }

  function renderBuilder() {
    setView("view");
    const entry = state.entryById[state.builder.entryId];
    if (!entry) return;
    ui.view.innerHTML = [
      '<div class="page builder-page">',
      '  <section class="page-head">',
      '    <div class="eyebrow"><span class="eyebrow-dot"></span>Инструменты · конструктор вызова</div>',
      '    <h1 class="page-title">Соберите вызов<br><em>без лишних кавычек.</em></h1>',
      '    <p class="page-lead">Форма знает сигнатуры, значения по умолчанию и типы из справочника. Слева — параметры, справа — готовый фрагмент, который можно скопировать в <code>.rpy</code>.</p>',
      "  </section>",
      '  <div class="builder-layout">',
      '    <section class="panel builder-form-panel" aria-label="Параметры вызова">',
      '      <div class="builder-select-row">',
      '        <label>Функция<select class="input-control" id="builderSelect">' + builderOptionsMarkup() + "</select></label>",
      '        <a class="text-link" id="builderDocLink" href="#/kb/' + encodeURIComponent(entry.id) + '">Открыть в базе знаний →</a>',
      "      </div>",
      '      <div class="builder-entry-info" id="builderEntryInfo"></div>',
      '      <div id="builderFormat"></div>',
      '      <div class="builder-fields" id="builderFields"></div>',
      '      <div class="builder-options">',
      '        <label class="toggle"><input type="checkbox" id="builderShowAll"><span>Показывать в вызове даже те необязательные параметры, которые остаются со значением по умолчанию.</span></label>',
      "      </div>",
      "    </section>",

      '    <aside class="panel builder-preview" aria-label="Готовый фрагмент">',
      '      <div class="preview-head">',
      '        <div><span class="kicker">Результат</span><h2>Готовый фрагмент</h2></div>',
      '        <button type="button" class="btn btn-soft btn-small" id="builderCopy" disabled>Копировать</button>',
      "      </div>",
      '      <div class="preview-box is-empty" id="builderPreviewBox"><pre><code id="builderCode">Заполните форму — и здесь появится готовый фрагмент.</code></pre></div>',
      '      <p class="builder-error" id="builderError" hidden></p>',
      '      <p class="preview-note">В коротком режиме необязательные параметры со значениями по умолчанию не попадают в вызов. Измените поле — и параметр появится в виде <code>имя=значение</code>. Для выражений в условиях выберите режим «Выражение».</p>',
      '      <div class="preview-actions"><a class="text-link" href="#/kb/rules">Правила вызова →</a><a class="text-link" href="#/kb/troubleshooting">Если что-то не работает →</a></div>',
      "    </aside>",
      "  </div>",
      "</div>",
    ].join("");

    ui.builderSelect = document.getElementById("builderSelect");
    ui.builderShowAll = document.getElementById("builderShowAll");
    ui.builderFields = document.getElementById("builderFields");
    ui.builderShowAll.checked = state.builder.showAll;
    ui.builderSelect.addEventListener("change", function (event) {
      const nextId = event.target.value;
      if (!setBuilderEntry(nextId)) return;
      state.route.entryId = nextId;
      window.history.replaceState(null, "", "#/builder/" + encodeURIComponent(nextId));
      const nextEntry = state.entryById[nextId];
      if (nextEntry) document.title = "Конструктор вызова — " + nextEntry.title + " — Штаб мода";
      renderBuilderFields();
    });
    ui.builderShowAll.addEventListener("change", function (event) {
      state.builder.showAll = Boolean(event.target.checked);
      updateBuilderPreview();
    });
    ui.builderFields.addEventListener("input", function (event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.tagName === "SELECT") return;
      handleBuilderFieldEvent(target);
    });
    ui.builderFields.addEventListener("change", function (event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.tagName !== "SELECT") return;
      handleBuilderFieldEvent(target);
    });

    renderBuilderFields();
  }

  function renderBuilderEntryInfo(entry) {
    const container = document.getElementById("builderEntryInfo");
    if (!container) return;
    const cat = categoryOf(entry);
    const docLink = document.getElementById("builderDocLink");
    if (docLink) docLink.setAttribute("href", "#/kb/" + encodeURIComponent(entry.id));
    container.innerHTML = [
      '<div class="builder-entry-top"><span class="status-pill tone-neutral"><span class="dot"></span>' + esc(kindLabel(entry)) + '</span><span>' + esc(cat.title) + "</span></div>",
      "<p>" + inline(entry.summary || "") + "</p>",
    ].join("");
  }

  function renderBuilderFormat() {
    const container = document.getElementById("builderFormat");
    const entry = state.entryById[state.builder.entryId];
    if (!container || !entry) return;
    if (entry.kind === "screen") {
      container.innerHTML = '<span class="format-note">Вызов экрана: <code>call screen</code>, без <code>$</code>.</span>';
      return;
    }
    if (entry.format !== "expression") {
      container.innerHTML = '<span class="format-note">Готовый фрагмент будет строкой с <code>$</code> для отдельной строки сценария.</span>';
      return;
    }
    const current = state.builder.format === "statement" ? "statement" : "expression";
    container.innerHTML = [
      '<div class="segmented" role="group" aria-label="Формат выражения">',
      '  <button type="button" data-builder-format="expression" class="' + (current === "expression" ? "is-active" : "") + '">Выражение</button>',
      '  <button type="button" data-builder-format="statement" class="' + (current === "statement" ? "is-active" : "") + '">$ строка</button>',
      "</div>",
    ].join("");
  }

  function builderFieldHead(param, id) {
    const label = id
      ? '<label for="' + esc(id) + '"><code>' + esc(param.name) + "</code></label>"
      : '<span class="field-label"><code>' + esc(param.name) + "</code></span>";
    const badge = param.required
      ? '<span class="field-req">обязательно</span>'
      : '<span>по умолчанию: ' + esc(param.default_label || "—") + "</span>";
    return '<div class="field-head">' + label + '<div class="field-meta"><span>' + inline(param.type_label || "") + "</span>" + badge + "</div></div>";
  }

  function selectOptions(options, selected, blankLabel) {
    const parts = [];
    if (blankLabel !== undefined && blankLabel !== null) {
      parts.push('<option value=""' + (!selected ? " selected" : "") + ">" + esc(blankLabel) + "</option>");
    }
    (options || []).forEach(function (option) {
      const value = String(option);
      parts.push('<option value="' + esc(value) + '"' + (value === String(selected) ? " selected" : "") + ">" + esc(value) + "</option>");
    });
    return parts.join("");
  }

  function builderFieldHtml(entry, param) {
    const name = param.name;
    const id = "bf_" + name;
    const value = state.builder.values[name];
    const control = param.control || "string";
    const label = param.required
      ? '<span class="field-req">обязательно</span>'
      : '<span>по умолчанию: ' + esc(param.default_label || "—") + "</span>";
    const labelHtml = control === "dict_points"
      ? '<span class="field-label"><code>' + esc(name) + "</code></span>"
      : '<label for="' + esc(id) + '"><code>' + esc(name) + "</code></label>";
    const parts = [];
    parts.push('<div class="form-field" data-param="' + esc(name) + '"' + (control === "dict_points" ? ' data-dict-field="' + esc(name) + '"' : "") + ">");
    parts.push('<div class="field-head">' + labelHtml + '<div class="field-meta"><span>' + inline(param.type_label || "") + "</span>" + label + "</div></div>");

    if (control === "string" || control === "text_opt") {
      parts.push('<input class="input-control" id="' + esc(id) + '" type="text" data-param="' + esc(name) + '" value="' + esc(value) + '" placeholder="' + (control === "text_opt" ? "не указывать" : "Введите значение") + '" autocomplete="off" spellcheck="false">');
    } else if (control === "number" || control === "float" || control === "int") {
      const attrs = [];
      if (param.min !== undefined && param.min !== null) attrs.push('min="' + esc(param.min) + '"');
      if (param.max !== undefined && param.max !== null) attrs.push('max="' + esc(param.max) + '"');
      if (param.step !== undefined && param.step !== null) attrs.push('step="' + esc(param.step) + '"');
      parts.push('<input class="input-control" id="' + esc(id) + '" type="number" inputmode="decimal" data-param="' + esc(name) + '" value="' + esc(value) + '" ' + attrs.join(" ") + ">");
    } else if (control === "enum_string") {
      const blank = (!param.required && (param.default === null || param.default === undefined)) ? "— не указывать —" : undefined;
      parts.push('<select class="input-control" id="' + esc(id) + '" data-param="' + esc(name) + '">' + selectOptions(param.options || [], value, blank) + "</select>");
    } else if (control === "enum_raw" || control === "transition") {
      parts.push('<select class="input-control" id="' + esc(id) + '" data-param="' + esc(name) + '">' + selectOptions(param.options || [], value) + "</select>");
    } else if (control === "spd_number") {
      parts.push('<input class="input-control" id="' + esc(id) + '" type="text" inputmode="decimal" data-param="' + esc(name) + '" value="' + esc(value) + '" placeholder="False или целое число" autocomplete="off" spellcheck="false">');
    } else if (control === "list_expr") {
      parts.push('<textarea class="input-control" id="' + esc(id) + '" data-param="' + esc(name) + '" rows="3" spellcheck="false" placeholder="wnfh_sfx_list[&quot;meow1&quot;]&#10;wnfh_sfx_list[&quot;meow2&quot;]">' + esc(value) + "</textarea>");
    } else if (control === "flag_value") {
      const flag = value && typeof value === "object" ? value : { kind: "bool", value: true };
      parts.push('<div class="flag-value-row">');
      parts.push('<select class="input-control" data-param="' + esc(name) + '" data-role="flag-kind" aria-label="Вид значения флага">');
      parts.push('<option value="bool"' + (flag.kind === "bool" ? " selected" : "") + ">True / False</option>");
      parts.push('<option value="string"' + (flag.kind === "string" ? " selected" : "") + ">Строка</option>");
      parts.push("</select>");
      if (flag.kind === "string") {
        parts.push('<input class="input-control" type="text" data-param="' + esc(name) + '" data-role="flag-string" value="' + esc(flag.value) + '" placeholder="строковое значение" autocomplete="off" spellcheck="false" aria-label="Строковое значение флага">');
      } else {
        parts.push('<select class="input-control" data-param="' + esc(name) + '" data-role="flag-bool" aria-label="Логическое значение флага">');
        parts.push('<option value="true"' + (flag.value ? " selected" : "") + ">True</option>");
        parts.push('<option value="false"' + (!flag.value ? " selected" : "") + ">False</option>");
        parts.push("</select>");
      }
      parts.push("</div>");
    } else if (control === "dict_points") {
      const rows = Array.isArray(value) ? value : [];
      const options = characterOptions();
      const used = {};
      rows.forEach(function (row) { used[row.key] = true; });
      parts.push('<div class="dict-rows" data-dict-field="' + esc(name) + '">');
      rows.forEach(function (row, index) {
        parts.push('<div class="dict-row">');
        parts.push('<select class="input-control" data-param="' + esc(name) + '" data-role="dict-key" data-dict-index="' + index + '" aria-label="Тег персонажа">');
        let hasCurrent = false;
        options.forEach(function (character) {
          if (character.tag === row.key) hasCurrent = true;
          const disabled = used[character.tag] && character.tag !== row.key;
          parts.push('<option value="' + esc(character.tag) + '"' + (character.tag === row.key ? " selected" : "") + (disabled ? " disabled" : "") + ">" + esc(character.name) + " · " + esc(character.tag) + "</option>");
        });
        if (!hasCurrent && row.key) {
          parts.push('<option value="' + esc(row.key) + '" selected>' + esc(row.key) + " (вне списка)</option>");
        }
        parts.push("</select>");
        parts.push('<input class="input-control" type="number" step="1" inputmode="numeric" data-param="' + esc(name) + '" data-role="dict-value" data-dict-index="' + index + '" value="' + esc(row.value) + '" aria-label="Очки персонажа">');
        parts.push('<button type="button" class="icon-button dict-remove" data-dict-remove="' + index + '" aria-label="Удалить персонажа">×</button>');
        parts.push("</div>");
      });
      parts.push("</div>");
      const allUsed = options.length > 0 && rows.length >= options.length;
      parts.push('<button type="button" class="btn btn-ghost btn-small btn-add" id="builderAddPoint"' + (allUsed ? " disabled" : "") + ">+ Добавить персонажа</button>");
    } else {
      parts.push('<input class="input-control" id="' + esc(id) + '" type="text" data-param="' + esc(name) + '" value="' + esc(value) + '" autocomplete="off">');
    }

    parts.push('<p class="field-help">' + inline(param.description || "") + "</p>");
    parts.push('<p class="field-error" role="alert"></p>');
    parts.push("</div>");
    return parts.join("");
  }

  function renderBuilderFields() {
    const entry = state.entryById[state.builder.entryId];
    if (!entry) return;
    if (ui.builderSelect) ui.builderSelect.value = entry.id;
    if (ui.builderShowAll) ui.builderShowAll.checked = state.builder.showAll;
    renderBuilderEntryInfo(entry);
    renderBuilderFormat();
    if (ui.builderFields) {
      ui.builderFields.innerHTML = (entry.params || []).map(function (param) {
        return builderFieldHtml(entry, param);
      }).join("");
      if (!entry.params || !entry.params.length) {
        ui.builderFields.innerHTML = '<p class="field-help">У этой функции нет параметров — вызов готов без дополнительных полей.</p>';
      }
    }
    updateBuilderPreview();
  }

  function handleBuilderFieldEvent(target) {
    const paramName = target.getAttribute("data-param");
    if (!paramName) return;
    const entry = state.entryById[state.builder.entryId];
    if (!entry) return;
    const role = target.getAttribute("data-role") || "";
    const value = target.value;

    if (role === "flag-kind") {
      const current = state.builder.values[paramName] || {};
      state.builder.values[paramName] = {
        kind: value === "string" ? "string" : "bool",
        value: value === "string" ? "" : (typeof current.value === "boolean" ? current.value : true),
      };
      renderBuilderFields();
      return;
    }
    if (role === "flag-bool") {
      state.builder.values[paramName] = { kind: "bool", value: value === "true" };
      updateBuilderPreview();
      return;
    }
    if (role === "flag-string") {
      state.builder.values[paramName] = { kind: "string", value: value };
      updateBuilderPreview();
      return;
    }
    if (role === "dict-key" || role === "dict-value") {
      const index = Number(target.getAttribute("data-dict-index"));
      const rows = state.builder.values[paramName];
      if (!Array.isArray(rows) || isNaN(index) || !rows[index]) return;
      if (role === "dict-key") rows[index].key = value;
      else rows[index].value = value;
      if (role === "dict-key") renderBuilderFields();
      else updateBuilderPreview();
      return;
    }
    state.builder.values[paramName] = value;
    updateBuilderPreview();
  }

  function updateBuilderPreview() {
    const entry = state.entryById[state.builder.entryId];
    if (!entry) return;
    const result = Core.buildCall(entry, state.builder.values, {
      showAll: state.builder.showAll,
      format: state.builder.format,
    });
    state.builder.errors = result.errors || {};
    const fieldsNode = document.getElementById("builderFields");
    if (fieldsNode) {
      fieldsNode.querySelectorAll(".form-field[data-param]").forEach(function (field) {
        const name = field.getAttribute("data-param");
        const message = result.errors && result.errors[name] ? result.errors[name] : "";
        field.classList.toggle("is-invalid", Boolean(message));
        const errorNode = field.querySelector(".field-error");
        if (errorNode) errorNode.textContent = message;
      });
    }
    const box = document.getElementById("builderPreviewBox");
    const codeNode = document.getElementById("builderCode");
    const errorNode = document.getElementById("builderError");
    const copyButton = document.getElementById("builderCopy");
    if (!box || !codeNode) return;
    if (result.ok) {
      state.builder.lastCode = result.code;
      box.classList.remove("is-empty");
      codeNode.textContent = result.code;
      if (errorNode) errorNode.hidden = true;
      if (copyButton) copyButton.disabled = false;
    } else {
      state.builder.lastCode = "";
      box.classList.add("is-empty");
      codeNode.textContent = "Заполните форму — и здесь появится готовый фрагмент.";
      if (errorNode) {
        errorNode.hidden = false;
        errorNode.textContent = result.error || "Проверьте поля формы.";
      }
      if (copyButton) copyButton.disabled = true;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Проверка сценария                                                   */
  /* ------------------------------------------------------------------ */

  function renderAuditView() {
    setView("view");
    ui.view.innerHTML = [
      '<div class="page audit-page">',
      '  <section class="page-head">',
      '    <div class="page-head-row">',
      "      <div>",
      '        <div class="eyebrow"><span class="eyebrow-dot"></span>Инструменты · только чтение</div>',
      '        <h1 class="page-title">Проверка сценария<br><em>до запуска игры.</em></h1>',
      '        <p class="page-lead">Эвристическая проверка вызовов в <code>scripts/days</code>. Она ловит характерные опечатки и неверные типы, но не заменяет Ren\'Py lint и визуальный тест.</p>',
      "      </div>",
      '      <button type="button" class="btn btn-soft" id="auditRefresh">Проверить снова</button>',
      "    </div>",
      "  </section>",
      '  <div id="auditContent"><div class="loading-row"><span class="spinner" aria-hidden="true"></span><span>Читаю сценарии и сверяю вызовы…</span></div></div>',
      "</div>",
    ].join("");
  }

  async function loadAudit() {
    const requestId = ++state.audit.requestId;
    state.audit.loading = true;
    const content = document.getElementById("auditContent");
    const refresh = document.getElementById("auditRefresh");
    if (refresh) refresh.disabled = true;
    if (content) {
      content.innerHTML = '<div class="loading-row"><span class="spinner" aria-hidden="true"></span><span>Читаю сценарии и сверяю вызовы…</span></div>';
    }
    try {
      const audit = await fetchJSON("/api/hub/audit");
      if (requestId !== state.audit.requestId) return;
      state.audit.loading = false;
      state.audit.data = audit;
      state.audit.error = null;
      state.auditSummary = audit.summary || state.auditSummary;
      updateSidebar();
      if (state.route.name === "audit") renderAuditResult(audit);
      const button = document.getElementById("auditRefresh");
      if (button) button.disabled = false;
    } catch (error) {
      if (requestId !== state.audit.requestId) return;
      state.audit.loading = false;
      state.audit.error = error.message || String(error);
      if (state.route.name === "audit") {
        const node = document.getElementById("auditContent");
        if (node) {
          node.innerHTML = '<div class="error-state"><h2>Проверка не запустилась</h2><p>' + esc(state.audit.error) + '</p><p>Нажмите «Проверить снова» вверху. Если ошибка повторяется, посмотрите вывод в окне запуска Штаба.</p></div>';
        }
      }
      const button = document.getElementById("auditRefresh");
      if (button) button.disabled = false;
    }
  }

  function renderAuditResult(audit) {
    const content = document.getElementById("auditContent");
    if (!content) return;
    const summary = audit.summary || { total: 0, by_severity: {} };
    const bySeverity = summary.by_severity || {};
    const issues = audit.issues || [];
    const parts = [];

    parts.push('<div class="audit-metrics">');
    parts.push('<div class="audit-metric is-error"><b>' + Number(bySeverity.error || 0) + '</b><span>' + plural(bySeverity.error || 0, "ошибка", "ошибки", "ошибок") + ' в вызовах</span></div>');
    parts.push('<div class="audit-metric is-warning"><b>' + Number(bySeverity.warning || 0) + '</b><span>' + plural(bySeverity.warning || 0, "предупреждение", "предупреждения", "предупреждений") + '</span></div>');
    parts.push('<div class="audit-metric"><b>' + Number(audit.scanned_files || 0) + '</b><span>' + plural(audit.scanned_files || 0, "файл", "файла", "файлов") + ' проверено</span></div>');
    parts.push('<div class="audit-metric"><b>' + Number(audit.scanned_lines || 0) + '</b><span>' + plural(audit.scanned_lines || 0, "строка", "строки", "строк") + ' просмотрено</span></div>');
    parts.push("</div>");

    parts.push('<div class="audit-toolbar"><p>Проверено ' + esc(formatDateTime(audit.generated_at)) + " · " + esc(audit.scope || "") + '</p><span class="status-pill tone-neutral"><span class="dot"></span>файлы мода не изменяются</span></div>');

    if (!issues.length) {
      parts.push('<div class="audit-ok"><div class="audit-ok-mark" aria-hidden="true">✓</div><div><h2>Явных проблем не найдено</h2><p>Проверка не увидела ни одной из известных ей ошибок. Это хороший знак, но не гарантия: запустите игру, нажмите Shift+R и проверьте сцену вживую.</p></div></div>');
    } else {
      parts.push('<div class="issue-list">');
      issues.forEach(function (issue) {
        const severity = issue.severity === "error" ? "error" : "warning";
        const label = severity === "error" ? "Ошибка" : "Предупреждение";
        parts.push([
          '<article class="issue-card severity-' + severity + '">',
          '  <div class="issue-head"><span class="issue-sev">' + label + '</span><code>' + esc(issue.function || "") + '</code><span class="issue-loc">' + esc(issue.file || "") + ":" + Number(issue.line || 0) + "</span></div>",
          '  <p class="issue-msg">' + inline(issue.message || "") + "</p>",
          '  <p class="issue-hint">' + inline(issue.hint || "") + "</p>",
          '  <pre class="issue-code"><code>' + esc(issue.excerpt || "") + "</code></pre>",
          "</article>",
        ].join(""));
      });
      parts.push("</div>");
    }

    const usage = audit.usage || {};
    const entries = Object.keys(usage).map(function (name) {
      return { name: name, count: Number(usage[name] || 0) };
    }).filter(function (item) { return item.count > 0; }).sort(function (left, right) {
      if (right.count !== left.count) return right.count - left.count;
      return left.name.localeCompare(right.name);
    });
    parts.push('<details class="usage">');
    parts.push('<summary><span class="usage-sum"><span>Статистика вызовов</span><span class="usage-count">' + entries.length + " из " + state.functions.length + ' функций встречаются в сценариях</span></span><span class="usage-plus" aria-hidden="true">+</span></summary>');
    parts.push('<div class="usage-body">');
    if (entries.length) {
      parts.push('<div class="table-wrap"><table class="doc-table"><thead><tr><th>Функция</th><th>Упоминаний в активном коде</th><th>Раздел</th></tr></thead><tbody>');
      entries.forEach(function (item) {
        const entry = state.functions.find(function (candidate) { return (candidate.call_name || candidate.title) === item.name; });
        parts.push("<tr><td><code>" + esc(item.name) + "</code></td><td>" + item.count + "</td><td>" + (entry ? esc(categoryOf(entry).title) : "—") + "</td></tr>");
      });
      parts.push("</tbody></table></div>");
      parts.push('<p class="field-help" style="margin-top:12px">Считаются только вызовы в активном коде каталога <code>scripts/days</code>; строки комментариев и docstring-и пропускаются. Упоминание в самом справочнике или в тестовых файлах не учитывается.</p>');
    } else {
      parts.push('<p class="field-help">В активном коде сценариев пока не найдено ни одного вызова документированных функций.</p>');
    }
    parts.push("</div></details>");

    parts.push('<div class="callout callout-info audit-disclaimer"><div class="callout-icon" aria-hidden="true">i</div><div><p class="callout-title">Границы проверки</p><p>' + inline(audit.disclaimer || "") + "</p></div></div>");

    content.innerHTML = parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* СхемМастер                                                          */
  /* ------------------------------------------------------------------ */

  async function refreshSchemeStatusSilently() {
    try {
      const data = await fetchJSON("/api/hub/status");
      state.schemaster = data.schemaster;
      Object.assign(state.stats, data.stats);
      updateSidebar();
    } catch (error) {
      // Тихо: следующая навигация повторит запрос.
    }
  }

  function renderSchemesView() {
    setView("view view-schemes");
    ui.view.innerHTML = '<div class="schemes-shell"><iframe class="schemes-frame" id="schemesFrame" src="/tools/schemes/" title="СхемМастер — визуальный редактор схемы мода"></iframe></div>';
    const frame = document.getElementById("schemesFrame");
    if (frame) {
      frame.addEventListener("load", function () {
        if (state.route.name !== "schemes") return;
        refreshSchemeStatusSilently();
        window.setTimeout(refreshSchemeStatusSilently, 1600);
      });
    }
  }

  function bindGlobalEvents() {
    document.addEventListener("click", function (event) {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const navLink = target.closest(".nav-link");
      if (navLink) closeSidebar();

      const copyButton = target.closest("[data-copy]");
      if (copyButton) {
        event.preventDefault();
        let text = "";
        try { text = decodeURIComponent(copyButton.getAttribute("data-copy") || ""); } catch (error) { text = copyButton.getAttribute("data-copy") || ""; }
        copyToClipboard(text);
        return;
      }

      const builderCopy = target.closest("#builderCopy");
      if (builderCopy) {
        if (state.builder.lastCode) copyToClipboard(state.builder.lastCode);
        return;
      }

      if (target.closest("[data-drawer-close]")) {
        event.preventDefault();
        closeDrawerRoute();
        return;
      }

      const gotoEntry = target.closest("[data-goto-entry]");
      if (gotoEntry) {
        window.location.hash = "#/kb/" + encodeURIComponent(gotoEntry.getAttribute("data-goto-entry") || "");
        return;
      }

      const entryCard = target.closest("[data-entry]");
      if (entryCard) {
        window.location.hash = "#/kb/" + encodeURIComponent(entryCard.getAttribute("data-entry") || "");
        return;
      }

      const kbCategory = target.closest("[data-kb-category]");
      if (kbCategory) {
        state.kb.category = kbCategory.getAttribute("data-kb-category") || "all";
        renderKbList();
        return;
      }

      if (target.closest("#kbClear")) {
        state.kb.query = "";
        const input = document.getElementById("kbSearch");
        if (input) {
          input.value = "";
          input.focus();
        }
        renderKbList();
        return;
      }

      if (target.closest("[data-kb-reset]")) {
        state.kb.category = "all";
        state.kb.query = "";
        const input = document.getElementById("kbSearch");
        if (input) {
          input.value = "";
          input.focus();
        }
        renderKbList();
        return;
      }

      if (target.closest("#auditRefresh")) {
        loadAudit();
        return;
      }

      const formatButton = target.closest("[data-builder-format]");
      if (formatButton) {
        state.builder.format = formatButton.getAttribute("data-builder-format");
        renderBuilderFormat();
        updateBuilderPreview();
        return;
      }

      const dictRemove = target.closest("[data-dict-remove]");
      if (dictRemove) {
        const entry = state.entryById[state.builder.entryId];
        const field = dictRemove.closest("[data-dict-field]");
        if (!entry || !field) return;
        const paramName = field.getAttribute("data-dict-field");
        const index = Number(dictRemove.getAttribute("data-dict-remove"));
        const rows = state.builder.values[paramName];
        if (Array.isArray(rows) && index >= 0 && index < rows.length) {
          rows.splice(index, 1);
          renderBuilderFields();
        }
        return;
      }

      if (target.closest("#builderAddPoint")) {
        const entry = state.entryById[state.builder.entryId];
        const field = target.closest("[data-dict-field]");
        if (!entry || !field) return;
        const paramName = field.getAttribute("data-dict-field");
        const rows = state.builder.values[paramName];
        if (!Array.isArray(rows)) return;
        const used = {};
        rows.forEach(function (row) { used[row.key] = true; });
        const candidates = characterOptions();
        let next = "";
        for (let index = 0; index < candidates.length; index += 1) {
          if (!used[candidates[index].tag]) { next = candidates[index].tag; break; }
        }
        if (!next) {
          showToast("Все доступные теги уже добавлены.", "error");
          return;
        }
        rows.push({ key: next, value: "1" });
        renderBuilderFields();
        return;
      }
    });

    document.addEventListener("input", function (event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.id === "kbSearch") {
        state.kb.query = target.value || "";
        renderKbList();
        return;
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (ui.sidebar.classList.contains("is-open")) {
          closeSidebar();
          return;
        }
        if (state.route.name === "kb" && state.route.entryId) {
          closeDrawerRoute();
        }
        return;
      }
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const active = document.activeElement;
        const tag = active && active.tagName ? active.tagName.toLowerCase() : "";
        if (tag === "input" || tag === "textarea" || tag === "select" || (active && active.isContentEditable)) return;
        event.preventDefault();
        startSearch();
      }
    });

    window.addEventListener("hashchange", renderRoute);
    window.addEventListener("resize", function () {
      if (window.innerWidth > 1120) closeSidebar();
    });
    ui.searchTrigger.addEventListener("click", startSearch);
    ui.menuToggle.addEventListener("click", toggleSidebar);
    ui.sidebarOverlay.addEventListener("click", closeSidebar);
  }

  async function boot() {
    cacheDom();
    bindGlobalEvents();
    try {
      const payload = await fetchJSON("/api/hub/bootstrap");
      const knowledge = payload.knowledge;
      state.knowledge = knowledge;
      state.categories = knowledge.categories || [];
      state.categoryById = {};
      state.categories.forEach(function (cat) { state.categoryById[cat.id] = cat; });
      state.entries = knowledge.entries || [];
      state.entryById = {};
      state.entries.forEach(function (entry) { state.entryById[entry.id] = entry; });
      state.functions = state.entries.filter(function (entry) { return entry.type === "function"; });
      state.articles = state.entries.filter(function (entry) { return entry.type === "article"; });
      state.catalog = payload.catalog || {};
      state.stats = payload.stats || {};
      state.schemaster = payload.schemaster || null;
      state.auditSummary = payload.audit_summary || { total: 0, by_severity: {} };
      state.searchIndex = {};
      updateSidebar();
      if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/") {
        window.history.replaceState(null, "", "#/home");
      }
      renderRoute();
    } catch (error) {
      console.error(error);
      ui.view.innerHTML = [
        '<div class="page">',
        '  <div class="error-state">',
        "    <h2>Не удалось загрузить Штаб</h2>",
        "    <p>" + esc(error.message || String(error)) + "</p>",
        "    <p>Проверьте, что сервер запущен, и обновите страницу. Если ошибка повторяется, посмотрите вывод в окне запуска.</p>",
        '    <button type="button" class="btn btn-soft" onclick="window.location.reload()">Обновить страницу</button>',
        "  </div>",
        "</div>",
      ].join("");
    }
  }

  boot();
})();
