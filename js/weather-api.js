const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const BIGDATACLOUD_REVERSE = "https://api.bigdatacloud.net/data/reverse-geocode-client";

async function fetchJson(url, { timeoutMs = 12000, signal } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);

  const onExternalAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw signal.reason || new DOMException("Aborted", "AbortError");
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      let reason = "";
      try {
        const body = await res.json();
        if (body && typeof body.reason === "string") reason = body.reason;
      } catch {
        // Ignore non-JSON error bodies.
      }
      const err = new Error(reason || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Request current position via the browser Geolocation API.
 */
export function getBrowserLocation({ timeoutMs = 9000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(Object.assign(new Error("Geolocation unavailable"), { code: "UNAVAILABLE" }));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        let code = "UNAVAILABLE";
        if (err.code === err.PERMISSION_DENIED) code = "DENIED";
        else if (err.code === err.TIMEOUT) code = "TIMEOUT";
        reject(Object.assign(new Error(err.message || "Location error"), { code }));
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 5 * 60 * 1000,
      }
    );
  });
}

/**
 * Reverse geocode coordinates using BigDataCloud client-side API.
 */
export async function reverseGeocode(lat, lon) {
  const url = `${BIGDATACLOUD_REVERSE}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
  try {
    const data = await fetchJson(url, { timeoutMs: 8000 });
    const name = data.city || data.locality || data.principalSubdivision || "Current location";
    const region = data.principalSubdivision && data.principalSubdivision !== name
      ? data.principalSubdivision
      : "";
    const country = data.countryName || "";
    return {
      name,
      region,
      country,
      latitude: Number(lat),
      longitude: Number(lon),
      source: "gps",
    };
  } catch {
    return {
      name: `${Number(lat).toFixed(2)}°, ${Number(lon).toFixed(2)}°`,
      region: "",
      country: "",
      latitude: Number(lat),
      longitude: Number(lon),
      source: "gps",
    };
  }
}

/**
 * Search cities using Open-Meteo Geocoding API.
 */
export async function searchCities(query, { signal } = {}) {
  const trimmed = String(query || "").trim();
  if (trimmed.length < 2) return [];

  const url = `${OPEN_METEO_GEOCODE}?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`;
  const data = await fetchJson(url, { timeoutMs: 9000, signal });
  if (!Array.isArray(data.results)) return [];

  return data.results.map((item) => ({
    name: item.name,
    region: item.admin1 || "",
    country: item.country || item.country_code || "",
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
    source: "manual",
  }));
}

/**
 * Fetch current weather, next 24h hourly, and 7-day forecast from Open-Meteo.
 * Always requests metric units (°C, km/h) so toggling °C/°F is instantaneous.
 */
export async function fetchWeather(lat, lon, { signal } = {}) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: "auto",
    forecast_days: "7",
    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "is_day",
      "weather_code",
      "cloud_cover",
      "wind_speed_10m",
      "wind_direction_10m",
      "precipitation_probability",
      "uv_index",
    ].join(","),
    hourly: [
      "temperature_2m",
      "precipitation_probability",
      "weather_code",
      "is_day",
      "uv_index",
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "sunrise",
      "sunset",
      "uv_index_max",
      "precipitation_probability_max",
    ].join(","),
  });

  const data = await fetchJson(`${OPEN_METEO_FORECAST}?${params.toString()}`, {
    timeoutMs: 12000,
    signal,
  });

  if (!data || !data.current || !data.hourly || !data.daily) {
    throw new Error("Incomplete weather response");
  }

  return normalizeWeather(data);
}

/**
 * Parse an ISO local wall-clock string ("2026-12-24T06:58") into numeric parts.
 */
export function parseLocalIso(iso) {
  if (!iso || typeof iso !== "string") return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: match[4] !== undefined ? Number(match[4]) : 0,
    minute: match[5] !== undefined ? Number(match[5]) : 0,
    key: `${match[1]}-${match[2]}-${match[3]}T${match[4] ?? "00"}`,
    dateKey: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

function normalizeWeather(data) {
  const timezone = data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const cur = data.current;
  const currentHourKey = parseLocalIso(cur.time)?.key;

  // Locate index of current hour inside hourly array
  const times = data.hourly.time || [];
  let startIdx = times.findIndex((t) => t.startsWith(currentHourKey || ""));
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let i = startIdx; i < Math.min(startIdx + 24, times.length); i++) {
    hourly.push({
      time: times[i],
      tempC: data.hourly.temperature_2m?.[i],
      rainChance: data.hourly.precipitation_probability?.[i] ?? 0,
      weatherCode: data.hourly.weather_code?.[i] ?? cur.weather_code,
      isDay: data.hourly.is_day?.[i] ?? 1,
      uvIndex: data.hourly.uv_index?.[i] ?? 0,
    });
  }

  const dailyTimes = data.daily.time || [];
  const daily = dailyTimes.map((dateStr, i) => ({
    date: dateStr,
    weatherCode: data.daily.weather_code?.[i] ?? 0,
    tempMaxC: data.daily.temperature_2m_max?.[i],
    tempMinC: data.daily.temperature_2m_min?.[i],
    sunrise: data.daily.sunrise?.[i] || null,
    sunset: data.daily.sunset?.[i] || null,
    uvMax: data.daily.uv_index_max?.[i] ?? 0,
    rainChance: data.daily.precipitation_probability_max?.[i] ?? 0,
  }));

  const currentUv = Number.isFinite(Number(cur.uv_index))
    ? Number(cur.uv_index)
    : Number(hourly[0]?.uvIndex ?? 0);

  const currentRain = Number.isFinite(Number(cur.precipitation_probability))
    ? Number(cur.precipitation_probability)
    : Number(hourly[0]?.rainChance ?? 0);

  return {
    timezone,
    timezoneAbbreviation: data.timezone_abbreviation || "",
    utcOffsetSeconds: data.utc_offset_seconds ?? 0,
    current: {
      time: cur.time,
      tempC: cur.temperature_2m,
      feelsLikeC: cur.apparent_temperature,
      humidity: cur.relative_humidity_2m,
      windSpeedKmh: cur.wind_speed_10m,
      windDirDeg: cur.wind_direction_10m,
      cloudCover: cur.cloud_cover ?? 0,
      weatherCode: cur.weather_code,
      isDay: cur.is_day,
      uvIndex: currentUv,
      rainChance: currentRain,
    },
    hourly,
    daily,
    today: daily[0] || null,
    fetchedAt: Date.now(),
  };
}
