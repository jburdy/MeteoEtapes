'use strict';

// ================================================================
// config-url.js — MetJourVille
// Helpers partagés pour transporter un voyage (TRIP) dans l'URL.
// Inclus AVANT app.js et builder.js. Expose ses fonctions sur window.
// Aucun framework — vanilla JS.
//
// Format du lien : index.html#trip=<base64url(JSON(TRIP))>
//   - base64url = base64 standard avec +/= → -_ et sans padding (sûr en URL).
//   - JSON encodé en UTF-8 avant base64 pour gérer les accents (Nîmes, Genève…).
// ================================================================

(function (global) {
  // ---- base64url <-> chaîne UTF-8 ----

  function utf8ToBase64url(str) {
    // unescape(encodeURIComponent()) → chaîne d'octets latin1 que btoa accepte.
    const b64 = btoa(unescape(encodeURIComponent(str)));
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64urlToUtf8(b64url) {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    // Restaure le padding retiré (longueur multiple de 4).
    while (b64.length % 4) b64 += '=';
    return decodeURIComponent(escape(atob(b64)));
  }

  // ---- TRIP <-> lien ----

  // Sérialise un TRIP en segment base64url. Lève si trip n'est pas sérialisable.
  function encodeTrip(trip) {
    return utf8ToBase64url(JSON.stringify(trip));
  }

  // Décode un segment base64url en objet TRIP. Renvoie null si invalide.
  function decodeTrip(str) {
    if (!str) return null;
    try {
      const obj = JSON.parse(base64urlToUtf8(str));
      return obj && typeof obj === 'object' ? obj : null;
    } catch (e) {
      return null;
    }
  }

  // Lit le voyage encodé dans location.hash (#trip=…). Renvoie null si absent/invalide.
  function readTripFromHash() {
    const hash = (global.location && global.location.hash) || '';
    const m = hash.replace(/^#/, '').match(/(?:^|&)trip=([^&]+)/);
    return m ? decodeTrip(m[1]) : null;
  }

  // Construit un lien partageable pour un voyage.
  // baseUrl par défaut : page index.html à côté de la page courante.
  function buildTripUrl(trip, baseUrl) {
    if (!baseUrl) {
      const loc = global.location;
      baseUrl = loc ? loc.origin + loc.pathname.replace(/[^/]*$/, 'index.html') : 'index.html';
    }
    return baseUrl + '#trip=' + encodeTrip(trip);
  }

  global.encodeTrip = encodeTrip;
  global.decodeTrip = decodeTrip;
  global.readTripFromHash = readTripFromHash;
  global.buildTripUrl = buildTripUrl;
})(window);
