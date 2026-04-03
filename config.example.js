// config.example.js — Modèle de configuration pour MetJourVille
// Copiez ce fichier en config.js et renseignez votre clé API et vos étapes de voyage.
// ⚠️  Ne commitez PAS config.js (il est dans .gitignore).

var TRIP = {
  // Nom affiché en en-tête de page
  name: "Tour de Provence à vélo",

  // Votre clé API OpenWeatherMap (One Call 3.0)
  apiKey: "VOTRE_CLE_API_OWM_ICI",

  // Heure à laquelle vous quittez la maison le jour du départ (format HH:MM).
  // Utilisée pour le compte à rebours affiché en en-tête.
  // Si absent, le compte à rebours cible minuit du premier jour.
  leaveHouseTimeDepartureDay: "06:00",

  // Heure de départ par défaut pour les journées de transit
  // (utilisée si departureTime n'est pas précisé sur l'étape)
  defaultDepartureTime: "09:00",

  // Heure d'arrivée par défaut (utilisée pour filtrer la météo sur la journée)
  defaultArrivalTime: "18:00",

  // Liste ordonnée des étapes du voyage
  // Chaque étape = la ville où vous dormez ce soir-là
  stages: [
    // Première étape : jour de départ (affiché comme "Départ")
    {
      date: "2026-04-10",
      city: "Marseille"
      // departureTime non requis pour le premier jour
    },

    // Transit vers une nouvelle ville
    {
      date: "2026-04-11",
      city: "Aix-en-Provence",
      departureTime: "08:30" // optionnel, remplace defaultDepartureTime
    },

    // Même ville que la veille → journée "sur place"
    {
      date: "2026-04-12",
      city: "Aix-en-Provence"
    },

    // Transit avec code pays pour lever une ambiguïté géographique
    {
      date: "2026-04-13",
      city: "Avignon,FR"
    },

    // Étape au-delà de J+8 : UV non disponible, données via day_summary
    {
      date: "2026-04-25",
      city: "Nimes"
    }
  ]
};
