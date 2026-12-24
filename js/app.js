import {
  DEFAULT_CITY,
  REFRESH_INTERVAL_MS,
  escapeHtml,
  getWeatherInfo,
} from "./config.js";
import { RollingClock } from "./clock.js";
import { SkyCanvas } from "./sky-canvas.js";
import { SettingsDrawer } from "./settings.js";
import {
  loadSavedLocation,
  loadSettings,
  resetSettings,
  saveLocation,
  saveSettings,
} from "./storage.js";
import {
  formatRelativeUpdated,
  initRipples,
  renderDashboard,
  renderErrorState,
  renderSkeletons,
  renderStatusBanner,
} from "./ui.js";
import {
  fetchWeather,
  getBrowserLocation,
  reverseGeocode,
  searchCities,
} from "./weather-api.js";

/* ---------- App State ---------- */
const state = {
  settings: loadSettings(),
  location: loadSavedLocation() || { ...DEFAULT_CITY },
  weather: null,
  lastUpdatedAt: null,
  loading: false,
  firstWeatherRenderDone: false,
  reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  colorSchemeDark: window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? true,
  banner: null,
  searchAbort: null,
  weatherAbort: null,
  searchDebounce: null,
  refreshTimer: null,
  relativeTimer: null,
};

/* ---------- DOM References ---------- */
const els = {
  locationLabel: document.getElementById("location-label"),
  openSearchBtn: document.getElementById("btn-open-search"),
  closeSearchBtn: document.getElementById("btn-close-search"),
  clearSearchBtn: document.getElementById("btn-clear-search"),
  locateBtn: document.getElementById("btn-use-location"),
  searchLocateBtn: document.getElementById("btn-search-locate"),
  refreshBtn: document.getElementById("btn-refresh"),
  refreshIcon: document.getElementById("refresh-icon"),
  searchPanel: document.getElementById("search-panel"),
  searchInput: document.getElementById("city-search-input"),
  searchStatus: document.getElementById("search-status"),
  searchResults: document.getElementById("search-results"),
  statusBanner: document.getElementById("status-banner"),
  updatedLabel: document.getElementById("updated-label"),
  dashboardGrid: document.getElementById("dashboard-grid"),
  skyCanvas: document.getElementById("sky-canvas"),
  skyGradient: document.getElementById("sky-gradient"),
};

/* ---------- Core Controllers ---------- */
const clock = new RollingClock({
  clockEl: document.getElementById("rolling-clock"),
  periodEl: document.getElementById("clock-period"),
  dateEl: document.getElementById("date-text"),
  greetingEl: document.getElementById("greeting-text"),
  tzNoteEl: document.getElementById("tz-note"),
});

const sky = new SkyCanvas(els.skyCanvas, els.skyGradient);

const settingsDrawer = new SettingsDrawer({
  onChange: (next, patch) => {
    state.settings = next;
    saveSettings(next);
    applySettings();
    if (state.weather && (patch.unit || patch.hourFormat || patch.cardOrder || patch.cardVisibility)) {
      renderDashboard(els.dashboardGrid, {
        weather: state.weather,
        location: state.location,
        settings: state.settings,
        animateEntrance: false,
      });
    } else if (!state.weather && state.loading && (patch.cardOrder || patch.cardVisibility)) {
      renderSkeletons(els.dashboardGrid, state.settings);
    }
  },
  onReset: () => {
    state.settings = resetSettings();
    settingsDrawer.setSettings(state.settings, { reducedMotion: state.reducedMotion });
    applySettings();
    if (state.weather) {
      renderDashboard(els.dashboardGrid, {
        weather: state.weather,
        location: state.location,
        settings: state.settings,
        animateEntrance: true,
      });
    }
  },
});

/* ---------- Theme, Accent & Animation Application ---------- */
function resolveTheme() {
  if (state.settings.theme === "auto") {
    return state.colorSchemeDark ? "dark" : "light";
  }
  return state.settings.theme;
}

function getEffectiveAnim() {
  if (state.reducedMotion) return "off";
  return state.settings.animIntensity;
}

function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme();
  root.dataset.accent = state.settings.accent;
  root.dataset.anim = state.settings.animIntensity;

  const animEnabled = getEffectiveAnim() !== "off";
  clock.setConfig({
    timezone: state.weather?.timezone,
    hourFormat: state.settings.hourFormat,
    showSeconds: state.settings.showSeconds,
    animate: animEnabled,
    cityName: state.location.name,
  });

  syncSky();
}

