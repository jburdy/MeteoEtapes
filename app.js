/* global TRIP */
'use strict';

// ================================================================
// app.js — MetJourVille
// Logique principale (dérivation, fetch, render, orchestration)
// Vanilla JS uniquement — aucun framework
// ================================================================

// ----------------------------------------------------------------
// Section 3 — Configuration et dérivation des journées
// ----------------------------------------------------------------

/**
 * 3.1 Valide la configuration du voyage.
 * Affiche un message d'erreur dans #app si invalide.
 * @param {object} trip
 * @returns {boolean}
 */
function validateConfig(trip) {
  const app = document.getElementById('app');

  if (window.__CONFIG_MISSING || typeof trip === 'undefined' || trip === null) {
    app.innerHTML = `
      <div class="config-error">
        <h2>Configuration manquante</h2>
        <p>Le fichier <code>config.js</code> est introuvable ou mal formé.</p>
        <p>Copiez <code>config.example.js</code> en <code>config.js</code>,
           renseignez votre clé API OWM et définissez vos étapes de voyage.</p>
      </div>`;
    return false;
  }

  if (!trip.apiKey || typeof trip.apiKey !== 'string' || trip.apiKey.trim() === '') {
    app.innerHTML = `
      <div class="config-error">
        <h2>Clé API manquante</h2>
        <p>Ajoutez votre clé OpenWeatherMap dans <code>config.js</code> :</p>
        <p><code>apiKey: "votre_clé_ici"</code></p>
      </div>`;
    return false;
  }

  if (!Array.isArray(trip.stages) || trip.stages.length === 0) {
    app.innerHTML = `
      <div class="config-error">
        <h2>Étapes manquantes</h2>
        <p>Ajoutez au moins une étape dans <code>TRIP.stages</code>.</p>
      </div>`;
    return false;
  }

  return true;
}

/**
 * 3.2 Dérive le tableau de journées depuis les étapes du voyage.
 * @param {Array} stages  — liste ordonnée d'étapes {date, city, departureTime?}
 * @param {string} defaultDepartureTime  — ex : "09:00"
 * @returns {Array<Journey>}
 *
 * Journey = {
 *   type: 'depart' | 'sur-place' | 'transit',
 *   date: 'YYYY-MM-DD',
 *   city?: string,        // pour depart et sur-place
 *   from?: string,        // pour transit
 *   to?: string,          // pour transit
 *   departureTime?: string
 * }
 */
function deriveJourneys(stages, defaultDepartureTime) {
  const depTime = defaultDepartureTime || '09:00';
  const journeys = [];

  stages.forEach((stage, i) => {
    if (i === 0) {
      // Première étape → Journée Départ (assimilée à sur-place)
      journeys.push({
        type: 'depart',
        date: stage.date,
        city: stage.city,
        departureTime: stage.departureTime || depTime
      });
    } else if (stage.city === stages[i - 1].city) {
      // Même ville que la veille → Sur place
      journeys.push({
        type: 'sur-place',
        date: stage.date,
        city: stage.city,
        departureTime: stage.departureTime || depTime
      });
    } else {
      // Ville différente → Transit
      journeys.push({
        type: 'transit',
        date: stage.date,
        from: stages[i - 1].city,
        to: stage.city,
        departureTime: stage.departureTime || depTime
      });
    }
  });

  // 3.3 (vérification console — toujours actif en mode dev)
  // console.table(journeys);

  return journeys;
}

// ----------------------------------------------------------------
// Section 4 — Géocodage et cache localStorage
// ----------------------------------------------------------------

const GEOCODE_TTL = null;   // illimité
const WEATHER_TTL = 3600000; // 1 heure en ms

/**
 * 4.2 Récupère les coordonnées d'une ville depuis le cache localStorage.
 * @param {string} cityName
 * @returns {{ lat: number, lon: number } | null}
 */
