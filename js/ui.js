import {
  CARD_META,
  escapeHtml,
  formatTempWithUnit,
  formatWind,
  getUvInfo,
  getWeatherInfo,
  getWindCompass,
} from "./config.js";
import { renderWeatherIcon } from "./icons.js";
import { parseLocalIso } from "./weather-api.js";

/**
 * Format an ISO wall-clock time ("2026-12-24T06:58") to 12h or 24h display.
 */
function formatClockTime(iso, hourFormat) {
  const parts = parseLocalIso(iso);
  if (!parts) return "—";
  const m = String(parts.minute).padStart(2, "0");
  if (hourFormat === "24") {
    return `${String(parts.hour).padStart(2, "0")}:${m}`;
  }
  const period = parts.hour >= 12 ? "PM" : "AM";
  const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  return `${h12}:${m} ${period}`;
}

function formatHourShort(iso, hourFormat) {
  const parts = parseLocalIso(iso);
  if (!parts) return "—";
  if (hourFormat === "24") {
    return `${String(parts.hour).padStart(2, "0")}:00`;
  }
  const period = parts.hour >= 12 ? "PM" : "AM";
  const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  return `${h12} ${period}`;
}

function formatDayName(dateStr, index) {
  if (index === 0) return "Today";
  const p = parseLocalIso(dateStr);
  if (!p) return "—";
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day));
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(d);
}

function formatDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "—";
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Compute current minutes since midnight in the weather location's timezone.
 */
function getNowMinutesInTz(timezone) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    let h = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
    if (h === 24) h = 0;
    const m = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
    return h * 60 + m;
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
}

export function formatRelativeUpdated(timestampMs) {
  if (!timestampMs) return "Not yet updated";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return "Updated just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return "Updated 1m ago";
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `Updated ${diffHr}h ago`;
}

export function renderStatusBanner(el, banner) {
  if (!el) return;
  if (!banner) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }

  const iconName = banner.kind === "error"
    ? "cloud_off"
    : banner.kind === "warn"
      ? "location_off"
      : "info";

  el.hidden = false;
  el.dataset.kind = banner.kind || "info";
  el.innerHTML = `
    <div class="banner-left">
      <span class="material-symbols-rounded" aria-hidden="true">${iconName}</span>
      <span>${escapeHtml(banner.message)}</span>
    </div>
    <div class="banner-actions">
      ${banner.actionLabel ? `<button type="button" class="banner-btn ripple-surface" id="banner-action-btn">${escapeHtml(banner.actionLabel)}</button>` : ""}
      ${banner.dismissible ? `<button type="button" class="banner-dismiss ripple-surface" id="banner-dismiss-btn" aria-label="Dismiss notice"><span class="material-symbols-rounded">close</span></button>` : ""}
    </div>
  `;

  const actionBtn = el.querySelector("#banner-action-btn");
  if (actionBtn && typeof banner.onAction === "function") {
    actionBtn.addEventListener("click", banner.onAction);
  }
  const dismissBtn = el.querySelector("#banner-dismiss-btn");
  if (dismissBtn && typeof banner.onDismiss === "function") {
    dismissBtn.addEventListener("click", banner.onDismiss);
  }
}

export function renderSkeletons(gridEl, settings) {
  if (!gridEl) return;
  const cards = settings.cardOrder.filter((id) => settings.cardVisibility[id]);
  if (!cards.length) {
    gridEl.innerHTML = renderAllHiddenState();
    return;
  }

  gridEl.innerHTML = cards
    .map((id, idx) => {
      const meta = CARD_META[id];
      let body = "";
      if (id === "current") {
        body = `
          <div class="current-body">
            <div>
              <div class="skeleton skel-temp"></div>
              <div class="skeleton skel-line"></div>
              <div class="skeleton skel-line-sm"></div>
            </div>
            <div class="skeleton skel-icon"></div>
          </div>`;
      } else if (id === "details") {
        body = `<div class="metrics-grid">${Array(6).fill('<div class="skeleton skel-tile"></div>').join("")}</div>`;
      } else if (id === "hourly") {
        body = `<div class="hourly-strip">${Array(10).fill('<div class="skeleton skel-hour"></div>').join("")}</div>`;
      } else if (id === "sun") {
        body = `<div class="skeleton skel-arc"></div><div class="skeleton skel-line"></div>`;
      } else if (id === "daily") {
        body = `<div class="daily-list">${Array(7).fill('<div class="skeleton skel-row"></div>').join("")}</div>`;
      }

      return `
        <section class="w-card ${meta.className}" style="--stagger:${idx}" aria-busy="true" aria-label="Loading ${escapeHtml(meta.label)}">
          <div class="card-header">
            <div class="card-title-row">
              <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
              <h2 class="card-title">${escapeHtml(meta.label)}</h2>
            </div>
          </div>
          ${body}
        </section>`;
    })
    .join("");
}

