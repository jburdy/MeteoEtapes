## Context

Nouveau projet greenfield. Aucun code existant. L'utilisateur voyage de ville en ville (vélo/randonnée) et a besoin d'une vue météo multi-villes multi-jours calée sur son itinéraire. L'outil est strictement personnel — pas de backend, pas d'authentification, pas de déploiement public.

Contraintes :
- Page statique (fichiers servis localement ou via un simple serveur HTTP)
- Vanilla JS uniquement — aucun framework, aucune dépendance NPM
- Clé API OWM dans `config.js` (gitignorée), pas de `.env` accessible au navigateur
- API : OpenWeatherMap One Call 3.0 (abonnement actif)
- Cache 1 heure via localStorage

## Goals / Non-Goals

**Goals:**
- Afficher une carte par journée de voyage, dérivée automatiquement depuis une liste d'étapes
- Carte "transit" : deux blocs météo côte à côte (matin ville départ / après-midi ville arrivée)
- Carte "sur place" : un seul bloc météo pour la journée
- Données : température (matin/jour/min-max), pluie (total journée), vent (max journée), UV (max journée), icône météo OWM
- Cache localStorage par `{ville}_{date}`, invalidé après 1h
- Style "journal de voyage" : typographie lisible, couleurs chaudes, cartes avec ombre, icônes météo OWM

**Non-Goals:**
- Authentification ou multi-utilisateur
- Prévisions heure par heure affichées à l'écran (utilisé en interne pour J+1/J+2 si disponible, mais pas exposé)
- Recommandations d'équipement
- Gestion de plusieurs voyages simultanés
- PWA / mode offline

## Decisions

### D1 — Structure de fichiers : tout dans le repo, config.js gitignorée

```
MetJourVille/
├── index.html          # structure HTML, inclut les scripts
├── style.css           # tout le CSS, variables CSS pour le thème
├── app.js              # logique principale (dérivation, fetch, render)
├── config.js           # clé API + étapes du voyage  ← gitignorée
├── config.example.js   # modèle sans clé             ← committé
└── .env                # existant, inutilisé côté browser (conservé)
```

**Alternatives considérées :**
- Saisie de la clé dans l'UI (localStorage) → plus de friction, pas nécessaire pour outil perso
- Serveur Node qui lit `.env` → casse le principe "page statique"

---

### D2 — Dérivation des journées depuis les étapes

L'algorithme central :

```
stages = [{date, city, departureTime?}, ...]  (ordonnées par date)

pour chaque stage[i] :
  si i === 0
    → JournéeDépart(city = stage[0].city, date = stage[0].date)
  sinon si stage[i].city === stage[i-1].city
    → JournéeSurPlace(city, date)
  sinon
    → JournéeTransit(
        from = stage[i-1].city,
        to   = stage[i].city,
        date = stage[i].date,
        departureTime = stage[i].departureTime ?? config.defaultDepartureTime
      )
```

La `JournéeDépart` est traitée comme une `JournéeSurPlace` (pas de transit).

---

### D3 — Stratégie API OWM : onecall daily + geocoding