function getCachedGeocode(cityName) {
  try {
    const key = 'geocode_' + normalizeCityKey(cityName);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * 4.2 Stocke les coordonnées d'une ville dans le cache localStorage (durée illimitée).
 * @param {string} cityName
 * @param {{ lat: number, lon: number }} coords
 */
function setCachedGeocode(cityName, coords) {
  try {
    const key = 'geocode_' + normalizeCityKey(cityName);
    localStorage.setItem(key, JSON.stringify(coords));
  } catch (e) {
    // localStorage plein ou indisponible — on ignore
  }
}

/**
 * 4.3 Récupère les données météo depuis le cache localStorage.
 * Clé : weather_{lat}_{lon}_{YYYY-MM-DD}
 * @param {number} lat
 * @param {number} lon
 * @param {string} date  — 'YYYY-MM-DD'
 * @returns {{ data: object, fetchedAt: number } | null}
 */
function getWeatherCache(lat, lon, date) {
  try {
    const key = weatherCacheKey(lat, lon, date);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * 4.3 Stocke les données météo dans le cache localStorage avec timestamp.
 * @param {number} lat
 * @param {number} lon
 * @param {string} date  — 'YYYY-MM-DD'
 * @param {object} data  — données normalisées
 */
function setWeatherCache(lat, lon, date, data) {
  try {
    const key = weatherCacheKey(lat, lon, date);
    const entry = { data, fetchedAt: Date.now() };
    localStorage.setItem(key, JSON.stringify(entry));
  } catch (e) {
    // localStorage plein — on ignore
  }
}

/**
 * 4.4 Retourne true si l'entrée de cache est encore valide (< 1h).
 * @param {{ fetchedAt: number }} entry
 * @returns {boolean}
 */
function isCacheValid(entry) {
  if (!entry || !entry.fetchedAt) return false;
  return (entry.fetchedAt + WEATHER_TTL) > Date.now();
}

// ---- Helpers clés de cache ----

function normalizeCityKey(cityName) {
  return cityName.toLowerCase().replace(/[^a-z0-9,]/g, '_');
}

function weatherCacheKey(lat, lon, date) {
  const latR = Math.round(lat * 1000) / 1000;
  const lonR = Math.round(lon * 1000) / 1000;
  return `weather_${latR}_${lonR}_${date}`;
}

// Clé du cache pour les données onecall (couvre 8 jours, stocké par lat/lon)
function onecallCacheKey(lat, lon) {
  const latR = Math.round(lat * 1000) / 1000;
  const lonR = Math.round(lon * 1000) / 1000;
  return `weather_onecall_${latR}_${lonR}`;
}

function getOnecallCache(lat, lon) {
  try {
    const key = onecallCacheKey(lat, lon);
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function setOnecallCache(lat, lon, daily) {
  try {
    const key = onecallCacheKey(lat, lon);
    localStorage.setItem(key, JSON.stringify({ daily, fetchedAt: Date.now() }));
  } catch (e) {}
}

// ----------------------------------------------------------------
// Section 5 — Récupération des données météo
// ----------------------------------------------------------------

// Cache en mémoire pour éviter les fetches concurrents (même ville)
// Clé : cityName+date → Promise<normalizedData>
const _pendingFetches = new Map();

/**
 * 5.1 Appelle /data/3.0/onecall et retourne le tableau daily[].
 * @param {number} lat
 * @param {number} lon
 * @param {string} apiKey
 * @returns {Promise<Array>}
 */
async function fetchOnecall(lat, lon, apiKey) {
  const url = `https://api.openweathermap.org/data/3.0/onecall` +
    `?lat=${lat}&lon=${lon}` +
    `&exclude=current,minutely,hourly,alerts` +
    `&units=metric&lang=fr&appid=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`OWM onecall HTTP ${resp.status}: ${body}`);
  }
  const json = await resp.json();
  return json.daily || [];
}

/**
 * 5.2 Appelle /data/3.0/onecall/day_summary et retourne les données normalisées.
 * Utilisé pour les horizons > 8 jours.
 * @param {number} lat
 * @param {number} lon
 * @param {string} date  — 'YYYY-MM-DD'
 * @param {string} apiKey
 * @returns {Promise<object>} données brutes day_summary
 */
async function fetchDaySummary(lat, lon, date, apiKey) {
  const url = `https://api.openweathermap.org/data/3.0/onecall/day_summary` +
    `?lat=${lat}&lon=${lon}&date=${date}` +
    `&units=metric&lang=fr&appid=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`OWM day_summary HTTP ${resp.status}: ${body}`);
  }
  return resp.json();
}

/**
 * 5.4 Normalise les données brutes en objet uniforme.
 * @param {object} raw
 * @param {'onecall' | 'day_summary'} source
 * @returns {NormalizedWeather}
 *
 * NormalizedWeather = {
 *   tempMorn, tempDay, tempMin, tempMax,
 *   rain, rainPop, windSpeed, windDeg,
 *   uvi, icon, description, fetchedAt
 * }
 */
function normalizeWeatherData(raw, source) {
  if (source === 'onecall') {
    return {
      tempMorn:    Math.round(raw.temp.morn),
      tempDay:     Math.round(raw.temp.day),
      tempMin:     Math.round(raw.temp.min),
      tempMax:     Math.round(raw.temp.max),
      rain:        raw.rain != null ? Math.round(raw.rain * 10) / 10 : 0,
      rainPop:     raw.pop != null ? raw.pop : 0,
      windSpeed:   Math.round((raw.wind_speed || 0) * 3.6), // m/s → km/h
      windDeg:     raw.wind_deg || 0,
      uvi:         raw.uvi != null ? Math.round(raw.uvi) : null,
      icon:        raw.weather && raw.weather[0] ? raw.weather[0].icon : '01d',
      description: raw.weather && raw.weather[0] ? raw.weather[0].description : '',
      fetchedAt:   null  // sera défini par le cache
    };
  } else {
    // source === 'day_summary'
    const temp = raw.temperature || {};
    const wind = (raw.wind && raw.wind.max) || {};
    const precip = raw.precipitation || {};
    return {
      tempMorn:    temp.morning != null ? Math.round(temp.morning) : null,
      tempDay:     temp.afternoon != null ? Math.round(temp.afternoon) : null,
      tempMin:     temp.min != null ? Math.round(temp.min) : null,
      tempMax:     temp.max != null ? Math.round(temp.max) : null,
      rain:        precip.total != null ? Math.round(precip.total * 10) / 10 : 0,
      rainPop:     null,  // non disponible dans day_summary
      windSpeed:   wind.speed != null ? Math.round(wind.speed * 3.6) : 0,
      windDeg:     wind.direction != null ? wind.direction : 0,
      uvi:         null,  // 6.8 : non disponible dans day_summary
      icon:        null,
      description: '',
      fetchedAt:   null
    };
  }
}

/**
 * 4.1 Géocode une ville via l'API OWM Geocoding.
 * @param {string} cityName
 * @param {string} apiKey
 * @returns {Promise<{ lat: number, lon: number }>}
 */
async function geocodeCity(cityName, apiKey) {
  const url = `https://api.openweathermap.org/geo/1.0/direct` +
    `?q=${encodeURIComponent(cityName)}&limit=1&appid=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Geocoding HTTP ${resp.status}`);
  }
  const json = await resp.json();
  if (!json || json.length === 0) {
    throw new Error(`Ville introuvable : ${cityName}`);
  }
  return { lat: json[0].lat, lon: json[0].lon };
}

/**
 * 5.3 Orchestre géocodage + cache + fetch pour obtenir la météo d'une ville
 * à une date donnée. Sélectionne onecall (≤8j) ou day_summary (>8j).
 * 5.5 La déduplication est assurée par le cache + pendingFetches.
 *
 * @param {string} cityName
 * @param {string} date      — 'YYYY-MM-DD'
 * @param {string} apiKey
 * @returns {Promise<NormalizedWeather>}
 */
async function getWeatherForCity(cityName, date, apiKey) {
  // Clé pour le cache de fetches en cours (dédup concurrent)
  const pendingKey = `${cityName}||${date}`;
  if (_pendingFetches.has(pendingKey)) {
    return _pendingFetches.get(pendingKey);
  }

  const promise = _doGetWeatherForCity(cityName, date, apiKey);
  _pendingFetches.set(pendingKey, promise);
  try {
    const result = await promise;
    return result;
  } finally {
    _pendingFetches.delete(pendingKey);
  }
}

async function _doGetWeatherForCity(cityName, date, apiKey) {
  // 1. Géocodage (avec cache)
  let coords = getCachedGeocode(cityName);
  if (!coords) {
    coords = await geocodeCity(cityName, apiKey);
    setCachedGeocode(cityName, coords);
  }
  const { lat, lon } = coords;

  // 2. Calculer l'horizon en jours
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDate = new Date(date + 'T00:00:00');
  const daysAhead = Math.round((targetDate - today) / 86400000);

  // 3. Vérifier le cache météo par date
  const cached = getWeatherCache(lat, lon, date);
  if (cached && isCacheValid(cached)) {
    // Données fraîches en cache
    const normalized = cached.data;
    normalized.fetchedAt = cached.fetchedAt;
    return normalized;
  }

  let normalized;

  if (daysAhead <= 8) {
    // === Endpoint onecall (≤8j) ===
    // Le cache onecall couvre toute la fenêtre de 8j pour cette ville
    let onecallEntry = getOnecallCache(lat, lon);
    let daily;
    if (onecallEntry && isCacheValid(onecallEntry)) {
      daily = onecallEntry.daily;
    } else {
      daily = await fetchOnecall(lat, lon, apiKey);
      setOnecallCache(lat, lon, daily);
    }
    // Trouver l'entrée daily correspondant à la date cible
    const targetTs = targetDate.getTime() / 1000; // Unix timestamp (UTC midnight)
    let dayEntry = daily.find(d => {
      const entryDate = new Date(d.dt * 1000);
      return entryDate.toISOString().slice(0, 10) === date;
    });
    if (!dayEntry && daily.length > 0) {
      // Fallback : prendre l'entrée la plus proche
      dayEntry = daily.reduce((closest, d) =>
        Math.abs(d.dt - targetTs) < Math.abs(closest.dt - targetTs) ? d : closest
      );
    }
    if (!dayEntry) {
      throw new Error(`Pas de données onecall pour le ${date} à ${cityName}`);
    }
    normalized = normalizeWeatherData(dayEntry, 'onecall');

  } else {
    // === Endpoint day_summary (>8j) ===
    const rawDaySummary = await fetchDaySummary(lat, lon, date, apiKey);
    normalized = normalizeWeatherData(rawDaySummary, 'day_summary');
  }

  // 4. Mettre en cache et stocker fetchedAt
  const fetchedAt = Date.now();
  normalized.fetchedAt = fetchedAt;
  setWeatherCache(lat, lon, date, normalized);

  return normalized;
}

// ----------------------------------------------------------------
// Section 6 — Rendu des cartes
// ----------------------------------------------------------------

/**
 * 6.6 Retourne un SVG de flèche orientée selon wind_deg.
 * La flèche pointe dans la direction d'où vient le vent (vent du nord = flèche vers le bas).
 * @param {number} deg
 * @returns {string} HTML string
 */
function renderWindArrow(deg) {
  // deg = 0 → vent du Nord (flèche vers le bas) → rotation = 180°
  // deg = 90 → vent de l'Est (flèche vers la gauche) → rotation = 270°
  // rotate(deg + 180) pour pointer "depuis" la direction
  const rotation = (deg + 180) % 360;
  return `<span class="wind-arrow" title="Direction du vent : ${deg}°">
    <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
         style="transform: rotate(${rotation}deg); transition: transform 0.3s">
      <path d="M8 2L4 10h2.5v4h3V10H12L8 2z" fill="currentColor"/>
    </svg>
  </span>`;
}

/**
 * 6.7 Retourne un badge coloré selon l'échelle OMS pour l'UV.
 * 6.8 Retourne "UV N/A" si uvi est null.
 * @param {number|null} uvi
 * @returns {string} HTML string
 */
function renderUVBadge(uvi) {
  if (uvi === null || uvi === undefined) {
    return `<span class="uv-badge uv-badge--na">UV N/A</span>`;
  }
  let cls, label;
  if (uvi <= 2)       { cls = 'low';       label = 'Faible'; }
  else if (uvi <= 5)  { cls = 'moderate';  label = 'Modéré'; }
  else if (uvi <= 7)  { cls = 'high';      label = 'Élevé'; }
  else if (uvi <= 10) { cls = 'very-high'; label = 'Très élevé'; }
  else                { cls = 'extreme';   label = 'Extrême'; }

  return `<span class="uv-badge uv-badge--${cls}" title="UV Index : ${uvi}">
    UV ${uvi} · ${label}
  </span>`;
}

/**
 * 6.5 Retourne le HTML d'un bloc météo réutilisable.
 * @param {NormalizedWeather|null} data
 * @param {string} label     — ex : "Matin", "Après-midi"
 * @param {string} city
 * @param {boolean} showMinMax
 * @returns {string} HTML string
 */
function renderWeatherBlock(data, label, city, showMinMax) {
  if (!data) {
    return `<div class="weather-block">
      <div class="weather-block-label">${escHtml(label)} · ${escHtml(city)}</div>
      <div class="error-message">Données indisponibles</div>
    </div>`;
  }

  const iconHtml = data.icon
    ? `<img class="weather-icon"
         src="https://openweathermap.org/img/wn/${escHtml(data.icon)}@2x.png"
         alt="${escHtml(data.description)}"
         loading="lazy">`
    : `<div class="weather-icon" style="width:48px;height:48px;opacity:0.2;background:#ccc;border-radius:50%"></div>`;

  // Température principale
  const mainTemp = label.toLowerCase().startsWith('matin') || label === ''
    ? data.tempMorn
    : data.tempDay;
  const displayTemp = mainTemp != null ? mainTemp : data.tempDay;

  // Min/max
  const minMaxHtml = showMinMax && data.tempMin != null && data.tempMax != null
    ? `<div class="weather-temp-minmax">${data.tempMin}° / ${data.tempMax}°</div>`
    : '';

  // Pluie — 6.9
  let rainHtml;
  if (data.rain === 0 && (data.rainPop === null || data.rainPop < 0.05)) {
    rainHtml = `<span class="detail-value no-rain">Pas de pluie</span>`;
  } else {
    const popStr = data.rainPop != null ? ` · ${Math.round(data.rainPop * 100)}%` : '';
    rainHtml = `<span class="detail-value">${data.rain} mm${popStr}</span>`;
  }

  // Vent
  const windStr = `${data.windSpeed} km/h`;

  return `<div class="weather-block">
    <div class="weather-block-label">${escHtml(label)} · ${escHtml(city)}</div>
    <div class="weather-block-main">
      ${iconHtml}
      <div>
        <div class="weather-temp">${displayTemp != null ? displayTemp + '°' : '—'}</div>
        ${minMaxHtml}
      </div>
    </div>
    ${data.description ? `<div class="weather-description">${escHtml(capitalizeFirst(data.description))}</div>` : ''}
    <div class="weather-details">
      <div class="weather-detail-row">
        <span class="detail-label">Pluie</span>
        ${rainHtml}
      </div>
      <div class="weather-detail-row">
        <span class="detail-label">Vent</span>
        <span class="detail-value">${renderWindArrow(data.windDeg)} ${windStr}</span>
      </div>
      <div class="weather-detail-row">
        <span class="detail-label">UV</span>
        ${renderUVBadge(data.uvi)}
      </div>
    </div>
  </div>`;
}

/**
 * 6.1 Rend l'en-tête de page (nom du voyage, période, bouton Actualiser).
 * @param {object} trip
 */
function renderHeader(trip) {
  const header = document.getElementById('page-header');
  if (!header) return;

  // Calculer la période
  const stages = trip.stages;
  const firstDate = formatDateFr(stages[0].date, { dateStyle: 'long' });
  const lastDate = formatDateFr(stages[stages.length - 1].date, { dateStyle: 'long' });

  header.innerHTML = `
    <div class="header-inner">
      <div>
        <h1 class="header-title">${escHtml(trip.name || 'Journal de voyage')}</h1>
        <p class="header-period">${firstDate} – ${lastDate}</p>
      </div>
      <button class="btn-refresh" id="btn-refresh" type="button" title="Vider le cache météo et recharger">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M23 4v6h-6M1 20v-6h6"/>
          <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
        </svg>
        Actualiser
      </button>
    </div>`;

  // 7.3 Bouton Actualiser
  const btn = document.getElementById('btn-refresh');
  if (btn) {
    btn.addEventListener('click', () => {
      clearWeatherCache();
      init();
    });
  }
}

/**
 * 6.2 Insère une carte en état de chargement (squelette).
 * @param {Journey} journey
 * @param {number} index
 * @returns {string} HTML string
 */
function renderCardSkeleton(journey, index) {
  const typeLabel = journeyTypeLabel(journey.type);
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const locationStr = journey.type === 'transit'
    ? `${journey.from} → ${journey.to}`
    : journey.city;

  return `<article class="card card--${typeClass} card--skeleton" id="card-journey-${index}" data-index="${index}">
    <div class="card-header">
      <div class="skeleton-line skeleton-title"></div>
      <div class="skeleton-line skeleton-subtitle"></div>
      <div class="skeleton-line skeleton-badge"></div>
    </div>
    <div class="card-body">
      <div style="display:flex;align-items:center;gap:8px">
        <div class="skeleton-line skeleton-icon"></div>
        <div class="skeleton-line skeleton-temp"></div>
      </div>
      <div class="skeleton-line skeleton-detail skeleton-detail-medium"></div>
      <div class="skeleton-line skeleton-detail skeleton-detail-short"></div>
      <div class="skeleton-line skeleton-detail skeleton-detail-medium"></div>
    </div>
  </article>`;
}

/**
 * 6.3 Rend une carte sur-place ou départ (un seul bloc météo).
 * @param {Journey} journey
 * @param {NormalizedWeather} weatherData
 * @param {number} index
 * @returns {string} HTML string
 */
function renderCardOnPlace(journey, weatherData, index) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const typeLabel = journeyTypeLabel(journey.type);
  const dateStr = formatDateFr(journey.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const updatedStr = weatherData ? formatTime(weatherData.fetchedAt) : null;

  return `<article class="card card--${typeClass}" id="card-journey-${index}" data-index="${index}">
    <div class="card-header">
      <div class="card-date">${escHtml(capitalizeFirst(dateStr))}</div>
      <div class="card-location">${escHtml(journey.city)}</div>
      <span class="card-badge card-badge--${typeClass}">${typeLabel}</span>
    </div>
    <div class="card-body">
      ${renderWeatherBlock(weatherData, 'Journée', journey.city, true)}
    </div>
    ${updatedStr ? `<div class="card-footer">Mis à jour à ${updatedStr}</div>` : ''}
  </article>`;
}

/**
 * 6.4 Rend une carte transit (deux blocs météo).
 * @param {Journey} journey
 * @param {NormalizedWeather} morningData   — météo ville de départ
 * @param {NormalizedWeather} afternoonData — météo ville d'arrivée
 * @param {number} index
 * @returns {string} HTML string
 */
function renderCardTransit(journey, morningData, afternoonData, index) {
  const dateStr = formatDateFr(journey.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const updatedStr = morningData ? formatTime(morningData.fetchedAt) : null;

  // Min/max : on prend le min des min et le max des max (pour couvrir toute la journée)
  let minMax = '';
  if (morningData && afternoonData && morningData.tempMin != null && afternoonData.tempMax != null) {
    const globalMin = Math.min(morningData.tempMin, afternoonData.tempMin ?? morningData.tempMin);
    const globalMax = Math.max(morningData.tempMax ?? afternoonData.tempMax, afternoonData.tempMax);
    minMax = `<div style="text-align:center;font-size:0.8rem;color:#666;margin-top:4px">
      <span style="font-weight:500">${globalMin}° / ${globalMax}°</span> sur la journée
    </div>`;
  }

  return `<article class="card card--transit" id="card-journey-${index}" data-index="${index}">
    <div class="card-header">
      <div class="card-date">${escHtml(capitalizeFirst(dateStr))}</div>
      <div class="card-location">
        ${escHtml(journey.from)}
        <span class="card-location-arrow">→</span>
        ${escHtml(journey.to)}
      </div>
      <div style="display:flex;align-items:center;gap:6px;margin-top:4px">
        <span class="card-badge card-badge--transit">Transit</span>
        <span style="font-size:0.78rem;color:#888">Départ ${escHtml(journey.departureTime)}</span>
      </div>
    </div>
    <div class="card-body">
      <div class="card-split">
        ${renderWeatherBlock(morningData, 'Matin', journey.from, false)}
        <div class="card-split-separator">→</div>
        ${renderWeatherBlock(afternoonData, 'Après-midi', journey.to, false)}
      </div>
      ${minMax}
    </div>
    ${updatedStr ? `<div class="card-footer">Mis à jour à ${updatedStr}</div>` : ''}
  </article>`;
}

// ----------------------------------------------------------------
// Section 7 — Orchestration principale
// ----------------------------------------------------------------

/**
 * 7.5 Rend une carte en erreur avec bouton Réessayer.
 * @param {number} index
 * @param {Journey} journey
 * @param {Error} error
 * @returns {string} HTML string
 */
function renderCardError(index, journey, error) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const dateStr = formatDateFr(journey.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const location = journey.type === 'transit'
    ? `${journey.from} → ${journey.to}`
    : journey.city;

  return `<article class="card card--${typeClass} card--error" id="card-journey-${index}" data-index="${index}">
    <div class="card-header">
      <div class="card-date">${escHtml(capitalizeFirst(dateStr))}</div>
      <div class="card-location">${escHtml(location)}</div>
    </div>
    <div class="card-body">
      <div class="error-icon">⚠️</div>
      <div class="error-message">${escHtml(error.message || 'Erreur de chargement')}</div>
      <button class="btn-retry" data-index="${index}" type="button">Réessayer</button>
    </div>
  </article>`;
}

/**
 * Remplace l'élément DOM d'une carte.
 * @param {number} index
 * @param {string} html
 */
function replaceCardElement(index, html) {
  const existing = document.getElementById(`card-journey-${index}`);
  if (!existing) return;
  const temp = document.createElement('div');
  temp.innerHTML = html;
  const newCard = temp.firstElementChild;
  existing.replaceWith(newCard);

  // Brancher le bouton Réessayer si présent
  const retryBtn = newCard.querySelector('.btn-retry');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => retryJourney(parseInt(retryBtn.dataset.index, 10)));
  }
}

// Référence globale aux journées pour le retry
let _currentJourneys = [];
let _currentTrip = null;

/**
 * 7.5 Réessaye le chargement d'une carte en erreur.
 * @param {number} index
 */
async function retryJourney(index) {
  if (!_currentJourneys[index] || !_currentTrip) return;
  const journey = _currentJourneys[index];

  // Remettre en squelette
  replaceCardElement(index, renderCardSkeleton(journey, index));

  // Relancer le fetch
  try {
    const cardHtml = await fetchAndRenderJourney(journey, index, _currentTrip.apiKey);
    replaceCardElement(index, cardHtml);
  } catch (err) {
    replaceCardElement(index, renderCardError(index, journey, err));
  }
}

/**
 * Fetch + rendu pour une journée donnée.
 * @returns {Promise<string>} HTML de la carte rendue
 */
async function fetchAndRenderJourney(journey, index, apiKey) {
  if (journey.type === 'transit') {
    // Fetch en parallèle pour les deux villes
    const [morningData, afternoonData] = await Promise.all([
      getWeatherForCity(journey.from, journey.date, apiKey),
      getWeatherForCity(journey.to, journey.date, apiKey)
    ]);
    return renderCardTransit(journey, morningData, afternoonData, index);
  } else {
    const weatherData = await getWeatherForCity(journey.city, journey.date, apiKey);
    return renderCardOnPlace(journey, weatherData, index);
  }
}

/**
 * 7.1 Point d'entrée principal.
 * Valide config, dérive journées, rend squelettes, lance les fetches en parallèle.
 */
async function init() {
  // Vérification config
  const trip = typeof TRIP !== 'undefined' ? TRIP : undefined;
  if (!validateConfig(trip)) return;

  _currentTrip = trip;

  // Dériver les journées
  const journeys = deriveJourneys(trip.stages, trip.defaultDepartureTime);
  _currentJourneys = journeys;

  // 6.1 Rendre l'en-tête
  renderHeader(trip);

  // 6.2 Rendre les squelettes
  const container = document.getElementById('cards-container');
  container.innerHTML = journeys.map((j, i) => renderCardSkeleton(j, i)).join('');

  // 7.2 Lancer tous les fetches en parallèle, remplacer chaque squelette dès que les données arrivent
  const fetchPromises = journeys.map((journey, index) =>
    fetchAndRenderJourney(journey, index, trip.apiKey)
      .then(html => {
        replaceCardElement(index, html);
      })
      .catch(err => {
        console.error(`Erreur carte ${index} (${journey.type}):`, err);
        replaceCardElement(index, renderCardError(index, journey, err));
      })
  );

  // Attendre que tout soit chargé (optionnel, pour le logging)
  await Promise.allSettled(fetchPromises);
}

// ----------------------------------------------------------------
// Section 7.3 — Vider le cache météo (pas le geocache)
// ----------------------------------------------------------------

/**
 * Vide les entrées de cache météo (weather_*) sans toucher au geocode.
 */
function clearWeatherCache() {
  const toRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('weather_')) {
      toRemove.push(key);
    }
  }
  toRemove.forEach(k => localStorage.removeItem(k));
}

// ----------------------------------------------------------------
// Utilitaires
// ----------------------------------------------------------------

/** 8.2 Formate une date en français. */
function formatDateFr(dateStr, options) {
  const date = new Date(dateStr + 'T12:00:00'); // midi pour éviter les décalages TZ
  return date.toLocaleDateString('fr-FR', options);
}

/** 7.4 Formate un timestamp en HH:MM. */
function formatTime(timestamp) {
  if (!timestamp) return null;
  const d = new Date(timestamp);
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Retourne le label affiché pour un type de journée. */
function journeyTypeLabel(type) {
  switch (type) {
    case 'transit':   return 'Transit';
    case 'sur-place': return 'Étape';
    case 'depart':    return 'Départ';
    default:          return type;
  }
}

/** Échappe les caractères HTML spéciaux. */
function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Met en majuscule la première lettre. */
function capitalizeFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ----------------------------------------------------------------
// Démarrage
// ----------------------------------------------------------------
document.addEventListener('DOMContentLoaded', init);
