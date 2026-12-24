export const STORAGE_KEYS = {
  settings: "skyclock.settings.v1",
  location: "skyclock.location.v1",
};

export const REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export const DEFAULT_CITY = {
  name: "Pune",
  region: "Maharashtra",
  country: "India",
  latitude: 18.5204,
  longitude: 73.8567,
  source: "default",
};

export const CARD_META = {
  current: {
    id: "current",
    label: "Current weather",
    icon: "thermostat",
    className: "card-current",
  },
  details: {
    id: "details",
    label: "Conditions & metrics",
    icon: "air",
    className: "card-details",
  },
  hourly: {
    id: "hourly",
    label: "Next 24 hours",
    icon: "schedule",
    className: "card-hourly",
  },
  sun: {
    id: "sun",
    label: "Sunrise & sunset arc",
    icon: "wb_twilight",
    className: "card-sun",
  },
  daily: {
    id: "daily",
    label: "7-day forecast",
    icon: "calendar_month",
    className: "card-daily",
  },
};

export const DEFAULT_CARD_ORDER = ["current", "details", "hourly", "sun", "daily"];

export const DEFAULT_SETTINGS = {
  theme: "dark",        // "light" | "dark" | "auto"
  accent: "blue",       // "blue" | "red" | "yellow" | "green"
  hourFormat: "12",     // "12" | "24"
  unit: "c",            // "c" | "f"
  showSeconds: true,
  animIntensity: "full", // "off" | "low" | "full"
  cardOrder: [...DEFAULT_CARD_ORDER],
  cardVisibility: {
    current: true,
    details: true,
    hourly: true,
    sun: true,
    daily: true,
  },
};

/**
 * Map WMO weather interpretation codes (Open-Meteo) to label, icon kind, and sky scene.
 */
export function getWeatherInfo(code, isDay = 1) {
  const day = Boolean(isDay);
  const c = Number(code);

  if (c === 0) {
    return { label: day ? "Clear sky" : "Clear night", icon: day ? "clear-day" : "clear-night", scene: "clear" };
  }
  if (c === 1) {
    return { label: "Mainly clear", icon: day ? "partly-day" : "partly-night", scene: "partly" };
  }
  if (c === 2) {
    return { label: "Partly cloudy", icon: day ? "partly-day" : "partly-night", scene: "partly" };
  }
  if (c === 3) {
    return { label: "Overcast", icon: "cloudy", scene: "overcast" };
  }
  if (c === 45 || c === 48) {
    return { label: c === 48 ? "Freezing fog" : "Foggy", icon: "fog", scene: "fog" };
  }
  if (c >= 51 && c <= 57) {
    return { label: c >= 56 ? "Freezing drizzle" : "Drizzle", icon: "drizzle", scene: "rain" };
  }
  if (c === 61) {
    return { label: "Light rain", icon: "rain", scene: "rain" };
  }
  if (c === 63) {
    return { label: "Rain", icon: "rain", scene: "rain" };
  }
  if (c === 65 || c === 66 || c === 67) {
    return { label: c === 65 ? "Heavy rain" : "Freezing rain", icon: "heavy-rain", scene: "rain-heavy" };
  }
  if (c >= 71 && c <= 77) {
    return { label: c === 75 ? "Heavy snow" : "Snow", icon: "snow", scene: "snow" };
  }
  if (c >= 80 && c <= 82) {
    return { label: c === 82 ? "Heavy showers" : "Rain showers", icon: c === 82 ? "heavy-rain" : "rain", scene: c === 82 ? "rain-heavy" : "rain" };
  }
  if (c === 85 || c === 86) {
    return { label: "Snow showers", icon: "snow", scene: "snow" };
  }
  if (c === 95 || c === 96 || c === 99) {
    return { label: c >= 96 ? "Severe storm" : "Thunderstorm", icon: "storm", scene: "storm" };
  }

  return { label: "Fair", icon: day ? "partly-day" : "partly-night", scene: "partly" };
}

export function getUvInfo(uvValue) {
  const uv = Number(uvValue);
  if (!Number.isFinite(uv) || uv < 0) return { label: "—", color: "var(--uv-low)" };
  if (uv < 3) return { label: "Low", color: "var(--uv-low)" };
  if (uv < 6) return { label: "Moderate", color: "var(--uv-mod)" };
  if (uv < 8) return { label: "High", color: "var(--uv-high)" };
  if (uv < 11) return { label: "Very high", color: "var(--uv-very-high)" };
  return { label: "Extreme", color: "var(--uv-extreme)" };
}

export function getWindCompass(deg) {
  const d = Number(deg);
  if (!Number.isFinite(d)) return "";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((d % 360) + 360) % 360 / 45) % 8];
}

export function formatTempValue(celsius, unit) {
  if (!Number.isFinite(Number(celsius))) return "—";
  const val = unit === "f" ? (Number(celsius) * 9) / 5 + 32 : Number(celsius);
  return `${Math.round(val)}`;
}

export function formatTempWithUnit(celsius, unit) {
  const num = formatTempValue(celsius, unit);
  return num === "—" ? "—" : `${num}°`;
}

export function formatWind(kmh, unit) {
  if (!Number.isFinite(Number(kmh))) return "—";
  if (unit === "f") {
    return `${Math.round(Number(kmh) * 0.621371)} mph`;
  }
  return `${Math.round(Number(kmh))} km/h`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
