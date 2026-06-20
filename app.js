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

// 3.1 Valide TRIP ; affiche un message d'erreur dans #app si invalide. → boolean
function validateConfig(trip) {
  const app = document.getElementById('app');

  if (window.__CONFIG_MISSING || typeof trip === 'undefined' || trip === null) {
    app.innerHTML = `
      <div class="config-error">
        <h2>Aucun voyage à afficher</h2>
        <p>Créez un voyage avec le générateur de lien — aucun fichier à modifier :</p>
        <p><a href="builder.html" role="button">✎ Créer un voyage</a></p>
        <p><small>Vous pouvez aussi définir un fichier <code>config.js</code>
           (copie de <code>config.example.js</code>) pour un voyage par défaut.</small></p>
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

  // Les dates peuvent être dérivées de startDate (J+0, J+1, …) ou fixées par étape.
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const hasStartDate = typeof trip.startDate === 'string' && dateRe.test(trip.startDate);
  const everyStageHasDate = trip.stages.every(s => dateRe.test(s.date || ''));
  if (!hasStartDate && !everyStageHasDate) {
    app.innerHTML = `
      <div class="config-error">
        <h2>Date de départ manquante</h2>
        <p>Ajoutez <code>startDate: "AAAA-MM-JJ"</code> dans <code>config.js</code>
           (les étapes prendront alors les jours suivants automatiquement),
           ou renseignez une <code>date</code> sur chaque étape.</p>
      </div>`;
    return false;
  }

  return true;
}

/**
 * 3.2 Dérive les journées depuis les étapes ordonnées.
 * Date : stage.date explicite, sinon startDate + index (J+0, J+1, …).
 * Type : 1ʳᵉ étape → depart ; même ville que la veille → sur-place ; sinon transit.
 *
 * Journey = { type:'depart'|'sur-place'|'transit', date, city?|from?+to?, departureTime, arrivalTime }
 */
function deriveJourneys(stages, defaultDepartureTime, defaultArrivalTime, startDate) {
  const depTime = defaultDepartureTime || '09:00';
  const arrTime = defaultArrivalTime || '18:00';

  return stages.map((stage, i) => {
    const date = stage.date || (startDate ? addDays(startDate, i) : null);
    const base = {
      date,
      departureTime: stage.departureTime || depTime,
      arrivalTime: stage.arrivalTime || arrTime
    };
    if (i === 0) return { type: 'depart', city: stage.city, ...base };
    if (stage.city === stages[i - 1].city) return { type: 'sur-place', city: stage.city, ...base };
    return { type: 'transit', from: stages[i - 1].city, to: stage.city, ...base };
  });
}

// ----------------------------------------------------------------
// Section 4 — Géocodage et cache localStorage
// ----------------------------------------------------------------

const WEATHER_TTL = 3600000; // 1 heure en ms

// ---- Helpers génériques de cache localStorage (tolérants aux erreurs) ----

function cacheGet(key) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; }
  catch (e) { return null; }
}

function cacheSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { /* localStorage plein ou indisponible — on ignore */ }
}

// Entrée { fetchedAt } encore valide dans la fenêtre ttl (ms) ?
function isFresh(entry, ttl) {
  return !!(entry && entry.fetchedAt && entry.fetchedAt + ttl > Date.now());
}

// ---- Clés de cache ----

function normalizeCityKey(cityName) {
  return cityName.toLowerCase().replace(/[^a-z0-9,]/g, '_');
}

// Clé du cache forecast Open-Meteo (couvre 16 jours, stocké par lat/lon arrondis)
function forecastCacheKey(lat, lon) {
  return `weather_forecast_${Math.round(lat * 1000) / 1000}_${Math.round(lon * 1000) / 1000}`;
}

// ----------------------------------------------------------------
// Section 5 — Récupération des données météo
// ----------------------------------------------------------------

// Cache en mémoire pour éviter les fetches concurrents (même ville)
// Clé : cityName+date → Promise<normalizedData>
const _pendingFetches = new Map();

// Registre des villes résolues par Open-Meteo (nom config → { resolvedName, lat, lon })
// Utilisé pour la légende de géocodage en bas de page.
const _resolvedCities = new Map();

// Correspondance code WMO (Open-Meteo) → icône OWM (CDN sans clé) + libellé FR.
// Réf : https://open-meteo.com/en/docs (WMO Weather interpretation codes)
const WMO_MAP = {
  0:  ['01d', 'ciel dégagé'],
  1:  ['02d', 'peu nuageux'],
  2:  ['03d', 'partiellement nuageux'],
  3:  ['04d', 'couvert'],
  45: ['50d', 'brouillard'],
  48: ['50d', 'brouillard givrant'],
  51: ['09d', 'bruine légère'],
  53: ['09d', 'bruine'],
  55: ['09d', 'bruine dense'],
  56: ['09d', 'bruine verglaçante'],
  57: ['09d', 'bruine verglaçante dense'],
  61: ['10d', 'pluie faible'],
  63: ['10d', 'pluie'],
  65: ['10d', 'forte pluie'],
  66: ['13d', 'pluie verglaçante'],
  67: ['13d', 'forte pluie verglaçante'],
  71: ['13d', 'neige faible'],
  73: ['13d', 'neige'],
  75: ['13d', 'forte neige'],
  77: ['13d', 'grains de neige'],
  80: ['09d', 'averses faibles'],
  81: ['09d', 'averses'],
  82: ['09d', 'fortes averses'],
  85: ['13d', 'averses de neige'],
  86: ['13d', 'fortes averses de neige'],
  95: ['11d', 'orage'],
  96: ['11d', 'orage avec grêle'],
  99: ['11d', 'orage avec forte grêle']
};

/**
 * Convertit un code météo WMO en { icon, description }.
 * @param {number} code
 * @returns {{ icon: string, description: string }}
 */
function wmoToWeather(code) {
  const e = WMO_MAP[code];
  return e ? { icon: e[0], description: e[1] } : { icon: '01d', description: '' };
}

/**
 * 5.1 Appelle l'API Open-Meteo forecast (jusqu'à 16 jours) et structure la réponse.
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<{ daily: Object<string, object>, hourly: Array<object> }>}
 */
async function fetchForecast(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,` +
    `windspeed_10m_max,winddirection_10m_dominant,uv_index_max,weathercode` +
    `&hourly=temperature_2m,precipitation,precipitation_probability,windspeed_10m,` +
    `winddirection_10m,uv_index,weathercode` +
    `&timezone=auto&forecast_days=16`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Open-Meteo HTTP ${resp.status}: ${body}`);
  }
  return parseForecast(await resp.json());
}

/**
 * 5.2 Transforme la réponse colonnaire Open-Meteo en structures exploitables.
 * @param {object} json
 * @returns {{ daily: Object<string, object>, hourly: Array<object> }}
 */
function parseForecast(json) {
  const d = json.daily || {};
  const dTimes = d.time || [];
  const daily = {};
  dTimes.forEach((date, i) => {
    daily[date] = {
      tempMax:   d.temperature_2m_max?.[i],
      tempMin:   d.temperature_2m_min?.[i],
      precipSum: d.precipitation_sum?.[i],
      popMax:    d.precipitation_probability_max?.[i],
      windMax:   d.windspeed_10m_max?.[i],
      windDir:   d.winddirection_10m_dominant?.[i],
      uvMax:     d.uv_index_max?.[i],
      code:      d.weathercode?.[i]
    };
  });

  const h = json.hourly || {};
  const hTimes = h.time || [];
  const hourly = hTimes.map((t, i) => ({
    date:    t.slice(0, 10),
    hour:    parseInt(t.slice(11, 13), 10),
    temp:    h.temperature_2m?.[i],
    precip:  h.precipitation?.[i],
    pop:     h.precipitation_probability?.[i],
    wind:    h.windspeed_10m?.[i],
    windDir: h.winddirection_10m?.[i],
    uvi:     h.uv_index?.[i],
    code:    h.weathercode?.[i]
  }));

  return { daily, hourly };
}

// Température horaire la plus proche d'une heure cible (0-23). → number|null
function hourTemp(hours, target) {
  if (!hours.length) return null;
  const best = hours.reduce((b, h) =>
    Math.abs(h.hour - target) < Math.abs(b.hour - target) ? h : b, hours[0]);
  return best.temp != null ? Math.round(best.temp) : null;
}

/**
 * 5.4 Normalise une journée Open-Meteo (daily[date] + toutes les heures du forecast).
 * Affine les valeurs sur la fenêtre de déplacement (départ → arrivée) si des données
 * horaires existent, sinon retient les agrégats journaliers.
 *
 * NormalizedWeather = { tempMorn, tempDay, tempMin, tempMax, rain, rainPop,
 *                       windSpeed, windDeg, uvi, icon, description, fetchedAt }
 */
function normalizeWeatherData(dayRec, hourly, options = {}) {
  const { date, departureTime = '09:00', arrivalTime = '18:00' } = options;
  const dayHours = (hourly || []).filter(h => h.date === date);

  // Valeurs par défaut : agrégats de la journée entière
  let tempMin = dayRec.tempMin != null ? Math.round(dayRec.tempMin) : null;
  let tempMax = dayRec.tempMax != null ? Math.round(dayRec.tempMax) : null;
  let rain = dayRec.precipSum != null ? Math.round(dayRec.precipSum * 10) / 10 : 0;
  let rainPop = dayRec.popMax != null ? dayRec.popMax / 100 : 0;
  let windSpeed = dayRec.windMax != null ? Math.round(dayRec.windMax) : 0;
  let windDeg = dayRec.windDir || 0;
  let uvi = dayRec.uvMax != null ? Math.round(dayRec.uvMax) : null;
  const wmo = wmoToWeather(dayRec.code);
  let icon = wmo.icon;
  let description = wmo.description;

  // Températures matin (~8h) et après-midi (~14h)
  const tempMorn = hourTemp(dayHours, 8);
  const tempDay = hourTemp(dayHours, 14);

  // Affinage sur la fenêtre de déplacement (départ → arrivée)
  const depH = parseInt(departureTime.slice(0, 2), 10);
  const arrH = parseInt(arrivalTime.slice(0, 2), 10);
  const win = dayHours.filter(h => h.hour >= depH && h.hour <= arrH);

  if (win.length > 0) {
    tempMin = Math.round(Math.min(...win.map(h => h.temp)));
    tempMax = Math.round(Math.max(...win.map(h => h.temp)));

    rain = Math.round(win.reduce((acc, h) => acc + (h.precip || 0), 0) * 10) / 10;

    const maxWindHour = win.reduce((maxH, h) =>
      (h.wind || 0) > (maxH.wind || 0) ? h : maxH, win[0]);
    windSpeed = Math.round(maxWindHour.wind || 0);
    windDeg = maxWindHour.windDir || 0;

    uvi = Math.round(Math.max(...win.map(h => h.uvi || 0)));
    rainPop = Math.max(...win.map(h => h.pop || 0)) / 100;

    const midH = win[Math.floor(win.length / 2)];
    if (midH) {
      const w = wmoToWeather(midH.code);
      description = w.description;
      icon = w.icon;
    }
  }

  return {
    tempMorn,
    tempDay,
    tempMin,
    tempMax,
    rain,
    rainPop,
    windSpeed,
    windDeg,
    uvi,
    icon,
    description,
    fetchedAt: null  // sera défini par le cache
  };
}

/**
 * 4.1 Géocode une ville via Open-Meteo Geocoding. → { lat, lon, resolvedName }
 * Le format "Ville, FR" est accepté : le code pays filtre les résultats.
 */
async function geocodeCity(cityName) {
  const parts = cityName.split(',').map(s => s.trim());
  const name = parts[0];
  const countryCode = parts[1] ? parts[1].toUpperCase() : null;

  const url = `https://geocoding-api.open-meteo.com/v1/search` +
    `?name=${encodeURIComponent(name)}&count=10&language=fr&format=json`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Geocoding HTTP ${resp.status}`);
  }
  const json = await resp.json();
  const results = json.results || [];
  if (results.length === 0) {
    throw new Error(`Ville introuvable : ${cityName}`);
  }
  const match = countryCode
    ? (results.find(r => r.country_code === countryCode) || results[0])
    : results[0];

  // Nom affiché complet pour vérification : "Roanne, Rhône-Alpes, FR"
  const nameParts = [match.name];
  if (match.admin1) nameParts.push(match.admin1);
  if (match.country_code) nameParts.push(match.country_code);
  return {
    lat: match.latitude,
    lon: match.longitude,
    resolvedName: nameParts.join(', ')
  };
}

/**
 * 5.3 Météo d'une ville à une date (Open-Meteo couvre 16 jours en un appel).
 * 5.5 Déduplique les fetches concurrents identiques via _pendingFetches. → NormalizedWeather
 */
async function getWeatherForCity(cityName, date, departureTime = '09:00', arrivalTime = '18:00') {
  const pendingKey = `${cityName}||${date}||${departureTime}||${arrivalTime}`;
  if (_pendingFetches.has(pendingKey)) return _pendingFetches.get(pendingKey);

  const promise = _doGetWeatherForCity(cityName, date, departureTime, arrivalTime);
  _pendingFetches.set(pendingKey, promise);
  try {
    return await promise;
  } finally {
    _pendingFetches.delete(pendingKey);
  }
}

async function _doGetWeatherForCity(cityName, date, departureTime, arrivalTime) {
  // 1. Géocodage (cache illimité)
  const geoKey = 'geocode_' + normalizeCityKey(cityName);
  let coords = cacheGet(geoKey);
  if (!coords) {
    coords = await geocodeCity(cityName);
    cacheSet(geoKey, { lat: coords.lat, lon: coords.lon, resolvedName: coords.resolvedName || null });
  }
  const { lat, lon, resolvedName } = coords;

  // Enregistrer pour la légende de géocodage
  _resolvedCities.set(cityName, { resolvedName: resolvedName || cityName, lat, lon });

  // 2. Forecast 16 jours (cache 1h par ville). La normalisation est un calcul
  //    pur bon marché, on la rejoue à chaque appel depuis le forecast caché.
  const fcKey = forecastCacheKey(lat, lon);
  let entry = cacheGet(fcKey);
  if (!isFresh(entry, WEATHER_TTL)) {
    entry = { data: await fetchForecast(lat, lon), fetchedAt: Date.now() };
    cacheSet(fcKey, entry);
  }

  const dayRec = entry.data.daily[date];
  if (!dayRec) {
    throw new Error(`Pas de prévision pour le ${date} à ${cityName}`);
  }
  const normalized = normalizeWeatherData(dayRec, entry.data.hourly, {
    date, departureTime, arrivalTime
  });
  normalized.fetchedAt = entry.fetchedAt;
  normalized.resolvedName = resolvedName || cityName;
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
const UV_LEVELS = [
  [2,  'low',       'Faible'],
  [5,  'moderate',  'Modéré'],
  [6,  'high',      'Élevé'],
  [10, 'very-high', 'Très élevé'],
  [Infinity, 'extreme', 'Extrême']
];
function renderUVBadge(uvi) {
  if (uvi === null || uvi === undefined) {
    return `<span class="uv-badge uv-badge--na">UV N/A</span>`;
  }
  const [, cls, label] = UV_LEVELS.find(([max]) => uvi <= max);
  return `<span class="uv-badge uv-badge--${cls}" title="UV ${uvi} — ${label}">UV ${uvi}</span>`;
}

/**
 * Badge de fiabilité de la prévision selon l'échéance de la date.
 * Atténue la « fausse précision » des dates lointaines.
 */
function renderConfidenceBadge(dateStr) {
  const c = forecastConfidence(dateStr);
  if (c.tier === 'past') {
    return `<span class="conf-badge conf-badge--past" title="Date passée">—</span>`;
  }
  const reliable = c.tier === 'high' || c.tier === 'good';
  const jours = c.leadDays <= 1 ? 'jour' : 'jours';
  const title = `Prévision à ${c.leadDays} ${jours} — ` +
    (reliable ? 'fiable' : 'à prendre comme tendance');
  return `<span class="conf-badge conf-badge--${c.tier}" title="${title}">${c.glyph} ${c.label}</span>`;
}

// Cellule météo : icône + température (slot 'morn'|'day') + ville optionnelle (transit).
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
function renderHeader(trip, journeys) {
  const header = document.getElementById('page-header');
  if (!header) return;
  const firstDate = formatDateFr(journeys[0].date, { dateStyle: 'long' });
  const lastDate  = formatDateFr(journeys[journeys.length - 1].date, { dateStyle: 'long' });
  // Lien vers le générateur, pré-rempli avec le voyage courant.
  const editUrl = (typeof buildTripUrl === 'function')
    ? buildTripUrl(trip, 'builder.html') : 'builder.html';
  header.innerHTML = `
    <div class="header-inner">
      <div class="header-left">
        <h1>${escHtml(trip.name || 'Journal de voyage')}</h1>
        <p class="header-period">${firstDate} – ${lastDate}</p>
      </div>
      <div class="header-right">
        <span id="header-updated"></span>
        <a class="header-edit" href="${escHtml(editUrl)}" title="Modifier ou créer un voyage">✎ Modifier</a>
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

  function update() {
    const diff = tripStart - Date.now();
    if (diff <= 0) {
      el.remove(); // Retire complètement l'élément du DOM (y compris ses marges)
      return;
    }
    const totalMin = Math.floor(diff / 60000);
    const m = totalMin % 60;
    const totalHours = Math.floor(totalMin / 60);
    const h = totalHours % 24;
    const d = Math.floor(totalHours / 24);
    const pad = n => String(n).padStart(2, '0');
    el.querySelector('.countdown-value').textContent =
      `${d}j ${pad(h)}h ${pad(m)}m`;
    setTimeout(update, 60000);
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
      <th class="col-conf">Fiabilité</th>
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
    <td class="col-conf">${sk('60px','18px')}</td>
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
  // Atténuation des lignes à faible fiabilité (sauf passé, déjà atténué).
  const conf = forecastConfidence(journey.date);
  const confClass = conf.tier === 'past' ? '' : ` row--conf-${conf.tier}`;

  // Étape
  const locationHtml = journey.type === 'transit'
    ? `${escHtml(journey.from)} <span class="cell-stage-arrow">→</span> ${escHtml(journey.to)}`
    : escHtml(journey.city);

  // Labels de ville dans les colonnes matin/après-midi (transit seulement)
  const morningCityLabel    = journey.type === 'transit' ? journey.from : null;
  const afternoonCityLabel  = journey.type === 'transit' ? journey.to   : null;

  // Données de référence : destination pour transit, sinon la ville (pluie/vent/UV)
  const primary = afternoonData || morningData;

  // Min / Max globaux
  let minMaxHtml = '—';
  const d1 = morningData, d2 = afternoonData;
  if (d1 && d1.tempMin != null && d1.tempMax != null) {
    const gMin = d2 ? Math.min(d1.tempMin, d2.tempMin ?? d1.tempMin) : d1.tempMin;
    const gMax = d2 ? Math.max(d1.tempMax, d2.tempMax ?? d1.tempMax) : d1.tempMax;
    minMaxHtml = `<span class="cell-minmax-min">${gMin}°</span> / <span class="cell-minmax-max">${gMax}°</span>`;
  }

  // Pluie — 6.9 (données de la destination pour transit, sinon données city)
  let rainHtml = '—';
  if (primary) {
    if (primary.rain === 0 && (primary.rainPop === null || primary.rainPop < 0.05)) {
      rainHtml = `<span class="cell-rain-none">Pas de pluie</span>`;
    } else {
      const popStr = primary.rainPop != null ? ` · ${Math.round(primary.rainPop * 100)}%` : '';
      rainHtml = `${primary.rain} mm${popStr}`;
    }
  }

  // Vent — max sur les deux datasets si transit, direction de la destination
  let windHtml = '—';
  if (primary) {
    const speeds = [morningData?.windSpeed, afternoonData?.windSpeed].filter(v => v != null);
    const maxSpeed = speeds.length ? Math.max(...speeds) : 0;
    const wClass = windLevelClass(maxSpeed);
    windHtml = `<div class="cell-wind${wClass ? ' ' + wClass : ''}">${renderWindArrow(primary.windDeg || 0)} ${maxSpeed} km/h</div>`;
  }

  // UV — valeur de la destination (plus représentative du milieu de journée)
  const uvHtml = renderUVBadge(primary?.uvi ?? null);

  return `<tr class="row--${typeClass}${pastClass}${confClass}" id="card-journey-${index}">
    ${renderDateCell(journey.date)}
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
    <td class="col-conf">${renderConfidenceBadge(journey.date)}</td>
  </tr>`;
}

// Cellule Date partagée (jour court + jour/mois), réutilisée par toutes les lignes.
function renderDateCell(date) {
  const dayStr  = formatDateFr(date, { weekday: 'short' });
  const dateStr = formatDateFr(date, { day: 'numeric', month: 'short' });
  return `<td class="cell-date">
      <div class="cell-date-day">${escHtml(capitalizeFirst(dayStr))}</div>
      <div class="cell-date-full">${escHtml(dateStr)}</div>
    </td>`;
}

/**
 * 7.5 Ligne d'erreur avec bouton Réessayer.
 */
function renderRowError(index, journey, error) {
  const typeClass = journey.type === 'sur-place' ? 'sur-place' : journey.type;
  const pastClass = isPastDay(journey.date) ? ' row--past' : '';
  return `<tr class="row--${typeClass}${pastClass}" id="card-journey-${index}">
    ${renderDateCell(journey.date)}
    <td colspan="99">
      <div class="row-error-cell" style="display:flex;align-items:center;gap:1rem;">
        <span>⚠️</span>
        <span style="color:var(--pico-del-color);">${escHtml(error.message || 'Erreur de chargement')}</span>
        <button class="btn-retry outline" data-index="${index}" type="button" style="margin-bottom:0;padding:0.25rem 0.5rem;font-size:0.875rem;">Réessayer</button>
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
    <header><strong>Géocodage Open-Meteo</strong></header>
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
    <dd>Cumul de précipitations et probabilité de pluie (<strong>%</strong>) sur la <strong>fenêtre de déplacement</strong>.
      Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      valeurs de la <strong>ville d'arrivée</strong>.
      "Pas de pluie" = 0 mm <em>et</em> probabilité &lt; 5 %.</dd>

    <dt>Vent</dt>
    <dd>Vitesse <strong>maximale</strong> du vent pendant la <strong>fenêtre de déplacement</strong> (si &le; 48h) ou sur 24h (si &gt; 48h) + direction.
      Pour les jours de <span class="leg-type leg-type--transit">transit</span> :
      vitesse = maximum entre les deux villes ; direction = ville d'arrivée.
      <span class="leg-wind-scale">
        <span style="color:var(--alert-warn);font-weight:600">●</span> ≥ 20 km/h gênant &nbsp;
        <span style="color:var(--alert-high);font-weight:600">●</span> ≥ 30 km/h difficile &nbsp;
        <span style="color:var(--alert-danger);font-weight:600">●</span> ≥ 40 km/h dangereux
      </span></dd>

    <dt>UV</dt>
    <dd>Indice UV au pic de la journée.
      <span class="leg-uv-scale">
        <span class="uv-badge uv-badge--low">1–2</span>
        <span class="uv-badge uv-badge--moderate">3–5</span>
        <span class="uv-badge uv-badge--high">6</span>
        <span class="uv-badge uv-badge--very-high">7–10</span>
        <span class="uv-badge uv-badge--extreme">≥ 11</span>
      </span></dd>

    <dt>Fiabilité</dt>
    <dd>Confiance de la prévision selon l'échéance : plus une date est lointaine, moins elle est sûre (les lignes éloignées sont atténuées).
      <span class="leg-conf-scale">
        <span class="conf-badge conf-badge--high">● Élevée</span> J+0–2 &nbsp;
        <span class="conf-badge conf-badge--good">● Bonne</span> J+3–5 &nbsp;
        <span class="conf-badge conf-badge--moderate">◐ Moyenne</span> J+6–9 &nbsp;
        <span class="conf-badge conf-badge--low">○ Faible</span> J+10 et +
      </span></dd>

    <dt>Bordure colorée</dt>
    <dd>
      <span class="leg-type leg-type--depart">Départ</span> Premier jour du voyage. &nbsp;
      <span class="leg-type leg-type--sur-place">Étape</span> Même ville que la veille. &nbsp;
      <span class="leg-type leg-type--transit">Transit</span> Changement de ville.
    </dd>

  </dl>
  <footer>
    <small>Les valeurs horaires sont calculées sur la fenêtre de déplacement (ex: 9h–18h). Données météo : Open-Meteo (prévisions jusqu'à 16 jours), cache d'1 heure. Carte : © OpenStreetMap, OpenFreeMap.</small>
  </footer>
</article>`;
}

// ----------------------------------------------------------------
// Section 6.10 — Carte de l'itinéraire (MapLibre GL + OpenFreeMap, sans clé)
// ----------------------------------------------------------------

let _map = null;
let _stageWeather = []; // météo de référence par index d'étape : { icon, desc, temp }

// Points de l'itinéraire dans l'ordre des étapes, doublons consécutifs retirés
// (une étape "sur place" pointe la même ville que la veille). Chaque point porte
// la météo de son étape. → [{ city, name, lon, lat, icon, desc, temp }]
function buildRoutePoints(stages, resolved, weatherByIndex) {
  const pts = [];
  stages.forEach((stage, i) => {
    const r = resolved.get(stage.city);
    if (!r) return;
    const last = pts[pts.length - 1];
    if (last && last.lon === r.lon && last.lat === r.lat) return;
    const w = weatherByIndex[i] || {};
    pts.push({ city: stage.city, name: r.resolvedName || stage.city, lon: r.lon, lat: r.lat, icon: w.icon, desc: w.desc, temp: w.temp });
  });
  return pts;
}

/**
 * Rend une carte vectorielle de l'itinéraire : marqueurs numérotés par étape
 * reliés par un tracé. Sans effet si MapLibre est indisponible ou aucune ville géocodée.
 */
function renderMap(trip) {
  const el = document.getElementById('map-container');
  if (!el || typeof maplibregl === 'undefined') return;

  const pts = buildRoutePoints(trip.stages, _resolvedCities, _stageWeather);
  if (pts.length === 0) { el.hidden = true; return; }
  el.hidden = false;

  if (_map) { _map.remove(); _map = null; }
  _map = new maplibregl.Map({
    container: 'map-container',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    attributionControl: false // attribution OSM reportée dans la légende du tableau
  });
  _map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

  // Marqueurs : picto météo de l'étape + numéro d'ordre en pastille
  pts.forEach((p, i) => {
    const mark = document.createElement('div');
    mark.className = 'map-marker';
    const num = `<span class="map-marker-num">${i + 1}</span>`;
    if (p.icon) {
      const temp = p.temp != null ? `<span class="map-marker-temp">${p.temp}°</span>` : '';
      mark.innerHTML =
        `<div class="map-marker-pin">` +
        `<img class="map-marker-icon" src="https://openweathermap.org/img/wn/${escHtml(p.icon)}@2x.png" alt="${escHtml(p.desc || '')}">` +
        `${num}${temp}</div>`;
    } else {
      mark.innerHTML = `<div class="map-marker-pin map-marker-pin--plain">${num}</div>`;
    }
    const popupText = `${i + 1}. ${p.name}` +
      (p.temp != null ? ` — ${p.temp}°` : '') +
      (p.desc ? ` ${capitalizeFirst(p.desc)}` : '');
    new maplibregl.Marker({ element: mark, anchor: 'bottom' })
      .setLngLat([p.lon, p.lat])
      .setPopup(new maplibregl.Popup({ offset: 18 }).setText(popupText))
      .addTo(_map);
  });

  // Cadrage sur l'ensemble des étapes
  const bounds = new maplibregl.LngLatBounds([pts[0].lon, pts[0].lat], [pts[0].lon, pts[0].lat]);
  pts.forEach(p => bounds.extend([p.lon, p.lat]));
  _map.fitBounds(bounds, { padding: 50, maxZoom: 11, duration: 0 });

  // Tracé reliant les étapes
  if (pts.length >= 2) {
    _map.on('load', () => {
      _map.addSource('route', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map(p => [p.lon, p.lat]) } }
      });
      _map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#4a6580', 'line-width': 3, 'line-dasharray': [2, 1.5] }
      });
    });
  }

  // Exposition pour debug/diagnostic d'alignement (inoffensif).
  window.__mapDebug = { map: _map, points: pts };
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
    const { html } = await fetchAndRenderJourney(journey, index);
    replaceRowElement(index, html);
  } catch (err) {
    replaceRowElement(index, renderRowError(index, journey, err));
  }
}

