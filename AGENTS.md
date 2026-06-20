# AGENTS.md

Welcome, AI Coding Agent! This file contains the foundational rules, conventions, and guidelines. Please read and internalize these instructions before making any modifications.

## Repository Overview

`MetJourVille` is a lightweight, frontend-only application designed to generate multi-city, multi-day weather itineraries based on a user's travel stages.
- **Tech Stack**: Pure Vanilla HTML, CSS, and JavaScript.
- **Weather API**: Open-Meteo forecast + Open-Meteo Geocoding. **No API key required.** Weather icons are served from the OpenWeatherMap CDN (also key-free), mapped from WMO codes via `WMO_MAP`.
- **Map**: MapLibre GL JS with OpenFreeMap tiles (no key) to plot the itinerary.
- **Dependencies**: No NPM dependencies, no build steps, no frameworks (React, Vue, etc.). External libs (Pico CSS, MapLibre GL) are loaded from CDN.
- **Styling**: Relies on Pico CSS, with custom overrides in `style.css`.

## Build, Lint, and Test Commands


### 2. Linting
There is no configured linter (e.g., ESLint). When modifying `app.js` or `config.example.js`, you must verify that you haven't introduced syntax errors.
```bash
# Verify JS syntax (Run this after every edit to app.js)
node -c app.js
```
*Note: Always preserve the existing indentation (2 spaces) and formatting.*

### 3. Testing
There is **no automated testing framework** (Jest, Mocha, etc.) installed in this repository.
- **Manual Verification**: Since you cannot run unit tests, you must carefully analyze the logic using internal reasoning.
- **Edge Cases**: Validate configuration edge cases by inspecting how `deriveJourneys()` and `normalizeWeatherData()` react to different inputs.
- **Testing Logic in Isolation**: If you need to test a pure function (e.g., date formatting, data derivation), you can write a temporary Node.js script, import the function, and execute it, then delete the script.

## Code Style & Architecture Guidelines

### Core Principles
1. **Vanilla JS Only**: Do not introduce any frontend frameworks, virtual DOMs, or NPM packages. Stick to standard Browser APIs (`fetch`, `localStorage`, `document.getElementById`).
2. **Single Source of Truth**: The core logic lives entirely in `app.js`. Maintain its organization by keeping sections clearly separated by header comments (`// ---- Section X ----`).
3. **Configuration**: The app reads a `TRIP` object. It can come from the URL (`index.html#trip=<base64url(JSON)>`, decoded by `config-url.js`) or, as a fallback, from a gitignored `config.js`. The URL config wins. `builder.html` + `builder.js` provide a form to generate shareable trip links. Use `config.example.js` as the reference for the `TRIP` data structure.
4. **KISS & Optimal Code**: Always write code that is optimal, simple, and straightforward (Keep It Simple, Stupid). Avoid over-engineering at all costs.

### Variables and Naming Conventions
- **Module Globals**: Any variable intended to act as state across the entire `app.js` module must be prefixed with an underscore (e.g., `let _currentJourneys = [];`, `const _pendingFetches = new Map();`).
- **Functions & Locals**: Use strict `camelCase`.
- **Constants**: Use `UPPER_SNAKE_CASE` for magic numbers and configuration constants (e.g., `WEATHER_TTL`, `WMO_MAP`).

### Types and Documentation
- Since there is no TypeScript, **JSDoc comments are mandatory** for all functions. They are the primary source of truth for parameter and return types.
- Ensure that custom object structures (like `Journey` and `NormalizedWeather`) are clearly documented in the JSDoc comments above the functions that create or manipulate them.
```javascript
/**
 * Dérive le tableau de journées depuis les étapes du voyage.
 * @param {Array} stages - liste ordonnée d'étapes {date, city, departureTime?}
 * @returns {Array<Journey>}
 */
```

### Security & DOM Manipulation
- The app builds the UI by concatenating strings into `innerHTML`.
- **CRITICAL**: You must always wrap dynamic user data and API data with the `escHtml()` utility function before injecting it into HTML strings to prevent XSS vulnerabilities.
- Avoid using `document.write()`. Stick to templating via template literals (` `) and assigning to `innerHTML`.

### Data Fetching and State
- **Caching**: Open-Meteo responses are cached in `localStorage` (`WEATHER_TTL` = 1h). A single forecast call covers up to 16 days per city, keyed by rounded `lat/lon` (`forecastCacheKey()`). Geocoding results are cached under `geocode_*` keys.
  - Never bypass the cache unless explicitly implementing a "force refresh" feature.
  - Handle `localStorage` quota limits defensively: always go through the `cacheGet()` / `cacheSet()` helpers, which already wrap access in `try/catch`.
- **Deduplication**: Simultaneous API calls to the same city/date are deduplicated using the `_pendingFetches` map. Maintain this pattern when adding new API calls.

### CSS and Styling
- The UI leverages **Pico CSS** for baseline styling.
- Utilize Pico's semantic HTML elements (e.g., `<article>`, `<figure>`, `<table>`).
- Custom styles in `style.css` override Pico's default CSS variables (`--pico-*`). Stick to modifying or extending these variables rather than hardcoding colors or fonts, to ensure light/dark mode compatibility.

### Git & Commits
- **NEVER CREATE COMMITS**: Do not create git commits on behalf of the user. Always leave the changes unstaged or staged so the user can commit them manually.
- If asked to draft a commit message, follow a clear, descriptive format.
- Write commits in English, but note that the application interface and documentation are in **French**. All user-facing strings must be in French.