export function renderErrorState(gridEl, { title, message, onRetry }) {
  gridEl.innerHTML = `
    <section class="w-card empty-state" role="alert">
      <span class="material-symbols-rounded" aria-hidden="true">cloud_off</span>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      <button type="button" class="filled-btn ripple-surface" id="empty-retry-btn">
        <span class="material-symbols-rounded" aria-hidden="true">refresh</span>
        <span>Try again</span>
      </button>
    </section>
  `;
  const btn = gridEl.querySelector("#empty-retry-btn");
  if (btn && typeof onRetry === "function") {
    btn.addEventListener("click", onRetry);
  }
}

function renderAllHiddenState() {
  return `
    <section class="w-card empty-state">
      <span class="material-symbols-rounded" aria-hidden="true">visibility_off</span>
      <h2>All cards are hidden</h2>
      <p>Open Customize to show your preferred weather cards again.</p>
    </section>
  `;
}

export function renderDashboard(gridEl, { weather, location, settings, animateEntrance = false }) {
  if (!gridEl || !weather) return;
  const visibleIds = settings.cardOrder.filter((id) => settings.cardVisibility[id]);

  if (!visibleIds.length) {
    gridEl.innerHTML = renderAllHiddenState();
    return;
  }

  gridEl.innerHTML = visibleIds
    .map((id, idx) => renderCard(id, idx, { weather, location, settings, animateEntrance }))
    .join("");
}

function renderCard(id, index, ctx) {
  const meta = CARD_META[id];
  const enterClass = ctx.animateEntrance ? " is-entering" : "";

  switch (id) {
    case "current":
      return renderCurrentCard(meta, index, enterClass, ctx);
    case "details":
      return renderDetailsCard(meta, index, enterClass, ctx);
    case "hourly":
      return renderHourlyCard(meta, index, enterClass, ctx);
    case "sun":
      return renderSunCard(meta, index, enterClass, ctx);
    case "daily":
      return renderDailyCard(meta, index, enterClass, ctx);
    default:
      return "";
  }
}

function renderCurrentCard(meta, idx, enterClass, { weather, settings }) {
  const cur = weather.current;
  const info = getWeatherInfo(cur.weatherCode, cur.isDay);
  const unit = settings.unit;
  const high = weather.today ? formatTempWithUnit(weather.today.tempMaxC, unit) : "—";
  const low = weather.today ? formatTempWithUnit(weather.today.tempMinC, unit) : "—";

  return `
    <section class="w-card ${meta.className}${enterClass}" style="--stagger:${idx}" aria-label="${escapeHtml(meta.label)}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
          <h2 class="card-title">${escapeHtml(meta.label)}</h2>
        </div>
        <span class="card-badge">${escapeHtml(info.label)}</span>
      </div>

      <div class="current-body">
        <div class="current-temp-group">
          <div class="current-temp">${formatTempWithUnit(cur.tempC, unit)}<span style="font-size:0.42em;vertical-align:top;opacity:0.78;margin-left:2px">${unit === "f" ? "F" : "C"}</span></div>
          <div class="current-condition">${escapeHtml(info.label)}</div>
          <div class="current-feels">Feels like ${formatTempWithUnit(cur.feelsLikeC, unit)} · H ${high} · L ${low}</div>
        </div>
        <div class="current-icon-box">
          ${renderWeatherIcon(info.icon, { label: info.label })}
        </div>
      </div>

      <div class="current-summary-pills">
        <span class="mini-pill">
          <span class="material-symbols-rounded" aria-hidden="true">water_drop</span>
          <span>Humidity ${Math.round(cur.humidity)}%</span>
        </span>
        <span class="mini-pill">
          <span class="material-symbols-rounded" aria-hidden="true">umbrella</span>
          <span>Rain ${Math.round(cur.rainChance)}%</span>
        </span>
        <span class="mini-pill">
          <span class="material-symbols-rounded" aria-hidden="true">air</span>
          <span>${formatWind(cur.windSpeedKmh, unit)} ${getWindCompass(cur.windDirDeg)}</span>
        </span>
      </div>
    </section>
  `;
}

