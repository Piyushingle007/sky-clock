import { DEFAULT_CARD_ORDER, DEFAULT_SETTINGS, STORAGE_KEYS } from "./config.js";

function sanitizeSettings(raw) {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(raw && typeof raw === "object" ? raw : {}),
  };

  if (!["light", "dark", "auto"].includes(merged.theme)) {
    merged.theme = DEFAULT_SETTINGS.theme;
  }
  if (!["blue", "red", "yellow", "green"].includes(merged.accent)) {
    merged.accent = DEFAULT_SETTINGS.accent;
  }
  if (!["12", "24"].includes(merged.hourFormat)) {
    merged.hourFormat = DEFAULT_SETTINGS.hourFormat;
  }
  if (!["c", "f"].includes(merged.unit)) {
    merged.unit = DEFAULT_SETTINGS.unit;
  }
  if (!["off", "low", "full"].includes(merged.animIntensity)) {
    merged.animIntensity = DEFAULT_SETTINGS.animIntensity;
  }
  merged.showSeconds = typeof merged.showSeconds === "boolean"
    ? merged.showSeconds
    : DEFAULT_SETTINGS.showSeconds;

  // Validate cardOrder contains every known card exactly once
  const validIds = new Set(DEFAULT_CARD_ORDER);
  const incomingOrder = Array.isArray(merged.cardOrder) ? merged.cardOrder : [];
  const nextOrder = [];
  for (const id of incomingOrder) {
    if (validIds.has(id) && !nextOrder.includes(id)) {
      nextOrder.push(id);
    }
  }
  for (const id of DEFAULT_CARD_ORDER) {
    if (!nextOrder.includes(id)) {
      nextOrder.push(id);
    }
  }
  merged.cardOrder = nextOrder;

  // Validate cardVisibility
  const vis = {};
  const rawVis = merged.cardVisibility && typeof merged.cardVisibility === "object"
    ? merged.cardVisibility
    : {};
  for (const id of DEFAULT_CARD_ORDER) {
    vis[id] = typeof rawVis[id] === "boolean" ? rawVis[id] : true;
  }
  merged.cardVisibility = vis;

  return merged;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return sanitizeSettings(null);
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return sanitizeSettings(null);
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or privacy-mode failures gracefully.
  }
}

export function resetSettings() {
  const defaults = sanitizeSettings(null);
  try {
    localStorage.removeItem(STORAGE_KEYS.settings);
  } catch {
    // Ignore.
  }
  return defaults;
}

export function loadSavedLocation() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.location);
    if (!raw) return null;
    const loc = JSON.parse(raw);
    if (
      loc &&
      typeof loc.name === "string" &&
      Number.isFinite(Number(loc.latitude)) &&
      Number.isFinite(Number(loc.longitude))
    ) {
      return {
        name: loc.name,
        region: typeof loc.region === "string" ? loc.region : "",
        country: typeof loc.country === "string" ? loc.country : "",
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
        source: loc.source === "gps" ? "gps" : "manual",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocation(loc) {
  try {
    if (!loc) return;
    localStorage.setItem(STORAGE_KEYS.location, JSON.stringify(loc));
  } catch {
    // Ignore.
  }
}