function syncSky() {
  const cur = state.weather?.current;
  const info = cur ? getWeatherInfo(cur.weatherCode, cur.isDay) : null;
  const hour24 = clock.currentHour24;
  const isDay = cur ? Boolean(cur.isDay) : hour24 >= 6 && hour24 < 19;

  sky.setState({
    scene: info?.scene || "partly",
    hour24,
    isDay,
    intensity: state.settings.animIntensity,
    reducedMotion: state.reducedMotion,
  });
}

/* ---------- Banner Helpers ---------- */
function setBanner(banner) {
  state.banner = banner;
  renderStatusBanner(els.statusBanner, banner);
}

function clearBanner() {
  state.banner = null;
  renderStatusBanner(els.statusBanner, null);
}

/* ---------- Location Label ---------- */
function updateLocationLabel() {
  const loc = state.location;
  const text = loc.country ? `${loc.name}, ${loc.country}` : loc.name;
  els.locationLabel.textContent = text;
}

/* ---------- Search Panel ---------- */
function openSearch({ focus = true } = {}) {
  els.searchPanel.hidden = false;
  els.openSearchBtn.setAttribute("aria-expanded", "true");
  if (focus) {
    setTimeout(() => els.searchInput.focus(), 40);
  }
}

function closeSearch() {
  els.searchPanel.hidden = true;
  els.openSearchBtn.setAttribute("aria-expanded", "false");
}

function toggleSearch() {
  if (els.searchPanel.hidden) openSearch();
  else closeSearch();
}

function renderSearchResults(results) {
  if (!results.length) {
    els.searchResults.innerHTML = "";
    return;
  }

  els.searchResults.innerHTML = results
    .map((city, i) => {
      const sub = [city.region, city.country].filter(Boolean).join(", ");
      return `
        <li role="option" aria-selected="false">
          <button type="button" class="search-result-btn ripple-surface" data-result-idx="${i}">
            <span class="material-symbols-rounded" aria-hidden="true">location_on</span>
            <div>
              <div class="search-result-main">${escapeHtml(city.name)}</div>
              ${sub ? `<div class="search-result-sub">${escapeHtml(sub)}</div>` : ""}
            </div>
          </button>
        </li>
      `;
    })
    .join("");

  els.searchResults.querySelectorAll("[data-result-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = results[Number(btn.dataset.resultIdx)];
      if (chosen) {
        selectLocation(chosen);
        closeSearch();
      }
    });
  });
}

async function runCitySearch(query) {
  const trimmed = query.trim();
  els.clearSearchBtn.hidden = !trimmed.length;

  if (state.searchAbort) {
    state.searchAbort.abort();
    state.searchAbort = null;
  }

  if (trimmed.length < 2) {
    els.searchStatus.hidden = true;
    renderSearchResults([]);
    return;
  }

  if (!navigator.onLine) {
    els.searchStatus.hidden = false;
    els.searchStatus.textContent = "You appear to be offline. Reconnect to search cities.";
    renderSearchResults([]);
    return;
  }

  const controller = new AbortController();
  state.searchAbort = controller;
  els.searchStatus.hidden = false;
  els.searchStatus.textContent = "Searching…";

  try {
    const results = await searchCities(trimmed, { signal: controller.signal });
    if (controller.signal.aborted) return;

    if (!results.length) {
      els.searchStatus.textContent = `No cities found for "${trimmed}".`;
      renderSearchResults([]);
    } else {
      els.searchStatus.hidden = true;
      renderSearchResults(results);
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    els.searchStatus.hidden = false;
    els.searchStatus.textContent = "City search failed. Please check your connection and try again.";
    renderSearchResults([]);
  }
}

/* ---------- Weather Loading & Auto-Refresh ---------- */
function selectLocation(loc, { showNotice = null } = {}) {
  state.location = { ...loc };
  saveLocation(state.location);
  updateLocationLabel();
  if (showNotice) setBanner(showNotice);
  else clearBanner();
  loadWeatherForCurrentLocation({ showSkeleton: true });
}

function updateRelativeTimestamp() {
  if (!state.lastUpdatedAt) return;
  const exact = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: state.settings.hourFormat === "12",
  }).format(new Date(state.lastUpdatedAt));
  els.updatedLabel.textContent = formatRelativeUpdated(state.lastUpdatedAt);
  els.updatedLabel.title = `Last updated at ${exact} · Refreshes every 10 minutes`;
}

