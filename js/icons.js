/**
 * Animated inline SVG weather icons (respecting data-anim and prefers-reduced-motion via CSS).
 */

const CLOUD_PATH = "M20 44h25a9 9 0 0 0 1.2-17.92A12.5 12.5 0 0 0 22.7 28.4 8 8 0 0 0 20 44Z";
const CLOUD_SMALL_PATH = "M14 44h20a6.5 6.5 0 0 0 .9-12.94A9 9 0 0 0 17.8 32.8 5.8 5.8 0 0 0 14 44Z";

let uid = 0;

export function renderWeatherIcon(iconKind, { label = "" } = {}) {
  const aria = label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`;

  switch (iconKind) {
    case "clear-day": {
      const gradId = `sunCore-${++uid}`;
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <defs>
          <radialGradient id="${gradId}" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#fff4b8"/>
            <stop offset="55%" stop-color="#fbbc04"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </radialGradient>
        </defs>
        <g class="sun-rays" stroke="#fcd34d" stroke-width="3.2" stroke-linecap="round">
          <line x1="32" y1="7" x2="32" y2="13"/>
          <line x1="32" y1="51" x2="32" y2="57"/>
          <line x1="7" y1="32" x2="13" y2="32"/>
          <line x1="51" y1="32" x2="57" y2="32"/>
          <line x1="14.3" y1="14.3" x2="18.6" y2="18.6"/>
          <line x1="45.4" y1="45.4" x2="49.7" y2="49.7"/>
          <line x1="49.7" y1="14.3" x2="45.4" y2="18.6"/>
          <line x1="18.6" y1="45.4" x2="14.3" y2="49.7"/>
        </g>
        <circle cx="32" cy="32" r="14" fill="url(#${gradId})"/>
      </svg>`;
    }

    case "clear-night":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <g class="moon-float">
          <path d="M40.5 39.5A15.5 15.5 0 0 1 24.5 17a1 1 0 0 0-1.15-1.35A17 17 0 1 0 47.8 39.8a1 1 0 0 0-1.35-1.15 15.4 15.4 0 0 1-5.95.85Z" fill="#fde68a"/>
        </g>
        <path class="star-twinkle" d="M46 15l1.1 2.9L50 19l-2.9 1.1L46 23l-1.1-2.9L42 19l2.9-1.1Z" fill="#fef3c7"/>
        <circle class="star-twinkle d2" cx="51" cy="29" r="1.8" fill="#fef3c7"/>
        <circle class="star-twinkle d3" cx="38" cy="12" r="1.4" fill="#fde68a"/>
      </svg>`;

    case "partly-day":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <g class="sun-rays-small" stroke="#fcd34d" stroke-width="2.6" stroke-linecap="round">
          <line x1="24" y1="7" x2="24" y2="11.5"/>
          <line x1="7" y1="24" x2="11.5" y2="24"/>
          <line x1="12" y1="12" x2="15.2" y2="15.2"/>
          <line x1="36" y1="12" x2="32.8" y2="15.2"/>
          <line x1="12" y1="36" x2="15.2" y2="32.8"/>
        </g>
        <circle cx="24" cy="24" r="9.5" fill="#fbbc04"/>
        <path class="cloud-drift" d="${CLOUD_PATH}" fill="#eef4ff"/>
        <path class="cloud-drift" d="${CLOUD_PATH}" fill="none" stroke="rgba(148,163,184,0.3)" stroke-width="1"/>
      </svg>`;

    case "partly-night":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <g class="moon-float">
          <path d="M29 29a10.5 10.5 0 0 1-10.5-15 .7.7 0 0 0-.8-.92A11.8 11.8 0 1 0 34 29.2a.7.7 0 0 0-.92-.8A10.6 10.6 0 0 1 29 29Z" fill="#fde68a"/>
        </g>
        <circle class="star-twinkle" cx="44" cy="14" r="1.6" fill="#fef3c7"/>
        <path class="cloud-drift" d="${CLOUD_PATH}" fill="#cbd5e1"/>
      </svg>`;

    case "cloudy":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift-slow" d="M26 33h21a7 7 0 0 0 .9-13.94 9.5 9.5 0 0 0-18.3 2.2A6 6 0 0 0 26 33Z" fill="#94a3b8" fill-opacity="0.72"/>
        <path class="cloud-drift" d="${CLOUD_PATH}" fill="#e2e8f0"/>
      </svg>`;

    case "fog":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift-slow" d="M18 33h28a7.2 7.2 0 0 0 .9-14.34 10 10 0 0 0-19.2 2.4A6.2 6.2 0 0 0 18 33Z" fill="#cbd5e1"/>
        <g stroke="#e2e8f0" stroke-width="3.6" stroke-linecap="round">
          <line class="fog-line" x1="12" y1="40" x2="48" y2="40"/>
          <line class="fog-line d2" x1="17" y1="47" x2="52" y2="47"/>
          <line class="fog-line" x1="14" y1="54" x2="44" y2="54"/>
        </g>
      </svg>`;

    case "drizzle":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift" d="M19 37h26a8.2 8.2 0 0 0 1-16.34 11.4 11.4 0 0 0-21.8 2.6A7 7 0 0 0 19 37Z" fill="#dbeafe"/>
        <g fill="#60a5fa">
          <circle class="rain-drop" cx="23" cy="44" r="2.2"/>
          <circle class="rain-drop d2" cx="32" cy="46" r="2.2"/>
          <circle class="rain-drop d3" cx="41" cy="44" r="2.2"/>
        </g>
      </svg>`;

    case "rain":
    case "heavy-rain":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift-slow" d="M27 29h20a6.5 6.5 0 0 0 .8-12.95 8.8 8.8 0 0 0-16.9 1.9A5.5 5.5 0 0 0 27 29Z" fill="#94a3b8" fill-opacity="0.72"/>
        <path class="cloud-drift" d="M18 39h28a8.4 8.4 0 0 0 1-16.74 11.5 11.5 0 0 0-22 2.4A7.3 7.3 0 0 0 18 39Z" fill="${iconKind === "heavy-rain" ? "#94a3b8" : "#cbd5e1"}"/>
        <g stroke="#60a5fa" stroke-width="3" stroke-linecap="round">
          <line class="rain-drop" x1="22" y1="43" x2="20" y2="50"/>
          <line class="rain-drop d2" x1="32" y1="43" x2="30" y2="50"/>
          <line class="rain-drop d3" x1="42" y1="43" x2="40" y2="50"/>
        </g>
      </svg>`;

    case "snow":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift" d="M18 38h28a8.4 8.4 0 0 0 1-16.74 11.5 11.5 0 0 0-22 2.4A7.3 7.3 0 0 0 18 38Z" fill="#e2e8f0"/>
        <g fill="#f8fafc">
          <circle class="snow-flake" cx="22" cy="44" r="2.8"/>
          <circle class="snow-flake d2" cx="32" cy="46" r="2.8"/>
          <circle class="snow-flake d3" cx="42" cy="44" r="2.8"/>
        </g>
      </svg>`;

    case "storm":
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift" d="M18 36h28a8.4 8.4 0 0 0 1-16.74 11.5 11.5 0 0 0-22 2.4A7.3 7.3 0 0 0 18 36Z" fill="#94a3b8"/>
        <polygon class="bolt-flash" points="34,35 25,49 32,49 29,60 41,44 34,44" fill="#facc15"/>
        <g stroke="#60a5fa" stroke-width="2.6" stroke-linecap="round">
          <line class="rain-drop" x1="20" y1="42" x2="18" y2="48"/>
          <line class="rain-drop d2" x1="45" y1="42" x2="43" y2="48"/>
        </g>
      </svg>`;

    default:
      return `<svg class="wx-icon" viewBox="0 0 64 64" ${aria}>
        <path class="cloud-drift" d="${CLOUD_SMALL_PATH}" fill="#e2e8f0"/>
      </svg>`;
  }
}