/**
 * Fetch + rendu pour une journée.
 * Retourne { html, fetchedAt, primary } — fetchedAt est le timestamp réel des
 * données météo ; primary = météo de référence de l'étape (destination pour un
 * transit), réutilisée pour le picto sur la carte.
 */
async function fetchAndRenderJourney(journey, index) {
  const { departureTime, arrivalTime } = journey;

  if (journey.type === 'transit') {
    const [morningData, afternoonData] = await Promise.all([
      getWeatherForCity(journey.from, journey.date, departureTime, arrivalTime),
      getWeatherForCity(journey.to,   journey.date, departureTime, arrivalTime)
    ]);
    const fetchedAt = Math.max(morningData.fetchedAt || 0, afternoonData.fetchedAt || 0) || Date.now();
    return { html: renderRow(journey, index, morningData, afternoonData), fetchedAt, primary: afternoonData };
  } else {
    const weatherData = await getWeatherForCity(journey.city, journey.date, departureTime, arrivalTime);
    return { html: renderRow(journey, index, weatherData, weatherData), fetchedAt: weatherData.fetchedAt || Date.now(), primary: weatherData };
  }
}

/**
 * 7.1 Point d'entrée.
 */
async function init() {
  // Priorité : voyage encodé dans l'URL (#trip=…), sinon config.js (repli).
  const urlTrip = (typeof readTripFromHash === 'function') ? readTripFromHash() : null;
  const trip = urlTrip || (typeof TRIP !== 'undefined' ? TRIP : undefined);
  // Un voyage fourni par l'URL prime sur l'absence de config.js.
  if (urlTrip) window.__CONFIG_MISSING = false;
  if (!validateConfig(trip)) return;

  _currentTrip = trip;
  _resolvedCities.clear();
  const journeys = deriveJourneys(trip.stages, trip.defaultDepartureTime, trip.defaultArrivalTime, trip.startDate);
  _currentJourneys = journeys;

  // Titre de page = nom du voyage (onglet, favori, partage).
  document.title = trip.name ? `${trip.name} — Météo` : 'Journal de Voyage Météo';

  renderHeader(trip, journeys);
  startCountdown(journeys[0].date, trip.leaveHouseTimeDepartureDay);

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
  _stageWeather = [];
  const fetchPromises = journeys.map((journey, index) =>
    fetchAndRenderJourney(journey, index)
      .then(({ html, fetchedAt, primary }) => {
        replaceRowElement(index, html);
        // Mémoriser la météo de l'étape pour le picto sur la carte.
        if (primary) _stageWeather[index] = { icon: primary.icon, desc: primary.description, temp: primary.tempDay ?? primary.tempMorn };
        // Conserver le fetchedAt le plus récent (= heure de mise à jour affichée)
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

  // Carte de l'itinéraire (une fois les villes géocodées)
  renderMap(trip);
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

// Classe CSS selon la vitesse du vent (seuils vélo) :
// < 20 km/h : rien | 20-29 : gêne | 30-39 : difficile | ≥ 40 : dangereux
const WIND_LEVELS = [[40, 'wind-level--danger'], [30, 'wind-level--high'], [20, 'wind-level--moderate']];
function windLevelClass(speed) {
  return (WIND_LEVELS.find(([min]) => speed >= min) || [])[1] || '';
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
 * Nombre de jours entiers entre aujourd'hui (minuit local) et dateStr.
 * 0 = aujourd'hui, négatif = passé. Même base que isPastDay.
 */
function daysUntil(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + 'T00:00:00');
  return Math.round((target - today) / 86400000);
}

// Fiabilité d'une prévision selon son échéance (la précision décroît avec les jours).
// J+0-2 élevée | J+3-5 bonne | J+6-9 moyenne | J+10+ faible.
const CONF_LEVELS = [
  [2,        'high',     'Élevée',  '●'],
  [5,        'good',     'Bonne',   '●'],
  [9,        'moderate', 'Moyenne', '◐'],
  [Infinity, 'low',      'Faible',  '○']
];

/**
 * Confiance de la prévision pour une date. → { tier, label, glyph, leadDays }
 * tier 'past' pour une date révolue (pas de prévision pertinente).
 */
function forecastConfidence(dateStr) {
  const leadDays = daysUntil(dateStr);
  if (leadDays < 0) return { tier: 'past', label: '', glyph: '—', leadDays };
  const [, tier, label, glyph] = CONF_LEVELS.find(([max]) => leadDays <= max);
  return { tier, label, glyph, leadDays };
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

// Classe CSS selon la distance (détecte un géocodage aberrant à vélo) :
// < 100 km : neutre | 100-160 km : ambre | > 160 km : rouge ⚠
function distanceClass(km) {
  return km > 160 ? 'geo-dist--danger' : km > 100 ? 'geo-dist--warn' : '';
}

/**
 * Ajoute n jours à une date 'YYYY-MM-DD' et retourne une date 'YYYY-MM-DD'.
 * Midi local pour éviter tout décalage de jour lié au fuseau / heure d'été.
 */
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + n);
  const pad = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateFr(dateStr, options) {
  const date = new Date(dateStr + 'T12:00:00');
  return date.toLocaleDateString('fr-FR', options);
}

function formatTime(timestamp) {
  if (!timestamp) return null;
  return new Date(timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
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

// Recharger quand l'utilisateur colle/ouvre un autre lien de voyage (#trip=…).
window.addEventListener('hashchange', () => location.reload());