async function loadWeatherForCurrentLocation({ showSkeleton = false } = {}) {
  if (state.weatherAbort) {
    state.weatherAbort.abort();
    state.weatherAbort = null;
  }

  if (!navigator.onLine) {
    els.updatedLabel.textContent = state.lastUpdatedAt
      ? `${formatRelativeUpdated(state.lastUpdatedAt)} (offline)`
      : "Offline";
    setBanner({
      kind: "error",
      message: "You're offline. Showing the last loaded weather until your connection returns.",
      actionLabel: "Retry",
      dismissible: true,
      onAction: () => loadWeatherForCurrentLocation({ showSkeleton: !state.weather }),
      onDismiss: clearBanner,
    });
    if (!state.weather) {
      renderErrorState(els.dashboardGrid, {
        title: "No internet connection",
        message: "Connect to the internet and tap Try again to load live weather for " + state.location.name + ".",
        onRetry: () => loadWeatherForCurrentLocation({ showSkeleton: true }),
      });
    }
    return;
  }

  state.loading = true;
  els.refreshBtn.disabled = true;
  els.refreshIcon.classList.add("is-spinning");

  if (showSkeleton || !state.weather) {
    renderSkeletons(els.dashboardGrid, state.settings);
  }

  const controller = new AbortController();
  state.weatherAbort = controller;

  try {
    const data = await fetchWeather(state.location.latitude, state.location.longitude, {
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;

    state.weather = data;
    state.lastUpdatedAt = data.fetchedAt;
    state.loading = false;

    const shouldAnimate = !state.firstWeatherRenderDone;
    state.firstWeatherRenderDone = true;

    applySettings();
    renderDashboard(els.dashboardGrid, {
      weather: data,
      location: state.location,
      settings: state.settings,
      animateEntrance: shouldAnimate,
    });
    updateRelativeTimestamp();

    // Clear only network/api errors, preserve location-denied tip until dismissed
    if (state.banner?.kind === "error") {
      clearBanner();
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    state.loading = false;

    const msg = err?.status === 429
      ? "The weather service rate limit was temporarily reached. Please try again later."
      : "Couldn't reach the weather service right now. Please try again in a moment.";
    els.updatedLabel.textContent = state.lastUpdatedAt
      ? `${formatRelativeUpdated(state.lastUpdatedAt)} (stale)`
      : (err?.status === 429 ? "Rate limit reached" : "Weather unavailable");
    setBanner({
      kind: "error",
      message: msg,
      actionLabel: "Retry",
      dismissible: Boolean(state.weather),
      onAction: () => loadWeatherForCurrentLocation({ showSkeleton: !state.weather }),
      onDismiss: clearBanner,
    });

    if (!state.weather) {
      renderErrorState(els.dashboardGrid, {
        title: "Weather unavailable",
        message: msg,
        onRetry: () => loadWeatherForCurrentLocation({ showSkeleton: true }),
      });
    }
  } finally {
    if (state.weatherAbort === controller) {
      state.weatherAbort = null;
    }
    els.refreshBtn.disabled = false;
    els.refreshIcon.classList.remove("is-spinning");
  }
}

async function detectLocation({ userInitiated = false } = {}) {
  if (userInitiated) {
    els.locationLabel.textContent = "Locating…";
  }

  try {
    const coords = await getBrowserLocation();
    const resolved = await reverseGeocode(coords.latitude, coords.longitude);
    selectLocation(resolved);
    closeSearch();
  } catch (err) {
    const isDenied = err.code === "DENIED";
    const fallback = state.location || { ...DEFAULT_CITY };
    updateLocationLabel();

    setBanner({
      kind: "warn",
      message: isDenied
        ? `Location access was denied. Showing ${fallback.name} — search below to choose another city.`
        : `Couldn't detect your location automatically. Showing ${fallback.name} — search or retry anytime.`,
      actionLabel: "Retry GPS",
      dismissible: true,
      onAction: () => detectLocation({ userInitiated: true }),
      onDismiss: clearBanner,
    });

    // Requirement: If denied or unavailable, show city search (default: Pune)
    openSearch({ focus: false });

    if (!state.weather) {
      loadWeatherForCurrentLocation({ showSkeleton: true });
    }
  }
}

/* ---------- Events & Lifecycle ---------- */
function bindGlobalEvents() {
  els.openSearchBtn.addEventListener("click", toggleSearch);
  els.closeSearchBtn.addEventListener("click", closeSearch);
  els.clearSearchBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    els.clearSearchBtn.hidden = true;
    els.searchStatus.hidden = true;
    renderSearchResults([]);
    els.searchInput.focus();
  });

  els.searchInput.addEventListener("input", () => {
    clearTimeout(state.searchDebounce);
    state.searchDebounce = setTimeout(() => runCitySearch(els.searchInput.value), 260);
  });

  els.searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSearch();
      els.openSearchBtn.focus();
    } else if (e.key === "Enter") {
      const first = els.searchResults.querySelector(".search-result-btn");
      if (first) first.click();
    }
  });

  document.querySelectorAll(".quick-city-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const name = btn.dataset.city;
      els.searchInput.value = name;
      els.clearSearchBtn.hidden = false;
      els.searchStatus.hidden = false;
      els.searchStatus.textContent = `Loading ${name}…`;
      try {
        const results = await searchCities(name);
        if (results[0]) {
          selectLocation(results[0]);
          closeSearch();
        } else {
          els.searchStatus.textContent = `Couldn't find "${name}".`;
        }
      } catch {
        els.searchStatus.textContent = "Network error while searching.";
      }
    });
  });

  els.locateBtn.addEventListener("click", () => detectLocation({ userInitiated: true }));
  els.searchLocateBtn.addEventListener("click", () => detectLocation({ userInitiated: true }));
  els.refreshBtn.addEventListener("click", () => loadWeatherForCurrentLocation({ showSkeleton: false }));

  // Keep sky phase & sun arc fresh every minute
  clock.onMinuteTick = () => {
    syncSky();
    updateRelativeTimestamp();
  };

  // Pause animations & clock when tab is hidden
  document.addEventListener("visibilitychange", () => {
    const hidden = document.hidden;
    document.documentElement.classList.toggle("is-hidden", hidden);
    sky.setHidden(hidden);
    if (hidden) {
      clock.pause();
    } else {
      clock.resume();
      updateRelativeTimestamp();
      // Refresh if stale (> 10 minutes) when returning to tab
      if (state.lastUpdatedAt && Date.now() - state.lastUpdatedAt >= REFRESH_INTERVAL_MS) {
        loadWeatherForCurrentLocation({ showSkeleton: false });
      }
    }
  });

  // React to system theme & reduced-motion preference changes
  const darkQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
  darkQuery?.addEventListener?.("change", (e) => {
    state.colorSchemeDark = e.matches;
    if (state.settings.theme === "auto") applySettings();
  });

  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  motionQuery?.addEventListener?.("change", (e) => {
    state.reducedMotion = e.matches;
    settingsDrawer.setSettings(state.settings, { reducedMotion: state.reducedMotion });
    applySettings();
  });

  // React to offline / online transitions
  window.addEventListener("offline", () => {
    setBanner({
      kind: "error",
      message: "You went offline. Weather updates are paused until you reconnect.",
      actionLabel: "Retry",
      dismissible: true,
      onAction: () => loadWeatherForCurrentLocation({ showSkeleton: !state.weather }),
      onDismiss: clearBanner,
    });
  });

  window.addEventListener("online", () => {
    if (state.banner?.kind === "error") clearBanner();
    loadWeatherForCurrentLocation({ showSkeleton: !state.weather });
  });
}

function startTimers() {
  clearInterval(state.refreshTimer);
  state.refreshTimer = setInterval(() => {
    if (!document.hidden) {
      loadWeatherForCurrentLocation({ showSkeleton: false });
    }
  }, REFRESH_INTERVAL_MS);

  clearInterval(state.relativeTimer);
  state.relativeTimer = setInterval(() => {
    if (!document.hidden) {
      updateRelativeTimestamp();
    }
  }, 30 * 1000);
}

/* ---------- Boot ---------- */
function init() {
  initRipples();
  settingsDrawer.setSettings(state.settings, { reducedMotion: state.reducedMotion });
  applySettings();
  updateLocationLabel();
  renderSkeletons(els.dashboardGrid, state.settings);
  bindGlobalEvents();
  clock.start();
  startTimers();

  // If user previously chose a city manually, load it right away;
  // otherwise attempt browser geolocation (falling back to Pune + search if denied/unavailable).
  const savedLoc = loadSavedLocation();
  if (savedLoc && savedLoc.source === "manual") {
    loadWeatherForCurrentLocation({ showSkeleton: true });
  } else {
    detectLocation({ userInitiated: false });
  }
}

init();
