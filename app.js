(() => {
  "use strict";

  const CATEGORY_LABELS = {
    finance: "Finance",
    art: "Art",
    music: "Music",
    history: "History & Archaeology",
    anthropology: "Anthropology",
    philosophy: "Philosophy",
    sociology: "Sociology",
    cs: "General CS",
    ai: "AI",
    cybersecurity: "Cybersecurity",
    classics: "Classics",
    edinburgh: "Edinburgh",
    glasgow: "Glasgow",
    scotland: "Scotland",
    england: "England",
    uk: "UK",
    europe: "Europe",
    us: "US",
    "east-asia": "East Asia",
    italy: "Italy",
    "south-marche": "South Marche",
    "events-edinburgh": "Edinburgh Events",
    "events-glasgow": "Glasgow Events",
    "events-manchester": "Manchester Events",
    "events-london": "London Events",
    "on-this-day": "On This Day",
    dyk: "Did You Know?",
    tfa: "Featured Article",
    potd: "Picture of the Day",
    mostread: "Most Read",
  };

  const CATEGORY_GROUPS = {
    wikipedia: ["on-this-day", "dyk", "tfa", "potd", "mostread"],
    cs: ["cs", "ai", "cybersecurity"],
    uk: ["uk", "england", "scotland", "edinburgh", "glasgow"],
    italy: ["italy", "south-marche"],
    events: ["events-edinburgh", "events-glasgow", "events-manchester", "events-london"],
  };

  const GROUP_LABELS = {
    wikipedia: "Wikipedia",
    cs: "Computer Science",
    uk: "UK",
    europe: "Europe",
    us: "US",
    "east-asia": "East Asia",
    italy: "Italy",
    events: "Events",
  };

  const PREFS_KEY = "myfeed-prefs-v1";
  const SORT_KEY = "myfeed-sort-v1";
  const HALF_LIFE_DAYS = 14;
  const STOP_WORDS = new Set([
    "about", "after", "again", "against", "among", "around", "because", "before",
    "being", "between", "could", "during", "every", "first", "found", "from",
    "have", "here", "into", "just", "know", "like", "make", "many", "more",
    "most", "near", "news", "next", "only", "other", "over", "said", "says",
    "should", "show", "some", "still", "such", "take", "than", "that", "their",
    "them", "then", "there", "these", "they", "this", "those", "through", "time",
    "today", "under", "very", "want", "were", "what", "when", "where", "which",
    "while", "will", "with", "would", "year", "years", "your",
  ]);

  function emptyPrefs() {
    return {
      updatedAt: Date.now(),
      categories: {},
      sources: {},
      keywords: {},
      clickedLinks: {},
      totalClicks: 0,
      totalTabViews: 0,
    };
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return emptyPrefs();
      const parsed = JSON.parse(raw);
      const prefs = { ...emptyPrefs(), ...parsed };
      // Apply gentle exponential time decay since last save
      const elapsedDays = Math.max(0, (Date.now() - (prefs.updatedAt || Date.now())) / 86400000);
      if (elapsedDays > 0.25) {
        const decay = Math.pow(0.5, elapsedDays / HALF_LIFE_DAYS);
        ["categories", "sources", "keywords"].forEach((bucket) => {
          Object.keys(prefs[bucket] || {}).forEach((k) => {
            const next = prefs[bucket][k] * decay;
            if (next < 0.05) {
              delete prefs[bucket][k];
            } else {
              prefs[bucket][k] = next;
            }
          });
        });
        // Prune clickedLinks older than 21 days
        const cutoff = Date.now() - 21 * 86400000;
        Object.keys(prefs.clickedLinks || {}).forEach((url) => {
          if (prefs.clickedLinks[url] < cutoff) delete prefs.clickedLinks[url];
        });
        prefs.updatedAt = Date.now();
        savePrefs(prefs);
      }
      return prefs;
    } catch (_) {
      return emptyPrefs();
    }
  }

  function savePrefs(prefs) {
    try {
      prefs.updatedAt = Date.now();
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {
      // Storage disabled or quota exceeded; ignore gracefully
    }
  }

  function extractKeywords(title) {
    if (!title) return [];
    const tokens = title.toLowerCase().match(/[a-z]{4,}/g) || [];
    const unique = new Set();
    tokens.forEach((t) => {
      if (!STOP_WORDS.has(t)) unique.add(t);
    });
    return Array.from(unique).slice(0, 8);
  }

  function recordCategoryView(cat) {
    if (!cat || cat === "all") return;
    if (cat.startsWith("group:")) {
      const cats = CATEGORY_GROUPS[cat.slice(6)] || [];
      cats.forEach((c) => {
        state.prefs.categories[c] = (state.prefs.categories[c] || 0) + 0.5;
      });
    } else {
      state.prefs.categories[cat] = (state.prefs.categories[cat] || 0) + 1;
    }
    state.prefs.totalTabViews = (state.prefs.totalTabViews || 0) + 1;
    savePrefs(state.prefs);
    updateTasteStatus();
  }

  function recordArticleClick(item) {
    if (!item || !item.link) return;
    state.prefs.categories[item.category] = (state.prefs.categories[item.category] || 0) + 3;
    state.prefs.sources[item.source] = (state.prefs.sources[item.source] || 0) + 2.5;
    extractKeywords(item.title).forEach((kw) => {
      state.prefs.keywords[kw] = (state.prefs.keywords[kw] || 0) + 1;
    });
    state.prefs.clickedLinks[item.link] = Date.now();
    state.prefs.totalClicks = (state.prefs.totalClicks || 0) + 1;
    savePrefs(state.prefs);
    updateTasteStatus();
  }

  function scoreItem(item) {
    const pubMs = item.published ? new Date(item.published).getTime() : 0;
    const ageHours = pubMs > 0 ? Math.max(0, (Date.now() - pubMs) / 3600000) : 72;
    // Recency base score: decays smoothly over hours/days
    const recencyScore = Math.max(0, 12 - Math.log1p(ageHours) * 2.1);

    // Personalization boost (log-scaled so no single category/source monopolizes)
    const catScore = Math.log1p(state.prefs.categories[item.category] || 0) * 1.4;
    const srcScore = Math.log1p(state.prefs.sources[item.source] || 0) * 1.25;
    let kwScore = 0;
    extractKeywords(item.title).forEach((kw) => {
      kwScore += Math.log1p(state.prefs.keywords[kw] || 0) * 0.45;
    });
    kwScore = Math.min(kwScore, 3.0);

    // Slightly nudge already-clicked articles down so fresh unread items surface
    const readPenalty = state.prefs.clickedLinks[item.link] ? -2.2 : 0;

    return recencyScore + catScore + srcScore + kwScore + readPenalty;
  }

  const state = {
    data: null,
    category: "all",
    source: "all",
    query: "",
    sort: localStorage.getItem(SORT_KEY) === "latest" ? "latest" : "for-you",
    prefs: loadPrefs(),
  };

  const els = {
    todayDate: document.getElementById("today-date"),
    updatedAt: document.getElementById("updated-at"),
    themeToggle: document.getElementById("theme-toggle"),
    themeIcon: document.getElementById("theme-icon"),
    directTabs: Array.from(document.querySelectorAll(".tab[data-category]")),
    dropdowns: Array.from(document.querySelectorAll(".tab-dropdown")),
    dropdownItems: Array.from(document.querySelectorAll(".dropdown-item[data-category]")),
    countAll: document.getElementById("count-all"),
    sortForYou: document.getElementById("sort-for-you"),
    sortLatest: document.getElementById("sort-latest"),
    searchInput: document.getElementById("search-input"),
    sourceFilters: document.getElementById("source-filters"),
    articlesGrid: document.getElementById("articles-grid"),
    emptyState: document.getElementById("empty-state"),
    resetFilters: document.getElementById("reset-filters"),
    sourcesSummary: document.getElementById("sources-summary"),
    tasteStatus: document.getElementById("taste-status"),
    resetTaste: document.getElementById("reset-taste"),
  };

  function updateTasteStatus() {
    if (!els.tasteStatus) return;
    const clicks = state.prefs.totalClicks || 0;
    const tabs = state.prefs.totalTabViews || 0;
    if (clicks === 0 && tabs === 0) {
      els.tasteStatus.textContent = "Personalization learns locally as you click.";
    } else {
      els.tasteStatus.textContent = `Personalized from ${clicks} article click${clicks === 1 ? "" : "s"} & ${tabs} tab visit${tabs === 1 ? "" : "s"} (local to this browser).`;
    }
  }

  function initTheme() {
    const saved = localStorage.getItem("digest-theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    updateThemeIcon();

    els.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const isDark = current ? current === "dark" : prefersDark;
      const next = isDark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("digest-theme", next);
      updateThemeIcon();
    });
  }

  function updateThemeIcon() {
    const current = document.documentElement.getAttribute("data-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = current ? current === "dark" : prefersDark;
    els.themeIcon.textContent = isDark ? "☀" : "☾";
  }

  function formatToday() {
    const now = new Date();
    return now.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatRelativeTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function formatUpdated(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return `Updated ${date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }

  function createCard(item, { featured = false } = {}) {
    const link = document.createElement("a");
    const isRead = Boolean(state.prefs.clickedLinks[item.link]);
    link.className = (featured ? "card featured" : "card") + (isRead ? " read" : "");
    link.href = item.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.addEventListener("click", () => {
      recordArticleClick(item);
      link.classList.add("read");
    });
    link.addEventListener("auxclick", (e) => {
      if (e.button === 1) {
        recordArticleClick(item);
        link.classList.add("read");
      }
    });

    if (item.image) {
      const imgWrap = document.createElement("div");
      imgWrap.className = "card-image-wrap";
      const img = document.createElement("img");
      img.className = "card-image";
      img.src = item.image;
      img.alt = "";
      img.loading = featured ? "eager" : "lazy";
      img.addEventListener("error", () => {
        imgWrap.remove();
      });
      imgWrap.appendChild(img);
      link.appendChild(imgWrap);
    }

    const body = document.createElement("div");
    body.className = "card-body";

    const meta = document.createElement("div");
    meta.className = "card-meta";

    const badge = document.createElement("span");
    badge.className = `badge ${item.category}`;
    badge.textContent = CATEGORY_LABELS[item.category] || item.category;

    const time = document.createElement("span");
    time.className = "card-time";
    time.textContent = formatRelativeTime(item.published);

    meta.append(badge, time);
    body.appendChild(meta);

    const title = document.createElement("h2");
    title.className = "card-title";
    title.textContent = item.title;
    body.appendChild(title);

    if (item.summary) {
      const summary = document.createElement("p");
      summary.className = "card-summary";
      summary.textContent = item.summary;
      body.appendChild(summary);
    }

    const footer = document.createElement("div");
    footer.className = "card-footer";

    const source = document.createElement("span");
    source.className = "card-source";
    source.textContent = item.source;

    const readMore = document.createElement("span");
    readMore.textContent = "Read →";

    footer.append(source, readMore);
    body.appendChild(footer);

    link.appendChild(body);
    return link;
  }

  function matchesCategory(itemCategory, selected) {
    if (selected === "all") return true;
    if (selected.startsWith("group:")) {
      const group = selected.slice(6);
      const cats = CATEGORY_GROUPS[group] || [];
      return cats.includes(itemCategory);
    }
    return itemCategory === selected;
  }

  function renderSourceFilters(items) {
    const relevant = items.filter((item) => matchesCategory(item.category, state.category));

    const sources = Array.from(new Set(relevant.map((item) => item.source))).sort();
    els.sourceFilters.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = state.source === "all" ? "source-pill active" : "source-pill";
    allBtn.textContent = "All sources";
    allBtn.addEventListener("click", () => {
      state.source = "all";
      render();
    });
    els.sourceFilters.appendChild(allBtn);

    sources.forEach((src) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = state.source === src ? "source-pill active" : "source-pill";
      btn.textContent = src;
      btn.addEventListener("click", () => {
        state.source = state.source === src ? "all" : src;
        render();
      });
      els.sourceFilters.appendChild(btn);
    });
  }

  function renderSourcesSummary(sources) {
    els.sourcesSummary.innerHTML = "";
    if (!Array.isArray(sources)) return;
    sources.forEach((s) => {
      const item = document.createElement("span");
      item.className = "source-status";
      const dot = document.createElement("span");
      dot.className = s.ok ? "dot" : "dot fail";
      const text = document.createElement("span");
      text.textContent = s.ok ? `${s.source} (${s.count})` : `${s.source} (offline)`;
      item.append(dot, text);
      els.sourcesSummary.appendChild(item);
    });
  }

  function render() {
    if (!state.data) return;
    const items = Array.isArray(state.data.items) ? state.data.items : [];

    // Counts for All + every configured category
    els.countAll.textContent = String(items.length);
    const categoryCounts = {};
    items.forEach((i) => {
      categoryCounts[i.category] = (categoryCounts[i.category] || 0) + 1;
    });
    Object.keys(CATEGORY_LABELS).forEach((cat) => {
      const countEl = document.getElementById(`count-${cat}`);
      if (countEl) {
        countEl.textContent = String(categoryCounts[cat] || 0);
      }
    });

    // Group totals for dropdown triggers
    Object.entries(CATEGORY_GROUPS).forEach(([group, cats]) => {
      const total = cats.reduce((sum, c) => sum + (categoryCounts[c] || 0), 0);
      const groupEl = document.getElementById(`count-group-${group}`);
      if (groupEl) {
        const isSubActive = cats.includes(state.category);
        groupEl.textContent = String(isSubActive ? (categoryCounts[state.category] || 0) : total);
      }
    });

    updateActiveNav();

    // Filter
    const q = state.query.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (!matchesCategory(item.category, state.category)) return false;
      if (state.source !== "all" && item.source !== state.source) return false;
      if (q) {
        const haystack = `${item.title} ${item.summary} ${item.source} ${item.category}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === "for-you") {
      filtered.sort((a, b) => scoreItem(b) - scoreItem(a));
    } else {
      filtered.sort((a, b) => (b.published || "").localeCompare(a.published || ""));
    }

    renderSourceFilters(items);

    els.articlesGrid.innerHTML = "";
    filtered.forEach((item) => {
      els.articlesGrid.appendChild(createCard(item));
    });

    els.emptyState.hidden = filtered.length > 0;
  }

  function updateActiveNav() {
    els.directTabs.forEach((t) => {
      const active = t.dataset.category === state.category;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });

    els.dropdownItems.forEach((item) => {
      const active = item.dataset.category === state.category;
      item.classList.toggle("active", active);
    });

    els.dropdowns.forEach((dd) => {
      const group = dd.dataset.group;
      const cats = CATEGORY_GROUPS[group] || [];
      const trigger = dd.querySelector(".dropdown-trigger");
      const label = dd.querySelector(".dropdown-label");
      const isGroupSelected = state.category === `group:${group}`;
      const isSubActive = cats.includes(state.category);
      trigger.classList.toggle("active", isGroupSelected || isSubActive);
      const baseLabel = GROUP_LABELS[group] || group;
      if (isSubActive && state.category !== group) {
        label.textContent = `${baseLabel} › ${CATEGORY_LABELS[state.category] || state.category}`;
      } else {
        label.textContent = baseLabel;
      }
    });
  }

  function closeAllDropdowns() {
    els.dropdowns.forEach((dd) => {
      dd.classList.remove("open");
      const trigger = dd.querySelector(".dropdown-trigger");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    });
  }

  function selectCategory(cat, { track = true } = {}) {
    state.category = cat;
    state.source = "all";
    if (track) recordCategoryView(cat);
    closeAllDropdowns();
    render();
  }

  function updateSortButtons() {
    if (els.sortForYou) els.sortForYou.classList.toggle("active", state.sort === "for-you");
    if (els.sortLatest) els.sortLatest.classList.toggle("active", state.sort === "latest");
  }

  function wireEvents() {
    if (els.sortForYou) {
      els.sortForYou.addEventListener("click", () => {
        state.sort = "for-you";
        localStorage.setItem(SORT_KEY, state.sort);
        updateSortButtons();
        render();
      });
    }
    if (els.sortLatest) {
      els.sortLatest.addEventListener("click", () => {
        state.sort = "latest";
        localStorage.setItem(SORT_KEY, state.sort);
        updateSortButtons();
        render();
      });
    }
    if (els.resetTaste) {
      els.resetTaste.addEventListener("click", () => {
        state.prefs = emptyPrefs();
        savePrefs(state.prefs);
        updateTasteStatus();
        render();
      });
    }

    els.directTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        selectCategory(tab.dataset.category || "all");
      });
    });

    els.dropdowns.forEach((dd) => {
      const group = dd.dataset.group;
      const trigger = dd.querySelector(".dropdown-trigger");
      const caret = dd.querySelector(".caret");

      // Clicking the caret toggles the dropdown menu (handy on mobile/touch)
      if (caret) {
        caret.addEventListener("click", (e) => {
          e.stopPropagation();
          const isOpen = dd.classList.contains("open");
          closeAllDropdowns();
          if (!isOpen) {
            dd.classList.add("open");
            trigger.setAttribute("aria-expanded", "true");
          }
        });
      }

      // Clicking the main tab jumps straight to all items in that group
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        selectCategory(`group:${group}`);
      });
    });

    els.dropdownItems.forEach((item) => {
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        selectCategory(item.dataset.category || "all");
      });
    });

    document.addEventListener("click", () => {
      closeAllDropdowns();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllDropdowns();
    });

    els.searchInput.addEventListener("input", () => {
      state.query = els.searchInput.value;
      render();
    });

    els.resetFilters.addEventListener("click", () => {
      state.query = "";
      els.searchInput.value = "";
      selectCategory("all");
    });
  }

  async function loadData() {
    // Prefer fresh JSON over HTTP; fall back to window.DAILY_DIGEST_DATA for file://
    if (window.location.protocol !== "file:") {
      try {
        const resp = await fetch("data/feeds.json", { cache: "no-store" });
        if (resp.ok) {
          return await resp.json();
        }
      } catch (_) {
        // Fall through to embedded JS data
      }
    }
    return window.DAILY_DIGEST_DATA || null;
  }

  async function init() {
    initTheme();
    els.todayDate.textContent = formatToday();
    updateSortButtons();
    updateTasteStatus();
    wireEvents();

    state.data = await loadData();
    if (!state.data) {
      els.updatedAt.textContent = "Run scripts/fetch_feeds.py to populate articles";
      els.emptyState.hidden = false;
      return;
    }

    els.updatedAt.textContent = formatUpdated(state.data.updatedAt);
    renderSourcesSummary(state.data.sources);
    render();
  }

  init();
})();