function renderDetailsCard(meta, idx, enterClass, { weather, settings }) {
  const cur = weather.current;
  const today = weather.today;
  const unit = settings.unit;
  const uvVal = Number.isFinite(Number(cur.uvIndex)) ? Number(cur.uvIndex) : 0;
  const uvInfo = getUvInfo(uvVal);

  const sunriseText = today?.sunrise ? formatClockTime(today.sunrise, settings.hourFormat) : "—";
  const sunsetText = today?.sunset ? formatClockTime(today.sunset, settings.hourFormat) : "—";

  return `
    <section class="w-card ${meta.className}${enterClass}" style="--stagger:${idx}" aria-label="${escapeHtml(meta.label)}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
          <h2 class="card-title">${escapeHtml(meta.label)}</h2>
        </div>
        <span class="card-badge">${cur.isDay ? "Daytime" : "Nighttime"}</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">humidity_percentage</span>
            Humidity
          </span>
          <span class="metric-value">${Math.round(cur.humidity)}%</span>
          <span class="metric-sub">${cur.humidity > 70 ? "Humid air" : cur.humidity < 30 ? "Dry air" : "Comfortable"}</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">air</span>
            Wind
          </span>
          <span class="metric-value">${formatWind(cur.windSpeedKmh, unit)}</span>
          <span class="metric-sub">${getWindCompass(cur.windDirDeg) || "Calm"} direction</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">wb_sunny</span>
            UV Index
          </span>
          <span class="metric-value">${uvVal.toFixed(1)}</span>
          <span class="metric-sub"><span class="uv-badge" style="background:${uvInfo.color}"></span>${uvInfo.label}</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">rainy</span>
            Rain chance
          </span>
          <span class="metric-value">${Math.round(cur.rainChance)}%</span>
          <span class="metric-sub">Peak today ${Math.round(today?.rainChance ?? 0)}%</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">wb_twilight</span>
            Sunrise
          </span>
          <span class="metric-value" style="font-size:1.05rem">${sunriseText}</span>
          <span class="metric-sub">First light</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">
            <span class="material-symbols-rounded" aria-hidden="true">bedtime</span>
            Sunset
          </span>
          <span class="metric-value" style="font-size:1.05rem">${sunsetText}</span>
          <span class="metric-sub">Dusk begins</span>
        </div>
      </div>
    </section>
  `;
}

function renderHourlyCard(meta, idx, enterClass, { weather, settings }) {
  const unit = settings.unit;
  const items = weather.hourly.slice(0, 24).map((h, i) => {
    const info = getWeatherInfo(h.weatherCode, h.isDay);
    const label = i === 0 ? "Now" : formatHourShort(h.time, settings.hourFormat);
    const rain = Math.round(h.rainChance || 0);
    return `
      <div class="hour-item${i === 0 ? " is-now" : ""}" role="listitem" aria-label="${label}, ${formatTempWithUnit(h.tempC, unit)}, ${info.label}, ${rain}% rain chance">
        <span class="hour-time">${label}</span>
        <div class="hour-icon">${renderWeatherIcon(info.icon)}</div>
        <span class="hour-temp">${formatTempWithUnit(h.tempC, unit)}</span>
        <span class="hour-rain">${rain > 0 ? `<span class="material-symbols-rounded" aria-hidden="true">water_drop</span>${rain}%` : "&nbsp;"}</span>
      </div>
    `;
  }).join("");

  return `
    <section class="w-card ${meta.className}${enterClass}" style="--stagger:${idx}" aria-label="${escapeHtml(meta.label)}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
          <h2 class="card-title">${escapeHtml(meta.label)}</h2>
        </div>
        <span class="card-badge">Scroll →</span>
      </div>
      <div class="hourly-strip" role="list" aria-label="Hourly forecast">
        ${items}
      </div>
    </section>
  `;
}

