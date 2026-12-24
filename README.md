# SkyClock

A polished, animated **Date, Time & Weather** web app styled with Google Material Design 3 aesthetics — built with plain HTML, CSS, and JavaScript (ES modules). No build step, no backend, and no API keys required.

> **Live Demo:** https://piyushingle007.github.io/sky-clock/

*SkyClock is an independent web app and is not affiliated with or endorsed by Google.*

## Features

- **Rolling-digit live clock**: Smooth vertical rolling digit transitions, toggleable seconds, 12/24-hour format, full date, and time-of-day greeting synced to the selected city's timezone.
- **Smart location detection**: Requests browser geolocation and resolves the city name via BigDataCloud reverse geocoding. If permission is denied or unavailable, it opens the city search panel defaulting to **Pune, India**.
- **Comprehensive weather dashboard**:
  - Current temperature, feels-like, condition, animated weather icon, daily high/low, humidity, wind speed & compass direction, UV index with severity badge, rain chance, sunrise, and sunset.
  - **Next 24 hours** horizontal scrollable strip with snap scrolling and rain chance indicators.
  - **Sunrise-to-sunset arc** showing the sun's live position across today's daylight trajectory and daylight duration remaining.
  - **7-day forecast** with min–max range bars scaled across the entire week.
- **Auto-refresh**: Automatically updates weather every 10 minutes with a relative "last updated" label and manual refresh control.
- **Reactive atmospheric sky**: Full-screen 60fps Canvas backdrop reacting to both time of day and weather conditions (sun glow, moon halo, twinkling stars, drifting clouds, rain, snow, and lightning). Pauses automatically when the tab is hidden and respects `prefers-reduced-motion`.
- **Deep customization** (saved to `localStorage`):
  - Light, Dark, or Auto theme (follows system preference)
  - 4-colour accent palette (Blue, Red, Yellow, Green) with Material You tonal surfaces
  - 12/24-hour clock format & °C/°F units (with km/h ↔ mph)
  - Show/hide seconds
  - Animation intensity (`Off`, `Low`, `Full`)
  - Show/hide and reorder dashboard cards via drag-and-drop or keyboard Up/Down controls
  - One-click reset to defaults
- **Resilient & accessible**: Mobile-first responsive grid, keyboard navigation, ARIA live regions, WCAG-readable contrast over every sky backdrop, skeleton loaders, Material ink ripples, and friendly error/offline/denied-location states with retry actions.

## Tech Stack

- Plain **HTML5**, **CSS3**, and **JavaScript ES Modules**
- **Weather & Forecast:** [Open-Meteo Weather API](https://open-meteo.com/)
- **City Search:** [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api)
- **Reverse Geocoding:** [BigDataCloud Client-Side API](https://www.bigdatacloud.com/)
- **Typography & Icons:** Google Sans Flex (fallback Roboto) and Material Symbols Rounded

## Project Structure

```text
sky-clock/
├── .github/workflows/pages.yml   # GitHub Pages deployment workflow
├── assets/favicon.svg            # App icon
├── css/
│   ├── styles.css                # M3 tokens, tonal palettes, responsive layout
│   └── animations.css            # Rolling clock, ripples, weather icons, skeletons
├── js/
│   ├── app.js                    # State orchestration & lifecycle
│   ├── clock.js                  # Rolling-digit clock engine
│   ├── config.js                 # Defaults, WMO code map, format helpers
│   ├── icons.js                  # Animated SVG weather icons
│   ├── settings.js               # Settings drawer & card reordering
│   ├── sky-canvas.js             # 60fps atmospheric canvas engine
│   ├── storage.js                # localStorage persistence
│   ├── ui.js                     # Dashboard cards, sun arc, skeletons, ripples
│   └── weather-api.js            # Open-Meteo & BigDataCloud API client
├── index.html
└── README.md
```

## Run Locally

Because the app uses ES modules and relative paths (`./`), serve it over HTTP rather than opening `index.html` directly via `file://`:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Deployment

This repository deploys automatically to GitHub Pages via `.github/workflows/pages.yml` on every push to `main`. All asset paths are relative so it works cleanly under `/<repo-name>/`.
