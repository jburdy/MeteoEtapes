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
function deriveJourneys(stages, defaultDepartureTime, defaultArrivalTime) {
  const depTime = defaultDepartureTime || '09:00';
  const arrTime = defaultArrivalTime || '18:00';
  const journeys = [];

  stages.forEach((stage, i) => {
    if (i === 0) {
      // Première étape → Journée Départ (assimilée à sur-place)
      journeys.push({
        type: 'depart',
        date: stage.date,
        city: stage.city,
        departureTime: stage.departureTime || depTime,
        arrivalTime: stage.arrivalTime || arrTime
      });
    } else if (stage.city === stages[i - 1].city) {
      // Même ville que la veille → Sur place
      journeys.push({
        type: 'sur-place',
        date: stage.date,
        city: stage.city,
        departureTime: stage.departureTime || depTime,
        arrivalTime: stage.arrivalTime || arrTime
      });
    } else {
      // Ville différente → Transit
      journeys.push({
        type: 'transit',
        date: stage.date,
        from: stages[i - 1].city,
        to: stage.city,
        departureTime: stage.departureTime || depTime,
        arrivalTime: stage.arrivalTime || arrTime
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
 * @param {{ lat: number, lon: number, resolvedName?: string }} coords
 */
function setCachedGeocode(cityName, coords) {
  try {
    const key = 'geocode_' + normalizeCityKey(cityName);
    // Stocker lat, lon ET resolvedName pour le réutiliser sans refetch
    localStorage.setItem(key, JSON.stringify({
      lat: coords.lat,
      lon: coords.lon,
      resolvedName: coords.resolvedName || null
    }));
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

function setOnecallCache(lat, lon, data) {
  try {
    const key = onecallCacheKey(lat, lon);
    localStorage.setItem(key, JSON.stringify({ data, fetchedAt: Date.now() }));
  } catch (e) {}
}

// ----------------------------------------------------------------
// Section 5 — Récupération des données météo
// ----------------------------------------------------------------

// Cache en mémoire pour éviter les fetches concurrents (même ville)
// Clé : cityName+date → Promise<normalizedData>
const _pendingFetches = new Map();

// Registre des villes résolues par OWM (nom config → { resolvedName, lat, lon })
// Utilisé pour la légende de géocodage en bas de page.
const _resolvedCities = new Map();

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
    `&exclude=current,minutely,alerts` +
    `&units=metric&lang=fr&appid=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`OWM onecall HTTP ${resp.status}: ${body}`);
  }
  const json = await resp.json();
  return { daily: json.daily || [], hourly: json.hourly || [] };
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
function normalizeWeatherData(raw, source, options = {}) {
  const { date, hourly = [], departureTime = '09:00', arrivalTime = '18:00' } = options;

  if (source === 'onecall') {
    // Par défaut on prend les valeurs de la journée entière
    let tempMin = Math.round(raw.temp.min);
    let tempMax = Math.round(raw.temp.max);
    let rain = raw.rain != null ? Math.round(raw.rain * 10) / 10 : 0;
    let rainPop = raw.pop != null ? raw.pop : 0;
    let windSpeed = Math.round((raw.wind_speed || 0) * 3.6);
    let windDeg = raw.wind_deg || 0;
    let uvi = raw.uvi != null ? Math.round(raw.uvi) : null;
    let description = raw.weather && raw.weather[0] ? raw.weather[0].description : '';
    let icon = raw.weather && raw.weather[0] ? raw.weather[0].icon : '01d';

    // Si on a des données horaires pour ce jour précis, on affine avec la fenêtre de déplacement
    if (hourly && hourly.length > 0 && date) {
      const depDate = new Date(`${date}T${departureTime}:00`);
      const arrDate = new Date(`${date}T${arrivalTime}:00`);
      const depTs = Math.floor(depDate.getTime() / 1000);
      const arrTs = Math.floor(arrDate.getTime() / 1000);

      // On filtre les heures qui sont dans ou autour de la fenêtre
      const windowHourly = hourly.filter(h => h.dt >= depTs && h.dt <= arrTs);
      
      if (windowHourly.length > 0) {
        // Rafraîchissement des valeurs max/min sur la fenêtre
        tempMin = Math.round(Math.min(...windowHourly.map(h => h.temp)));
        tempMax = Math.round(Math.max(...windowHourly.map(h => h.temp)));
        
        // Cumul de pluie sur la fenêtre
        rain = windowHourly.reduce((acc, h) => acc + (h.rain ? (h.rain['1h'] || 0) : 0), 0);
        rain = Math.round(rain * 10) / 10;
        
        // Vent maximum sur la fenêtre
        const maxWindHour = windowHourly.reduce((maxH, h) => (h.wind_speed > (maxH.wind_speed || 0)) ? h : maxH, windowHourly[0]);
        windSpeed = Math.round((maxWindHour.wind_speed || 0) * 3.6);
        windDeg = maxWindHour.wind_deg || 0;
        
        // UV maximum sur la fenêtre
        const maxUv = Math.max(...windowHourly.map(h => h.uvi || 0));
        uvi = maxUv != null ? Math.round(maxUv) : uvi;

        // La probabilité de pluie max sur la fenêtre
        const maxPop = Math.max(...windowHourly.map(h => h.pop || 0));
        rainPop = maxPop;

        // On peut même prendre l'icône/description du moment où il pleut/vent le plus, ou le midi
        const midH = windowHourly[Math.floor(windowHourly.length / 2)];
        if (midH && midH.weather && midH.weather[0]) {
          description = midH.weather[0].description;
          icon = midH.weather[0].icon;
        }
      }
    }

    return {
      tempMorn:    Math.round(raw.temp.morn),
      tempDay:     Math.round(raw.temp.day),
      tempMin,
      tempMax,
      rain,
      rainPop,
      windSpeed,
      windDeg,
      uvi,
      icon,
      description,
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
  const result = json[0];
  // Construire un nom affiché complet pour vérification : "Lyon, Auvergne-Rhône-Alpes, FR"
  const parts = [result.name];
  if (result.state) parts.push(result.state);
  if (result.country) parts.push(result.country);
  return {
    lat: result.lat,
    lon: result.lon,
    resolvedName: parts.join(', ')
  };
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
async function getWeatherForCity(cityName, date, apiKey, departureTime = '09:00', arrivalTime = '18:00') {
  // Clé pour le cache de fetches en cours (dédup concurrent)
  const pendingKey = `${cityName}||${date}||${departureTime}||${arrivalTime}`;
  if (_pendingFetches.has(pendingKey)) {
    return _pendingFetches.get(pendingKey);
  }

  const promise = _doGetWeatherForCity(cityName, date, apiKey, departureTime, arrivalTime);
  _pendingFetches.set(pendingKey, promise);
  try {
    const result = await promise;
    return result;
  } finally {
    _pendingFetches.delete(pendingKey);
  }
}

async function _doGetWeatherForCity(cityName, date, apiKey, departureTime, arrivalTime) {
  // 1. Géocodage (avec cache)
  let coords = getCachedGeocode(cityName);
  if (!coords) {
    coords = await geocodeCity(cityName, apiKey);
    setCachedGeocode(cityName, coords);
  }
  const { lat, lon, resolvedName } = coords;

  // Enregistrer pour la légende de géocodage
  _resolvedCities.set(cityName, { resolvedName: resolvedName || cityName, lat, lon });

  // 2. Calculer l'horizon en jours
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDate = new Date(date + 'T00:00:00');
  const daysAhead = Math.round((targetDate - today) / 86400000);

  // 3. Vérifier le cache météo par date
  const cacheDateStr = `${date}_${departureTime}_${arrivalTime}`;
  const cached = getWeatherCache(lat, lon, cacheDateStr);
  if (cached && isCacheValid(cached)) {
    // Données fraîches en cache
    const normalized = cached.data;
    normalized.fetchedAt = cached.fetchedAt;
    normalized.resolvedName = resolvedName || cityName;
    return normalized;
  }

  let normalized;
  let fetchedAt = Date.now(); // sera affiné selon la source réelle

  if (daysAhead <= 8) {
    // === Endpoint onecall (≤8j) ===
    // Le cache onecall couvre toute la fenêtre de 8j pour cette ville
    let onecallEntry = getOnecallCache(lat, lon);
    let daily;
    let hourly = [];
    if (onecallEntry && isCacheValid(onecallEntry)) {
      daily = (onecallEntry.data && onecallEntry.data.daily) || onecallEntry.daily || [];
      hourly = (onecallEntry.data && onecallEntry.data.hourly) || [];
      fetchedAt = onecallEntry.fetchedAt; // heure du vrai appel OWM
    } else {
      const onecallData = await fetchOnecall(lat, lon, apiKey);
      daily = onecallData.daily || [];
      hourly = onecallData.hourly || [];
      setOnecallCache(lat, lon, { daily, hourly });
      // fetchedAt = Date.now() (déjà initialisé)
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
    normalized = normalizeWeatherData(dayEntry, 'onecall', {
      date, hourly, departureTime, arrivalTime
    });

  } else {
    // === Endpoint day_summary (>8j) ===
    const rawDaySummary = await fetchDaySummary(lat, lon, date, apiKey);
    normalized = normalizeWeatherData(rawDaySummary, 'day_summary', { date, departureTime, arrivalTime });
    // fetchedAt = Date.now() (déjà initialisé)
  }
  normalized.fetchedAt = fetchedAt;
  normalized.resolvedName = resolvedName || cityName;
  
  // Inclure les heures de départ et arrivée dans la clé de cache
  setWeatherCache(lat, lon, cacheDateStr, normalized);

  return normalized;
}

// ----------------------------------------------------------------
// Section 6 — Rendu du tableau
// ----------------------------------------------------------------

/**
 * 6.6 SVG de flèche orientée selon wind_deg.
 * Pointe dans la direction d'où vient le vent (vent du nord → flèche vers le bas).
 */
function renderWindArrow(deg) {
  const rotation = (deg + 180) % 360;
  return `<span class="wind-arrow" title="${deg}°">
    <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
         style="transform:rotate(${rotation}deg)">
      <path d="M8 2L4 10h2.5v4h3V10H12L8 2z" fill="currentColor"/>
    </svg>
  </span>`;
}

/**
 * 6.7 / 6.8 Badge UV coloré selon l'échelle OMS. "UV N/A" si uvi null.
 * Seuils : ≤2 vert, 3-5 jaune, 6 orange, 7-10 rouge, 11+ violet.
 */
function renderUVBadge(uvi) {
  if (uvi === null || uvi === undefined) {
    return `<span class="uv-badge uv-badge--na">UV N/A</span>`;
  }
  let cls, label;
  if (uvi <= 2)       { cls = 'low';       label = 'Faible'; }
  else if (uvi <= 5)  { cls = 'moderate';  label = 'Modéré'; }
  else if (uvi <= 6)  { cls = 'high';      label = 'Élevé'; }
  else if (uvi <= 10) { cls = 'very-high'; label = 'Très élevé'; }
  else                { cls = 'extreme';   label = 'Extrême'; }
  return `<span class="uv-badge uv-badge--${cls}" title="UV ${uvi} — ${label}">UV ${uvi}</span>`;
}

/**
 * Retourne le HTML d'une cellule météo (icône + température + ville optionnelle).
 * @param {NormalizedWeather|null} data
 * @param {'morn'|'day'} slot   — quelle température afficher
 * @param {string|null} cityLabel — affiché en sous-titre pour les jours transit
 * @param {string} [tdClass]  — classe CSS supplémentaire sur le <td>
 */
function renderWeatherCell(data, slot, cityLabel, tdClass) {
  const cls = tdClass ? ` class="${tdClass}"` : '';
  if (!data) {
    return `<td${cls}><span style="color:#ccc">—</span></td>`;
  }
  const temp = slot === 'morn' ? data.tempMorn : data.tempDay;
  const iconHtml = data.icon
    ? `<img class="cell-weather-icon"
         src="https://openweathermap.org/img/wn/${escHtml(data.icon)}@2x.png"
         alt="${escHtml(data.description)}" loading="lazy">`
    : `<div class="cell-weather-icon-placeholder"></div>`;
  return `<td${cls}>
    <div class="cell-weather">
      ${iconHtml}
      <div class="cell-weather-info">
        ${cityLabel ? `<div class="cell-weather-city">${escHtml(cityLabel)}</div>` : ''}
        <div class="cell-weather-temp">${temp != null ? temp + '°' : '—'}</div>
        ${data.description ? `<div class="cell-weather-desc">${escHtml(capitalizeFirst(data.description))}</div>` : ''}
      </div>
    </div>
  </td>`;
}

/**
 * 6.1 Rend l'en-tête de page.
 * Inclut #header-updated pour afficher l'heure de mise à jour globale.
 */
function renderHeader(trip) {
  const header = document.getElementById('page-header');
  if (!header) return;
  const stages = trip.stages;
  const firstDate = formatDateFr(stages[0].date, { dateStyle: 'long' });
  const lastDate  = formatDateFr(stages[stages.length - 1].date, { dateStyle: 'long' });
  header.innerHTML = `
    <div class="header-inner">
      <div class="header-left">
        <h1>${escHtml(trip.name || 'Journal de voyage')}</h1>
        <p class="header-period">${firstDate} – ${lastDate}</p>
      </div>
      <div class="header-right">
        <span id="header-updated"></span>
      </div>
    </div>
    <div id="countdown" class="countdown">
      <span class="countdown-label">Départ dans</span>
      <span class="countdown-value"></span>
    </div>`;
}

/**
 * 6.2 Compte à rebours jusqu'au moment de quitter la maison le jour du départ.
 * @param {string} firstDateStr  — 'YYYY-MM-DD'
 * @param {string} [leaveHouseTime]  — 'HH:MM', ex: "04:00" (défaut : "00:00")
 * Se cache dès que ce moment est atteint.
 */
function startCountdown(firstDateStr, leaveHouseTime) {
  const el = document.getElementById('countdown');
  if (!el) return;

  const time = leaveHouseTime && /^\d{2}:\d{2}$/.test(leaveHouseTime) ? leaveHouseTime : '00:00';
  const tripStart = new Date(firstDateStr + 'T' + time + ':00');

  // Personnalise le label si une heure de départ de la maison est précisée
  const labelEl = el.querySelector('.countdown-label');
  if (labelEl && leaveHouseTime) {
    labelEl.textContent = `Départ de la maison dans`;
  }

  function update() {
    const diff = tripStart - Date.now();
    if (diff <= 0) {
      el.remove(); // Retire complètement l'élément du DOM (y compris ses marges)
      return;
    }
    const totalSec = Math.floor(diff / 1000);
    const s = totalSec % 60;
    const totalMin = Math.floor(totalSec / 60);
    const m = totalMin % 60;
    const totalHours = Math.floor(totalMin / 60);
    const h = totalHours % 24;
    const d = Math.floor(totalHours / 24);
    const pad = n => String(n).padStart(2, '0');
    el.querySelector('.countdown-value').textContent =
      `${d}j ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
    setTimeout(update, 1000);
  }

  update();
}

/**
 * En-tête du tableau (thead).
 */
function renderTableHeader() {
  return `<thead>
    <tr>
      <th>Date</th>
      <th>Étape</th>
      <th class="col-matin">Matin</th>
      <th class="col-apmidi">Après-midi</th>
      <th>Min / Max</th>
      <th>Pluie</th>
      <th>Vent</th>
      <th class="col-uv">UV</th>
    </tr>
  </thead>`;
}

/**
 * 6.2 Ligne squelette pendant le chargement.
 */
function renderRowSkeleton(journey, index) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const pastClass = isPastDay(journey.date) ? ' row--past' : '';
  const sk = (w, h) =>
    `<span class="skeleton-cell" style="width:${w};height:${h};border-radius:4px"></span>`;
  return `<tr class="row--${typeClass}${pastClass}" id="card-journey-${index}">
    <td>${sk('70px','12px')}</td>
    <td>${sk('100px','12px')}</td>
    <td class="col-matin"><div class="cell-weather"><div class="cell-weather-icon-placeholder" style="opacity:.3"></div>${sk('30px','18px')}</div></td>
    <td class="col-apmidi"><div class="cell-weather"><div class="cell-weather-icon-placeholder" style="opacity:.3"></div>${sk('30px','18px')}</div></td>
    <td>${sk('55px','12px')}</td>
    <td>${sk('70px','12px')}</td>
    <td>${sk('55px','12px')}</td>
    <td class="col-uv">${sk('40px','18px')}</td>
  </tr>`;
}

/**
 * 6.3 / 6.4 Ligne du tableau pour une journée (sur-place, départ ou transit).
 * @param {Journey} journey
 * @param {number} index
 * @param {NormalizedWeather} morningData   — données ville de départ (ou city pour sur-place)
 * @param {NormalizedWeather} afternoonData — données ville d'arrivée (ou city pour sur-place)
 */
function renderRow(journey, index, morningData, afternoonData) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const pastClass = isPastDay(journey.date) ? ' row--past' : '';
  const typeLabel = journeyTypeLabel(journey.type);

  // Date
  const dayStr  = formatDateFr(journey.date, { weekday: 'short' });
  const dateStr = formatDateFr(journey.date, { day: 'numeric', month: 'short' });

  // Étape
  const locationHtml = journey.type === 'transit'
    ? `${escHtml(journey.from)} <span class="cell-stage-arrow">→</span> ${escHtml(journey.to)}`
    : escHtml(journey.city);

  // Labels de ville dans les colonnes matin/après-midi (transit seulement)
  const morningCityLabel    = journey.type === 'transit' ? journey.from : null;
  const afternoonCityLabel  = journey.type === 'transit' ? journey.to   : null;

  // Min / Max globaux
  let minMaxHtml = '—';
  const d1 = morningData, d2 = afternoonData;
  if (d1 && d1.tempMin != null && d1.tempMax != null) {
    const gMin = d2 ? Math.min(d1.tempMin, d2.tempMin ?? d1.tempMin) : d1.tempMin;
    const gMax = d2 ? Math.max(d1.tempMax, d2.tempMax ?? d1.tempMax) : d1.tempMax;
    minMaxHtml = `<span class="cell-minmax-min">${gMin}°</span> / <span class="cell-minmax-max">${gMax}°</span>`;
  }

  // Pluie — 6.9 (données de la destination pour transit, sinon données city)
  const rainData = afternoonData || morningData;
  let rainHtml = '—';
  if (rainData) {
    if (rainData.rain === 0 && (rainData.rainPop === null || rainData.rainPop < 0.05)) {
      rainHtml = `<span class="cell-rain-none">Pas de pluie</span>`;
    } else {
      const popStr = rainData.rainPop != null ? ` · ${Math.round(rainData.rainPop * 100)}%` : '';
      rainHtml = `${rainData.rain} mm${popStr}`;
    }
  }

  // Vent — max sur les deux datasets si transit
  let windHtml = '—';
  if (morningData || afternoonData) {
    const speeds = [morningData?.windSpeed, afternoonData?.windSpeed].filter(v => v != null);
    const maxSpeed = speeds.length ? Math.max(...speeds) : 0;
    const windDeg = (afternoonData || morningData).windDeg || 0;
    const wClass = windLevelClass(maxSpeed);
    windHtml = `<div class="cell-wind${wClass ? ' ' + wClass : ''}">${renderWindArrow(windDeg)} ${maxSpeed} km/h</div>`;
  }

  // UV — valeur de la destination (plus représentative du milieu de journée)
  const uvHtml = renderUVBadge((afternoonData || morningData)?.uvi ?? null);

  return `<tr class="row--${typeClass}${pastClass}" id="card-journey-${index}">
    <td class="cell-date">
      <div class="cell-date-day">${escHtml(capitalizeFirst(dayStr))}</div>
      <div class="cell-date-full">${escHtml(dateStr)}</div>
    </td>
    <td class="cell-stage">
      <div class="cell-stage-location">${locationHtml}</div>
      ${journey.type === 'transit' ? `<div class="cell-stage-deptime" style="font-size:0.75rem;color:var(--pico-muted-color)">Dép. ${escHtml(journey.departureTime)}</div>` : ''}
    </td>
    ${renderWeatherCell(morningData, 'morn', morningCityLabel, 'col-matin')}
    ${renderWeatherCell(afternoonData, 'day', afternoonCityLabel, 'col-apmidi')}
    <td class="cell-minmax">${minMaxHtml}</td>
    <td class="cell-rain">${rainHtml}</td>
    <td>${windHtml}</td>
    <td class="col-uv">${uvHtml}</td>
  </tr>`;
}

/**
 * 7.5 Ligne d'erreur avec bouton Réessayer.
 */
function renderRowError(index, journey, error) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const pastClass = isPastDay(journey.date) ? ' row--past' : '';
  const location  = journey.type === 'transit' ? `${journey.from} → ${journey.to}` : journey.city;
  const dayStr    = formatDateFr(journey.date, { weekday: 'short' });
  const dateStr   = formatDateFr(journey.date, { day: 'numeric', month: 'short' });
  return `<tr class="row--${typeClass}${pastClass}" id="card-journey-${index}">
    <td class="cell-date">
      <div class="cell-date-day">${escHtml(capitalizeFirst(dayStr))}</div>
      <div class="cell-date-full">${escHtml(dateStr)}</div>
    </td>
    <td colspan="99">
      <div class="row-error-cell" style="display:flex;align-items:center;gap:1rem;">
        <span>⚠️</span>
        <span style="color:var(--pico-del-color);">${escHtml(error.message || 'Erreur de chargement')}</span>
        <button class="outline" data-index="${index}" type="button" style="margin-bottom:0;padding:0.25rem 0.5rem;font-size:0.875rem;">Réessayer</button>
      </div>
    </td>
  </tr>`;
}

/**
 * Remplace la ligne DOM d'une journée.
 */
function replaceRowElement(index, html) {
  const existing = document.getElementById(`card-journey-${index}`);
  if (!existing) return;
  const temp = document.createElement('tbody');
  temp.innerHTML = html;
  const newRow = temp.firstElementChild;
  existing.replaceWith(newRow);
  // Brancher le bouton Réessayer si présent
  const retryBtn = newRow.querySelector('.btn-retry');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => retryJourney(parseInt(retryBtn.dataset.index, 10)));
  }
}

/**
 * Légende de géocodage — affichée en bas de page après tous les fetches.
 * Affiche chaque étape dans l'ordre du voyage avec la distance orthodromique
 * jusqu'à l'étape suivante, pour détecter immédiatement un mauvais géocodage.
 * @param {Map} citiesMap  — _resolvedCities
 * @param {Array} stages   — TRIP.stages (pour connaître l'ordre)
 */
function renderGeoLegend(citiesMap, stages) {
  if (!citiesMap.size || !stages || !stages.length) return '';

  const rows = stages.map((stage, i) => {
    const info = citiesMap.get(stage.city) || { resolvedName: stage.city, lat: null, lon: null };
    const isDifferent = info.resolvedName && info.resolvedName !== stage.city;
    const coordStr = info.lat != null
      ? `${info.lat.toFixed(3)}, ${info.lon.toFixed(3)}`
      : '?';

    // Distance vers l'étape suivante (si différente)
    let distHtml = '';
    if (i < stages.length - 1) {
      const nextCity = stages[i + 1].city;
      const nextInfo = citiesMap.get(nextCity);
      if (info.lat != null && nextInfo && nextInfo.lat != null) {
        const km = haversineKm(info.lat, info.lon, nextInfo.lat, nextInfo.lon);
        const cls = distanceClass(km);
        const sameCity = stage.city === nextCity;
        if (!sameCity) {
          const icon = km > 160 ? ' ⚠' : '';
          distHtml = `<div class="geo-legend-dist${cls ? ' ' + cls : ''}">↕ ${km} km à vol d'oiseau${icon}</div>`;
        }
      }
    }

    return `<div class="geo-legend-stage">
      <div class="geo-legend-stage-row">
        <span class="geo-legend-input">${escHtml(stage.city)}</span>
        ${isDifferent
          ? `<span class="geo-legend-arrow">→</span><span class="geo-legend-resolved">${escHtml(info.resolvedName)}</span>`
          : ''}
        <span class="geo-legend-coords">${coordStr}</span>
      </div>
      ${distHtml}
    </div>`;
  }).join('');

  return `<article class="geo-legend">
    <header><strong>Géocodage OWM</strong></header>
    <div class="geo-legend-stages">${rows}</div>
  </article>`;
}

/**
 * Légende des colonnes du tableau — rendu statique, indépendant des données.
 */
function renderTableLegend() {
  return `<article class="table-legend">
  <header><strong>Légende des colonnes</strong></header>
  <dl class="table-legend-grid">

    <dt>Matin</dt>
    <dd>
      État général du ciel et température moyenne attendue pour la <strong>matinée (environ 6h à 12h)</strong>.
      <br>Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      données de la <strong>ville de départ</strong> (représente l'ambiance lorsque vous quittez l'étape).
    </dd>

    <dt>Après-midi</dt>
    <dd>
      État général du ciel et température moyenne attendue pour le <strong>milieu de journée / après-midi (environ 12h à 18h)</strong>.
      <br>Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      données de la <strong>ville d'arrivée</strong> (représente l'ambiance à destination).
    </dd>

    <dt>Min / Max</dt>
    <dd>Températures extrêmes sur la <strong>fenêtre de déplacement</strong> (ex: 9h–18h) si l'étape a lieu dans les 48h, sinon sur <strong>l'intégralité des 24 h</strong>.
      Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      minimum et maximum <strong>globaux entre les deux villes</strong>.</dd>

    <dt>Pluie</dt>
    <dd>Cumul de précipitations et probabilité de pluie (<strong>%</strong>) pendant le <strong>trajet</strong> (48h) ou sur 24h.
      Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      valeurs de la <strong>ville d'arrivée</strong>.
      "Pas de pluie" = 0 mm <em>et</em> probabilité &lt; 5 %.
      La probabilité n'est pas disponible pour les étapes à plus de 8 jours.</dd>

    <dt>Vent</dt>
    <dd>Vitesse <strong>maximale</strong> du vent pendant la <strong>fenêtre de déplacement</strong> (si &le; 48h) ou sur 24h (si &gt; 48h) + direction.
      Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      vitesse = maximum entre les deux villes ; direction = ville d'arrivée.
      <span class="leg-wind-scale">
        <span style="color:#a07800;font-weight:600">●</span> ≥ 20 km/h gênant &nbsp;
        <span style="color:#c05800;font-weight:600">●</span> ≥ 30 km/h difficile &nbsp;
        <span style="color:#c0392b;font-weight:600">●</span> ≥ 40 km/h dangereux
      </span></dd>

    <dt>UV</dt>
    <dd>Indice UV au pic de la journée.
      <strong>N/A</strong> pour les étapes à plus de 8 jours (l'endpoint <code>day_summary</code> ne fournit pas l'UV).
      <span class="leg-uv-scale">
        <span class="uv-badge uv-badge--low">1–2</span>
        <span class="uv-badge uv-badge--moderate">3–5</span>
        <span class="uv-badge uv-badge--high">6</span>
        <span class="uv-badge uv-badge--very-high">7–10</span>
        <span class="uv-badge uv-badge--extreme">≥ 11</span>
      </span></dd>

    <dt>Bordure colorée</dt>
    <dd>
      <span class="leg-type leg-type--depart">Départ</span> Premier jour du voyage. &nbsp;
      <span class="leg-type leg-type--sur-place">Étape</span> Même ville que la veille. &nbsp;
      <span class="leg-type leg-type--transit">Transit</span> Changement de ville.
    </dd>

  </dl>
  <footer>
    <small>Les valeurs horaires sont calculées sur la durée du trajet (ex: 9h–18h) pour les 48 premières heures. Au-delà, les données englobent toute la journée/nuit. Pour les étapes à plus de 8 jours, OWM utilise l'endpoint <code>day_summary</code> : pas d'UV, pas de probabilité, ni d'icône. Cache d'1 heure.</small>
  </footer>
</article>`;
}

// ----------------------------------------------------------------
// Section 7 — Orchestration principale
// ----------------------------------------------------------------

let _currentJourneys = [];
let _currentTrip = null;

async function retryJourney(index) {
  if (!_currentJourneys[index] || !_currentTrip) return;
  const journey = _currentJourneys[index];
  replaceRowElement(index, renderRowSkeleton(journey, index));
  try {
    const { html } = await fetchAndRenderJourney(journey, index, _currentTrip.apiKey);
    replaceRowElement(index, html);
  } catch (err) {
    replaceRowElement(index, renderRowError(index, journey, err));
  }
}

/**
 * Fetch + rendu pour une journée.
 * Retourne { html, fetchedAt } — fetchedAt est le timestamp réel des données météo.
 */
async function fetchAndRenderJourney(journey, index, apiKey) {
  const { departureTime, arrivalTime } = journey;

  if (journey.type === 'transit') {
    const [morningData, afternoonData] = await Promise.all([
      getWeatherForCity(journey.from, journey.date, apiKey, departureTime, arrivalTime),
      getWeatherForCity(journey.to,   journey.date, apiKey, departureTime, arrivalTime)
    ]);
    const fetchedAt = Math.max(morningData.fetchedAt || 0, afternoonData.fetchedAt || 0) || Date.now();
    return { html: renderRow(journey, index, morningData, afternoonData), fetchedAt };
  } else {
    const weatherData = await getWeatherForCity(journey.city, journey.date, apiKey, departureTime, arrivalTime);
    return { html: renderRow(journey, index, weatherData, weatherData), fetchedAt: weatherData.fetchedAt || Date.now() };
  }
}

/**
 * 7.1 Point d'entrée.
 */
async function init() {
  const trip = typeof TRIP !== 'undefined' ? TRIP : undefined;
  if (!validateConfig(trip)) return;

  _currentTrip = trip;
  _resolvedCities.clear();
  const journeys = deriveJourneys(trip.stages, trip.defaultDepartureTime, trip.defaultArrivalTime);
  _currentJourneys = journeys;

  renderHeader(trip);
  startCountdown(trip.stages[0].date, trip.leaveHouseTimeDepartureDay);

  // Construire la structure tableau
  const container = document.getElementById('cards-container');
  container.innerHTML = `
    <figure class="table-wrapper">
      <table class="journey-table striped">
        ${renderTableHeader()}
        <tbody id="journey-tbody">
          ${journeys.map((j, i) => renderRowSkeleton(j, i)).join('')}
        </tbody>
      </table>
    </figure>
    ${renderTableLegend()}
    <div id="geo-legend"></div>`;

  // Lancer tous les fetches en parallèle, remplacer chaque squelette au fil de l'eau
  let lastFetchedAt = null;
  const fetchPromises = journeys.map((journey, index) =>
    fetchAndRenderJourney(journey, index, trip.apiKey)
      .then(({ html, fetchedAt }) => {
        replaceRowElement(index, html);
        // Conserver le fetchedAt le plus ancien (données les plus fraîches = le plus récent)
        if (!lastFetchedAt || fetchedAt > lastFetchedAt) lastFetchedAt = fetchedAt;
      })
      .catch(err => {
        console.error(`Erreur ligne ${index} (${journey.type}):`, err);
        replaceRowElement(index, renderRowError(index, journey, err));
      })
  );

  await Promise.allSettled(fetchPromises);

  // Afficher "Mis à jour à HH:MM" une seule fois dans l'en-tête
  if (lastFetchedAt) {
    const el = document.getElementById('header-updated');
    if (el) el.textContent = `Mis à jour à ${formatTime(lastFetchedAt)}`;
  }

  // Légende de géocodage
  const geoEl = document.getElementById('geo-legend');
  if (geoEl) geoEl.innerHTML = renderGeoLegend(_resolvedCities, trip.stages);
}

// ----------------------------------------------------------------
// Section 7.3 — Vider le cache météo (pas le geocache)
// ----------------------------------------------------------------

function clearWeatherCache() {
  const toRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('weather_')) toRemove.push(key);
  }
  toRemove.forEach(k => localStorage.removeItem(k));
}