function renderSunCard(meta, idx, enterClass, { weather, settings }) {
  const today = weather.today;
  const riseParts = parseLocalIso(today?.sunrise);
  const setParts = parseLocalIso(today?.sunset);
  const riseMin = riseParts ? riseParts.hour * 60 + riseParts.minute : 360;
  const setMin = setParts ? setParts.hour * 60 + setParts.minute : 1080;
  const nowMin = getNowMinutesInTz(weather.timezone);

  const dayLengthMin = Math.max(setMin - riseMin, 1);
  const rawProgress = (nowMin - riseMin) / dayLengthMin;
  const isDaylight = rawProgress >= 0 && rawProgress <= 1;
  const clamped = Math.max(0, Math.min(1, rawProgress));

  // Quadratic Bezier arc from (24, 128) through control (160, -24) to (296, 128)
  const p0 = { x: 24, y: 128 };
  const p1 = { x: 160, y: -12 };
  const p2 = { x: 296, y: 128 };
  const t = clamped;
  const sunX = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x;
  const sunY = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y;

  // Compute partial progress path via sampled polyline so curve accuracy is exact
  let progressPath = `M ${p0.x} ${p0.y}`;
  if (isDaylight && clamped > 0.005) {
    const steps = 28;
    for (let i = 1; i <= steps; i++) {
      const s = (clamped * i) / steps;
      const sx = (1 - s) * (1 - s) * p0.x + 2 * (1 - s) * s * p1.x + s * s * p2.x;
      const sy = (1 - s) * (1 - s) * p0.y + 2 * (1 - s) * s * p1.y + s * s * p2.y;
      progressPath += ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    }
  }

  let statusText = "";
  if (nowMin < riseMin) {
    statusText = `Sunrise in ${formatDuration(riseMin - nowMin)} · ${formatDuration(dayLengthMin)} daylight`;
  } else if (nowMin > setMin) {
    statusText = `Sun set ${formatDuration(nowMin - setMin)} ago · ${formatDuration(dayLengthMin)} daylight`;
  } else {
    statusText = `${formatDuration(setMin - nowMin)} of daylight remaining`;
  }

  const riseLabel = today?.sunrise ? formatClockTime(today.sunrise, settings.hourFormat) : "—";
  const setLabel = today?.sunset ? formatClockTime(today.sunset, settings.hourFormat) : "—";
  const markerFill = isDaylight ? "#fbbc04" : "#cbd5e1";

  return `
    <section class="w-card ${meta.className}${enterClass}" style="--stagger:${idx}" aria-label="${escapeHtml(meta.label)}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
          <h2 class="card-title">${escapeHtml(meta.label)}</h2>
        </div>
        <span class="card-badge">${formatDuration(dayLengthMin)}</span>
      </div>

      <div class="sun-arc-wrap">
        <svg class="sun-arc-svg" viewBox="0 0 320 150" role="img" aria-label="Sun position: ${isDaylight ? Math.round(clamped * 100) + '% through daylight' : 'below horizon'}. Sunrise ${riseLabel}, sunset ${setLabel}">
          <defs>
            <linearGradient id="sunArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#f97316"/>
              <stop offset="50%" stop-color="#fbbc04"/>
              <stop offset="100%" stop-color="#ef4444"/>
            </linearGradient>
            <radialGradient id="sunGlowMarker">
              <stop offset="0%" stop-color="${markerFill}" stop-opacity="0.85"/>
              <stop offset="100%" stop-color="${markerFill}" stop-opacity="0"/>
            </radialGradient>
          </defs>

          <!-- Horizon line -->
          <line x1="12" y1="128" x2="308" y2="128" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5"/>

          <!-- Dashed full trajectory -->
          <path d="M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}" fill="none" stroke="currentColor" stroke-opacity="0.24" stroke-width="2.5" stroke-dasharray="6 6" stroke-linecap="round"/>

          <!-- Elapsed daylight arc -->
          ${isDaylight ? `<path d="${progressPath}" fill="none" stroke="url(#sunArcGrad)" stroke-width="4" stroke-linecap="round"/>` : ""}

          <!-- Sunrise / Sunset horizon anchors -->
          <circle cx="${p0.x}" cy="${p0.y}" r="4.5" fill="#fb923c"/>
          <circle cx="${p2.x}" cy="${p2.y}" r="4.5" fill="#f87171"/>

          <!-- Current sun / moon marker -->
          ${isDaylight ? `
            <circle cx="${sunX.toFixed(1)}" cy="${sunY.toFixed(1)}" r="19" fill="url(#sunGlowMarker)"/>
            <circle cx="${sunX.toFixed(1)}" cy="${sunY.toFixed(1)}" r="8.5" fill="#fbbc04" stroke="#ffffff" stroke-width="2.5"/>
          ` : `
            <circle cx="${(nowMin < riseMin ? p0.x : p2.x)}" cy="${p0.y}" r="14" fill="url(#sunGlowMarker)"/>
            <circle cx="${(nowMin < riseMin ? p0.x : p2.x)}" cy="${p0.y}" r="6.5" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
          `}
        </svg>

        <div class="sun-times-row">
          <div class="sun-end">
            <span class="material-symbols-rounded" aria-hidden="true">wb_twilight</span>
            <div>
              <div class="sun-end-label">Sunrise</div>
              <div class="sun-end-time">${riseLabel}</div>
            </div>
          </div>
          <div class="sun-end align-right">
            <span class="material-symbols-rounded" aria-hidden="true" style="color:#fb923c">nights_stay</span>
            <div>
              <div class="sun-end-label">Sunset</div>
              <div class="sun-end-time">${setLabel}</div>
            </div>
          </div>
        </div>

        <div class="sun-status-pill">${escapeHtml(statusText)}</div>
      </div>
    </section>
  `;
}

