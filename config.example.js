// config.example.js — Modèle de configuration pour MetJourVille
// config.js est OPTIONNEL : il sert de voyage par défaut quand aucun voyage
// n'est passé dans l'URL. Pour créer/partager un voyage sans toucher aux
// fichiers du site, utilisez plutôt builder.html (génère un lien #trip=…),
// qui prime sur config.js. Voir aussi config-url.js.
//
// Copiez ce fichier en config.js et renseignez vos étapes de voyage.
// Les données météo proviennent d'Open-Meteo : aucune clé API n'est requise.
// ⚠️  Ne commitez PAS config.js (il est dans .gitignore).

var TRIP = {
  // Nom affiché en en-tête de page
  name: "Tour de Provence à vélo",

  // Heure à laquelle vous quittez la maison le jour du départ (format HH:MM).
  // Utilisée pour le compte à rebours affiché en en-tête.
  // Si absent, le compte à rebours cible minuit du premier jour.
  leaveHouseTimeDepartureDay: "06:00",

  // Heure de départ par défaut pour les journées de transit
  // (utilisée si departureTime n'est pas précisé sur l'étape)
  defaultDepartureTime: "09:00",

  // Heure d'arrivée par défaut (utilisée pour filtrer la météo sur la journée)
  defaultArrivalTime: "18:00",

  // Date du premier jour du voyage (format AAAA-MM-JJ).
  // Les étapes suivantes prennent automatiquement les jours suivants (J+0, J+1, …),
  // inutile donc de répéter une date sur chaque étape.
  // (Une étape peut tout de même fixer sa propre "date" pour surcharger ce calcul.)
  startDate: "2026-04-10",

  // Liste ordonnée des étapes du voyage.
  // Chaque étape = la ville où vous dormez ce soir-là (= un jour consécutif).
  stages: [
    // Première étape : jour de départ (affiché comme "Départ")
    { city: "Marseille" },

    // Transit vers une nouvelle ville (departureTime optionnel)
    { city: "Aix-en-Provence", departureTime: "08:30" },

    // Même ville que la veille → journée "sur place"
    { city: "Aix-en-Provence" },

    // Code pays pour lever une ambiguïté géographique
    { city: "Avignon,FR" },

    // Pour sauter des jours, on peut fixer une date explicite ponctuellement
    { date: "2026-04-25", city: "Nimes" }
  ]
};