**Géocodage** : `http://api.openweathermap.org/geo/1.0/direct?q={city}&limit=1&appid={key}`  
Résultat mis en cache localStorage avec durée infinie (les coordonnées d'une ville ne changent pas).

**Météo** :
- Horizon ≤ 8 jours : `GET /data/3.0/onecall?lat=&lon=&exclude=current,minutely,hourly,alerts&units=metric`  
  → `daily[]` : `temp.morn`, `temp.day`, `temp.min`, `temp.max`, `rain`, `wind_speed`, `wind_deg`, `uvi`, `weather[0].icon`, `pop`
- Horizon > 8 jours : `GET /data/3.0/onecall/day_summary?lat=&lon=&date=YYYY-MM-DD&units=metric`  
  → `temperature.morning`, `temperature.afternoon`, `wind.max.speed`, `precipitation.total` (pas d'UV)

**Alternatives considérées :**
- Utiliser uniquement `day_summary` pour simplifier → perd l'UV et la probabilité de pluie sur les 8 premiers jours
- Utiliser les données horaires pour matin/après-midi précis → limité à 48h, complexifie inutilement pour J+3 et au-delà

---

### D4 — Cache localStorage

```
Clé geocode  : `geocode_{cityName_normalisé}`
Valeur       : { lat, lon, fetchedAt: null }   // jamais invalidé

Clé météo    : `weather_{lat}_{lon}_{YYYY-MM-DD}`
Valeur       : { data: {...}, fetchedAt: timestamp }
Invalidation : fetchedAt + 3600000 < Date.now()
```

Un seul appel `onecall` par ville suffit pour couvrir tous ses jours dans la fenêtre de 8j. On stocke la réponse brute et on en extrait la journée cible au moment du rendu.

---

### D5 — Rendu : tableau HTML scrollable horizontalement

L'implémentation utilise un `<table>` (`.journey-table`) enveloppé dans un `.table-wrapper` avec `overflow-x: auto` plutôt qu'un layout flex de cartes indépendantes.

```
┌──────────┬──────────────┬────────────┬─────────────┬──────────┬───────┬──────┬────┐
│  Date    │  Étape       │  Matin     │  Après-midi │ Min/Max  │ Pluie │ Vent │ UV │
├──────────┼──────────────┼────────────┼─────────────┼──────────┼───────┼──────┼────┤
│ Mar 6/4  │ Paris        │ ☁ 14°      │ ⛅ 18°      │ 11/20°   │ 3mm  │→ 15  │ 3  │
│ Mer 7/4  │ Paris → Lyon │ 🌧 12°(Prs)│ ⛅ 17°(Lyon)│ 10/19°   │ 0mm  │↙ 22  │ 5  │
└──────────┴──────────────┴────────────┴─────────────┴──────────┴───────┴──────┴────┘
         ←── scroll horizontal si largeur insuffisante ──→
```

CSS : `.table-wrapper { overflow-x: auto }`, `.journey-table { width: 100%; min-width: 480px }`.  
Sur mobile (≤ 520px) : la colonne UV est masquée, les cellules sont compressées, le tableau reste horizontal mais plus lisible.

**Alternatives considérées :**
- Flex de cartes indépendantes → initialement prévu, mais le tableau permet une meilleure lecture comparée des données colonne par colonne (vent, UV, pluie alignés)
- Grid responsive → perd la notion de progression temporelle

---

### D6 — Style "journal de voyage" (inchangé)

*(cf. ci-dessous)*

---

### D7 — Compte à rebours jusqu'au départ

Un compte à rebours (`startCountdown`) est affiché sous l'en-tête avec la durée restante avant le premier jour du voyage (`stages[0].date`). Il se cache automatiquement dès que le voyage a commencé (`diff ≤ 0`). Affiché sous forme `Xj XXh XXm XXs`, style serif en dégradé bordeaux-terracotta.

---

### D8 — Légende de géocodage avec distances

En bas de page, `renderGeoLegend` liste chaque étape du voyage avec :
- le nom saisi dans `config.js` → le nom résolu par OWM
- les coordonnées (lat, lon)
- la distance orthodromique (Haversine) jusqu'à l'étape suivante, avec alertes couleur :
  - neutre < 100 km, ambre 100–160 km, rouge ⚠ > 160 km

Permet de détecter immédiatement un mauvais géocodage (ex: "Lyon" résolu aux États-Unis).

---

### D9 — Indicateur de vitesse de vent (seuils vélo)

La cellule Vent est colorée selon la vitesse maximale sur la journée (unité affichée : km/h après conversion depuis m/s) :
- `< 20 km/h` : neutre
- `20–29 km/h` : ambre ("gênant")
- `30–39 km/h` : orange ("difficile")
- `≥ 40 km/h` : rouge ("dangereux")

---

### D10 — Atténuation des jours passés

Les lignes dont la date est strictement antérieure à aujourd'hui reçoivent la classe `.row--past` : `opacity: 0.42` + `grayscale(0.35)`. Le hover remonte à `opacity: 0.60` pour permettre la lecture.

---

### D11 — "Mis à jour à HH:MM" : indicateur global dans l'en-tête

Contrairement à l'intention initiale (per-carte), l'indicateur de fraîcheur est unique et placé dans l'en-tête de page (`#header-updated`). Il affiche le `fetchedAt` le plus récent parmi tous les fetches de la session. L'heure est toujours celle du fetch OWM original (depuis le cache), pas l'heure courante.

---

### D12 — Bouton "Actualiser" : non implémenté (dette)

La fonction `clearWeatherCache()` est présente dans `app.js` (vide toutes les clés `weather_*` du localStorage, préserve `geocode_*`) mais aucun bouton UI ne l'appelle. La tâche 7.3 a été incorrectement cochée. Ce bouton reste à implémenter.

---

### D6 — Style "journal de voyage"

- Fond général : blanc cassé / beige (`#faf7f2`)
- Tableau : fond blanc, border-radius 10px, ombre légère, bordure gauche colorée par type sur la 1ère cellule de la ligne
  - Transit : bordeaux / terracotta (`#8b3a3a`)
  - Sur place : vert sauge (`#5c7a5e`)
  - Départ : bleu ardoise (`#4a6580`)
- Typographie : `Georgia` ou `Palatino` pour les dates (serif, "journal"), `system-ui` pour les données
- Icônes météo : images OWM (`https://openweathermap.org/img/wn/{icon}@2x.png`)
- Indicateur UV : badge coloré inline (vert→jaune→orange→rouge→violet), voir D9 pour les seuils exacts
- Direction du vent : flèche SVG rotative (pointe vers l'origine du vent)

## Risks / Trade-offs

**[R1] Limite 8 jours One Call]** → Au-delà de J+8, pas d'UV. Mitigation : afficher "UV non disponible" explicitement. Les prévisions météo à >8j sont de toute façon peu fiables.

**[R2] Géocodage des noms de villes ambigus** (ex: "Lyon" peut matcher Lyon FR ou Lyon US) → Mitigation : l'endpoint geocoding retourne le premier résultat, généralement le plus populaire. Possibilité d'ajouter un code pays dans la config (`city: "Lyon,FR"`) sans modifier la logique.

**[R3] Clé API exposée dans `config.js`** → Risque acceptable pour outil 100% personnel. Mitigation : `.gitignore` sur `config.js`, `config.example.js` committé à la place.

**[R4] CORS sur l'API OWM** → OWM autorise les appels CORS depuis le navigateur sur tous ses endpoints. Pas de problème attendu.

**[R5] Quota API (1000 appels/jour gratuits)** → Un voyage de 14 étapes = max 14 appels géocode + 14 appels météo = 28 appels. Le cache 1h ramène ça à ~24 appels/jour si on rafraîchit souvent. Très en dessous du quota.
