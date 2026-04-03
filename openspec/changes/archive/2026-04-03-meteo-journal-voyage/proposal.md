## Why

Lors d'un voyage itinérant (vélo, randonnée), l'utilisateur dort chaque nuit dans une ville différente. Les outils météo existants affichent une seule ville à la fois et ne permettent pas de visualiser d'un coup d'œil les conditions prévues sur plusieurs jours consécutifs avec changement de lieu. Il faut un outil taillé pour ce cas d'usage : une journée = une ville (ou un transit entre deux villes).

## What Changes

- Création d'une page web statique "journal de voyage météo"
- Un fichier de configuration `config.js` décrit les étapes du voyage (date + ville de nuit)
- La page dérive automatiquement les journées : transit (ville A → ville B) ou étape sur place
- Pour les journées de transit, la météo est affichée en deux blocs : matin (ville de départ) et après-midi (ville d'arrivée)
- Données affichées : température, pluie, vent, UV — via OpenWeatherMap One Call API 3.0
- Cache localStorage d'une heure pour limiter les appels API
- Style visuel "journal de voyage" : épuré, chaleureux, lisible sur écran

## Capabilities

### New Capabilities

- `trip-config`: Configuration du voyage — liste ordonnée d'étapes (date, ville, heure de départ optionnelle), clé API, paramètres par défaut (fenêtre journée 9h–18h)
- `day-derivation`: Logique de dérivation des journées à partir des étapes — détection transit / sur place / premier jour
- `weather-fetching`: Récupération des données météo via OWM One Call 3.0, géocodage des villes, sélection de l'endpoint selon l'horizon (≤8j : `onecall` daily avec UV, >8j : `day_summary` sans UV)
- `weather-cache`: Cache localStorage par ville/date, invalidation après 1 heure
- `day-card-display`: Rendu d'une carte journée — deux modes : transit (split matin/après-midi) ou sur place (journée entière), affichage température, pluie, vent, UV, icône météo
- `page-layout`: Mise en page globale — vue en colonnes horizontales scrollables, style journal de voyage

### Modified Capabilities

## Impact

- Nouveau projet : aucun code existant affecté
- Dépendances : aucune librairie externe (vanilla HTML/CSS/JS)
- API externe : OpenWeatherMap One Call API 3.0 (clé dans `config.js`, gitignorée)
- Fichiers créés : `index.html`, `config.js`, `style.css`, `app.js`, `config.example.js`
