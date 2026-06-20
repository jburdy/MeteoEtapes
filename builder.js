'use strict';

// ================================================================
// builder.js — MetJourVille
// Générateur de lien de voyage : formulaire → TRIP → lien #trip=…
// Produit exactement la même structure que config.example.js.
// Vanilla JS — dépend de config-url.js (encodeTrip / buildTripUrl / decodeTrip).
// ================================================================

const $ = sel => document.querySelector(sel);
const stagesEl = $('#stages');

// ---- Rendu d'une étape ----

function makeStageRow(stage) {
  stage = stage || {};
  const row = document.createElement('div');
  row.className = 'stage-row';
  row.innerHTML = `
    <input class="stage-city" type="text" placeholder="Ville (ex. Genève,CH)" required>
    <input class="stage-date" type="date" title="Date (optionnel — sinon jour suivant)">
    <input class="stage-dep" type="time" title="Heure de départ (optionnel)">
    <input class="stage-arr" type="time" title="Heure d'arrivée (optionnel)">
    <div class="stage-actions">
      <button type="button" class="outline secondary stage-up" title="Monter">↑</button>
      <button type="button" class="outline secondary stage-down" title="Descendre">↓</button>
      <button type="button" class="outline secondary stage-del" title="Supprimer">✕</button>
    </div>`;
  row.querySelector('.stage-city').value = stage.city || '';
  row.querySelector('.stage-date').value = stage.date || '';
  row.querySelector('.stage-dep').value = stage.departureTime || '';
  row.querySelector('.stage-arr').value = stage.arrivalTime || '';
  return row;
}

function addStage(stage) {
  stagesEl.appendChild(makeStageRow(stage));
}

// Délégation : actions sur les étapes + recalcul du lien à chaque saisie.
stagesEl.addEventListener('click', e => {
  const row = e.target.closest('.stage-row');
  if (!row) return;
  if (e.target.classList.contains('stage-del')) row.remove();
  else if (e.target.classList.contains('stage-up') && row.previousElementSibling)
    row.parentNode.insertBefore(row, row.previousElementSibling);
  else if (e.target.classList.contains('stage-down') && row.nextElementSibling)
    row.parentNode.insertBefore(row.nextElementSibling, row);
  else return;
  updateLink();
});
stagesEl.addEventListener('input', updateLink);
$('#trip-form').addEventListener('input', updateLink);
$('#add-stage').addEventListener('click', () => { addStage(); updateLink(); });

// ---- Formulaire → objet TRIP ----

function readForm() {
  const f = $('#trip-form');
  const trip = {
    name: f.name.value.trim(),
    leaveHouseTimeDepartureDay: f.leaveHouseTimeDepartureDay.value,
    defaultDepartureTime: f.defaultDepartureTime.value,
    defaultArrivalTime: f.defaultArrivalTime.value,
    startDate: f.startDate.value,
    stages: []
  };
  stagesEl.querySelectorAll('.stage-row').forEach(row => {
    const city = row.querySelector('.stage-city').value.trim();
    if (!city) return; // étape vide ignorée
    const stage = { city };
    const date = row.querySelector('.stage-date').value;
    const dep = row.querySelector('.stage-dep').value;
    const arr = row.querySelector('.stage-arr').value;
    if (date) stage.date = date;
    if (dep) stage.departureTime = dep;
    if (arr) stage.arrivalTime = arr;
    trip.stages.push(stage);
  });
  return trip;
}

// Voyage minimalement valide pour produire un lien.
function isUsable(trip) {
  return trip.name && trip.startDate && trip.stages.length > 0;
}

// ---- Mise à jour du lien ----

function updateLink() {
  const trip = readForm();
  const urlInput = $('#trip-url');
  const openBtn = $('#open-url');
  const copyBtn = $('#copy-url');
  if (!isUsable(trip)) {
    urlInput.value = '';
    urlInput.placeholder = 'Renseignez le nom, la date de départ et au moins une étape…';
    openBtn.removeAttribute('href');
    openBtn.setAttribute('aria-disabled', 'true');
    copyBtn.disabled = true;
    return;
  }
  const url = buildTripUrl(trip, 'index.html');
  urlInput.value = url;
  openBtn.href = url;
  openBtn.removeAttribute('aria-disabled');
  copyBtn.disabled = false;
}

// ---- Copier ----

$('#copy-url').addEventListener('click', async () => {
  const url = $('#trip-url').value;
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
  } catch (e) {
    $('#trip-url').select();
    document.execCommand('copy');
  }
  const fb = $('#copy-feedback');
  fb.hidden = false;
  setTimeout(() => { fb.hidden = true; }, 2000);
});

// ---- Import : charger un voyage depuis un lien collé ----

// Extrait l'objet TRIP d'une chaîne collée : URL complète, simple #trip=…,
// ou directement le segment base64url. Renvoie null si rien d'exploitable.
function tripFromPasted(text) {
  if (!text) return null;
  const trimmed = text.trim();
  const m = trimmed.match(/[#&?]trip=([^&\s]+)/);
  return decodeTrip(m ? m[1] : trimmed);
}

$('#import-btn').addEventListener('click', () => {
  const fb = $('#import-feedback');
  const trip = tripFromPasted($('#import-url').value);
  if (!trip || !Array.isArray(trip.stages)) {
    fb.textContent = 'Lien invalide ou illisible.';
    fb.style.color = 'var(--pico-del-color)';
    fb.hidden = false;
    return;
  }
  fillForm(trip);
  updateLink();
  fb.textContent = 'Voyage chargé ✓';
  fb.style.removeProperty('color');
  fb.hidden = false;
  $('#import-url').value = '';
});

// ---- Initialisation : pré-remplir depuis #trip= (mode « modifier ») ----

function fillForm(trip) {
  const f = $('#trip-form');
  f.name.value = trip.name || '';
  f.startDate.value = trip.startDate || '';
  if (trip.leaveHouseTimeDepartureDay) f.leaveHouseTimeDepartureDay.value = trip.leaveHouseTimeDepartureDay;
  if (trip.defaultDepartureTime) f.defaultDepartureTime.value = trip.defaultDepartureTime;
  if (trip.defaultArrivalTime) f.defaultArrivalTime.value = trip.defaultArrivalTime;
  stagesEl.innerHTML = '';
  (Array.isArray(trip.stages) ? trip.stages : []).forEach(addStage);
}

(function start() {
  const existing = readTripFromHash();
  if (existing) fillForm(existing);
  else { addStage(); addStage(); } // deux étapes vides par défaut
  updateLink();
})();