function renderDailyCard(meta, idx, enterClass, { weather, settings }) {
  const unit = settings.unit;
  const days = weather.daily.slice(0, 7);
  const mins = days.map((d) => Number(d.tempMinC)).filter(Number.isFinite);
  const maxs = days.map((d) => Number(d.tempMaxC)).filter(Number.isFinite);
  const globalMin = mins.length ? Math.min(...mins) : 0;
  const globalMax = maxs.length ? Math.max(...maxs) : 30;
  const span = Math.max(globalMax - globalMin, 1);

  const rows = days
    .map((d, i) => {
      const info = getWeatherInfo(d.weatherCode, 1);
      const low = Number(d.tempMinC);
      const high = Number(d.tempMaxC);
      const leftPct = Number.isFinite(low) ? ((low - globalMin) / span) * 100 : 0;
      const widthPct = Number.isFinite(low) && Number.isFinite(high)
        ? Math.max(((high - low) / span) * 100, 8)
        : 20;
      const rain = Math.round(d.rainChance || 0);

      return `
        <div class="daily-row${i === 0 ? " is-today" : ""}">
          <span class="daily-day">${formatDayName(d.date, i)}</span>
          <div class="daily-icon">${renderWeatherIcon(info.icon)}</div>
          <div class="daily-cond-col">
            <span class="daily-cond">${escapeHtml(info.label)}</span>
            ${rain >= 15 ? `<span class="daily-rain">${rain}% rain</span>` : ""}
          </div>
          <span class="daily-temp low">${formatTempWithUnit(low, unit)}</span>
          <div class="temp-bar-track" aria-hidden="true">
            <div class="temp-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${Math.min(widthPct, 100 - leftPct).toFixed(1)}%"></div>
          </div>
          <span class="daily-temp">${formatTempWithUnit(high, unit)}</span>
        </div>
      `;
    })
    .join("");

  return `
    <section class="w-card ${meta.className}${enterClass}" style="--stagger:${idx}" aria-label="${escapeHtml(meta.label)}">
      <div class="card-header">
        <div class="card-title-row">
          <span class="material-symbols-rounded" aria-hidden="true">${meta.icon}</span>
          <h2 class="card-title">${escapeHtml(meta.label)}</h2>
        </div>
        <span class="card-badge">Week range</span>
      </div>
      <div class="daily-list">
        ${rows}
      </div>
    </section>
  `;
}

/**
 * Global Material Design 3 ink ripple effect for elements with .ripple-surface.
 */
export function initRipples() {
  document.addEventListener("pointerdown", (e) => {
    const htmlAnim = document.documentElement.dataset.anim;
    if (htmlAnim === "off") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    const target = e.target.closest(".ripple-surface");
    if (!target || target.disabled) return;

    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ink = document.createElement("span");
    ink.className = "ripple-ink";
    ink.style.width = `${size}px`;
    ink.style.height = `${size}px`;
    ink.style.left = `${e.clientX - rect.left - size / 2}px`;
    ink.style.top = `${e.clientY - rect.top - size / 2}px`;
    target.appendChild(ink);

    ink.addEventListener("animationend", () => ink.remove(), { once: true });
    setTimeout(() => ink.remove(), 700);
  });
}
