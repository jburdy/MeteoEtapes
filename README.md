# MetJourVille

Petite application web (sans build, sans framework) qui génère un **journal météo de voyage** : pour chaque étape (ville où vous dormez ce soir-là), elle affiche les prévisions du jour et trace l'itinéraire sur une carte.

- **Vanilla** HTML / CSS / JavaScript, servie en statique.
- **Météo** via [Open-Meteo](https://open-meteo.com) — *aucune clé API requise*.
- **Carte** via MapLibre GL + OpenFreeMap.
- **Style** via [Pico CSS](https://picocss.com).

## Lancer en local

Aucune étape de build. Démarrez un serveur HTTP à la racine :

```bash
uv run python -m http.server 8000
```

Puis ouvrez `http://localhost:8000/index.html`.

## Définir un voyage

Un voyage est un objet `TRIP` (liste ordonnée d'étapes). Deux façons de le fournir :

1. **Générateur de lien** (recommandé, rien à modifier) : ouvrez `builder.html`,
   remplissez le formulaire, copiez le lien partageable
   (`index.html#trip=<base64url(JSON)>`).
2. **Fichier local `config.js`** (voyage par défaut quand l'URL n'en contient pas) :
   copiez `config.example.js` en `config.js` et renseignez vos étapes.

Le voyage passé dans l'URL prime sur `config.js`.

### Exemple d'étapes

```js
var TRIP = {
  name: "Champvent → Genève → Annecy",
  startDate: "2026-04-10",
  stages: [
    { city: "Champvent,CH" },                          // départ
    { city: "Genève,CH", departureTime: "08:30" },     // transit
    { city: "Genève,CH" },                             // sur place
    { city: "Annecy,FR" }                              // transit
  ]
};
```

Voir `config.example.js` pour toutes les options (`leaveHouseTimeDepartureDay`,
`defaultDepartureTime`, `defaultArrivalTime`, `date` par étape, …).

## Structure

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page principale (en-tête, carte, cartes journalières) |
| `app.js` | Logique : dérivation des journées, fetch météo, cache, rendu, carte |
| `config-url.js` | Encodage/décodage du voyage dans l'URL (`#trip=…`) |
| `builder.html` / `builder.js` | Formulaire de création de lien partageable |
| `config.example.js` | Modèle de configuration `TRIP` |
| `style.css` | Surcouches personnalisées de Pico CSS |

## Notes

- Les réponses Open-Meteo sont mises en cache dans `localStorage` (1 h) pour limiter les appels.
- Pas de framework, pas de dépendances NPM, pas de tests automatisés.
- L'interface est en français.
