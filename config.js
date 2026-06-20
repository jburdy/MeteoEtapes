// config.js — Configuration personnelle de MetJourVille
// ⚠️  Ce fichier est gitignore. Ne le partagez pas.
// Voir config.example.js pour la structure complète.

var TRIP = {
  name: "Roanne / Clermont 2026",

  leaveHouseTimeDepartureDay: "09:00",
  defaultDepartureTime: "08:00",

  // Date du premier jour. Chaque étape prend ensuite le jour suivant (J+0, J+1, …).
  startDate: "2026-07-03",

  stages: [
    { city: "Roanne, FR" },            // vendredi (départ de Champvent)
    { city: "Clermont-Ferrand, FR" },  // samedi
    { city: "Clermont-Ferrand, FR" },  // dimanche
    { city: "Clermont-Ferrand, FR" },  // lundi
    { city: "Les Rousses, FR" }        // mardi
  ]
};
