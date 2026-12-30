(() => {
  "use strict";

  const CATEGORY_LABELS = {
    finance: "Finance",
    art: "Art",
    history: "History & Archaeology",
    anthropology: "Anthropology",
    philosophy: "Philosophy",
    sociology: "Sociology",
    cs: "Computer Science",
    classics: "Classics",
    edinburgh: "Edinburgh",
    glasgow: "Glasgow",
    scotland: "Scotland",
    england: "England",
    uk: "UK",
    italy: "Italy",
    "south-marche": "South Marche",
    "on-this-day": "On This Day",
  };

  const CATEGORY_GROUPS = {
    uk: ["uk", "england", "scotland", "edinburgh", "glasgow"],
    italy: ["italy", "south-marche"],
  };

  const state = {
    data: null,
    category: "all",
    source: "all",
    query: "",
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
    searchInput: document.getElementById("search-input"),
    sourceFilters: document.getElementById("source-filters"),
    featuredSection: document.getElementById("featured-section"),
    featuredGrid: document.getElementById("featured-grid"),
    articlesGrid: document.getElementById("articles-grid"),
    emptyState: document.getElementById("empty-state"),
    resetFilters: document.getElementById("reset-filters"),
    sourcesSummary: document.getElementById("sources-summary"),
  };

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
    link.className = featured ? "card featured" : "card";
    link.href = item.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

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

  function renderSourceFilters(items) {
    const relevant = state.category === "all"
      ? items
      : items.filter((item) => item.category === state.category);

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
        const isGroupActive = cats.includes(state.category);
        groupEl.textContent = String(isGroupActive ? (categoryCounts[state.category] || 0) : total);
      }
    });

    updateActiveNav();

    // Filter
    const q = state.query.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (state.category !== "all" && item.category !== state.category) return false;
      if (state.source !== "all" && item.source !== state.source) return false;
      if (q) {
        const haystack = `${item.title} ${item.summary} ${item.source} ${item.category}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    // Featured strip only when viewing unfiltered "All"
    const showFeatured = state.category === "all" && state.source === "all" && !q;
    const featuredItems = [];
    if (showFeatured) {
      const topFinance = filtered.find((i) => i.category === "finance" && i.image) || filtered.find((i) => i.category === "finance");
      const topArt = filtered.find((i) => i.category === "art" && i.image) || filtered.find((i) => i.category === "art");
      if (topFinance) featuredItems.push(topFinance);
      if (topArt) featuredItems.push(topArt);
    }

    const featuredLinks = new Set(featuredItems.map((i) => i.link));
    const gridItems = showFeatured
      ? filtered.filter((i) => !featuredLinks.has(i.link))
      : filtered;

    els.featuredGrid.innerHTML = "";
    if (featuredItems.length > 0) {
      els.featuredSection.hidden = false;
      featuredItems.forEach((item) => {
        els.featuredGrid.appendChild(createCard(item, { featured: true }));
      });
    } else {
      els.featuredSection.hidden = true;
    }

    renderSourceFilters(items);

    els.articlesGrid.innerHTML = "";
    gridItems.forEach((item) => {
      els.articlesGrid.appendChild(createCard(item));
    });

    const totalShown = featuredItems.length + gridItems.length;
    els.emptyState.hidden = totalShown > 0;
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
      const isActive = cats.includes(state.category);
      trigger.classList.toggle("active", isActive);
      const baseLabel = group === "uk" ? "UK" : "Italy";
      if (isActive && state.category !== group) {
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

  function selectCategory(cat) {
    state.category = cat;
    state.source = "all";
    closeAllDropdowns();
    render();
  }

  function wireEvents() {
    els.directTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        selectCategory(tab.dataset.category || "all");
      });
    });

    els.dropdowns.forEach((dd) => {
      const trigger = dd.querySelector(".dropdown-trigger");
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = dd.classList.contains("open");
        closeAllDropdowns();
        if (!isOpen) {
          dd.classList.add("open");
          trigger.setAttribute("aria-expanded", "true");
        }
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