// ----------------------------------------------------------------
// Utilitaires
// ----------------------------------------------------------------

/**
 * Retourne une classe CSS selon la vitesse du vent (seuils vélo).
 * < 20 km/h : rien  |  20-29 : gêne  |  30-39 : difficile  |  ≥ 40 : dangereux
 */
function windLevelClass(speed) {
  if (speed >= 40) return 'wind-level--danger';
  if (speed >= 30) return 'wind-level--high';
  if (speed >= 20) return 'wind-level--moderate';
  return '';
}

/**
 * Retourne true si la date est strictement dans le passé (avant aujourd'hui).
 */
function isPastDay(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(dateStr + 'T00:00:00') < today;
}

/**
 * Distance orthodromique (Haversine) en km entre deux points GPS.
 */
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = x => x * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.asin(Math.sqrt(a)));
}

/**
 * Classe CSS selon la distance (seuils pour détecter un géocodage aberrant à vélo).
 * < 100 km : neutre | 100-160 km : ambre | > 160 km : rouge ⚠
 */
function distanceClass(km) {
  if (km > 160) return 'geo-dist--danger';
  if (km > 100) return 'geo-dist--warn';
  return '';
}

function formatDateFr(dateStr, options) {
  const date = new Date(dateStr + 'T12:00:00');
  return date.toLocaleDateString('fr-FR', options);
}

function formatTime(timestamp) {
  if (!timestamp) return null;
  return new Date(timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function journeyTypeLabel(type) {
  switch (type) {
    case 'transit':   return 'Transit';
    case 'sur-place': return 'Étape';
    case 'depart':    return 'Départ';
    default:          return type;
  }
}

function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function capitalizeFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ----------------------------------------------------------------
// Démarrage
// ----------------------------------------------------------------
document.addEventListener('DOMContentLoaded', init);

