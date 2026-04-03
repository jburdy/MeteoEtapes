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

### D5 — Rendu : colonnes scrollables horizontalement

```
┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
│  6 avr   │  │  7 avr   │  │  8 avr   │  │  9 avr   │
│  Paris   │  │ Paris→   │  │  Lyon    │  │Lyon→     │
│ (départ) │  │   Lyon   │  │ (repos)  │  │ Marseille│
└──────────┘  └──────────┘  └──────────┘  └──────────┘
     ←──────────────── scroll horizontal ──────────────→
```

CSS : `display: flex; overflow-x: auto; gap: 1rem` sur le conteneur.  
Chaque carte : `min-width: 280px; max-width: 320px`.  
Sur mobile : une carte = pleine largeur, scroll vertical.

**Alternatives considérées :**
- Liste verticale → moins de sens pour une "timeline"
- Grid responsive → perd la notion de progression temporelle

---

### D6 — Style "journal de voyage"

- Fond général : blanc cassé / beige (`#faf7f2`)
- Cartes : fond blanc, bord-radius 12px, ombre légère, bordure gauche colorée par type de journée
  - Transit : bordeaux / terracotta
  - Sur place : vert sauge
  - Départ : bleu ardoise
- Typographie : `Georgia` ou `Palatino` pour les dates (serif, "journal"), `system-ui` pour les données
- Icônes météo : images OWM (`https://openweathermap.org/img/wn/{icon}@2x.png`)
- Indicateur UV : barre colorée (vert→jaune→orange→rouge→violet)
- Direction du vent : flèche SVG rotative

## Risks / Trade-offs

**[R1] Limite 8 jours One Call]** → Au-delà de J+8, pas d'UV. Mitigation : afficher "UV non disponible" explicitement. Les prévisions météo à >8j sont de toute façon peu fiables.

**[R2] Géocodage des noms de villes ambigus** (ex: "Lyon" peut matcher Lyon FR ou Lyon US) → Mitigation : l'endpoint geocoding retourne le premier résultat, généralement le plus populaire. Possibilité d'ajouter un code pays dans la config (`city: "Lyon,FR"`) sans modifier la logique.

**[R3] Clé API exposée dans `config.js`** → Risque acceptable pour outil 100% personnel. Mitigation : `.gitignore` sur `config.js`, `config.example.js` committé à la place.

**[R4] CORS sur l'API OWM** → OWM autorise les appels CORS depuis le navigateur sur tous ses endpoints. Pas de problème attendu.

**[R5] Quota API (1000 appels/jour gratuits)** → Un voyage de 14 étapes = max 14 appels géocode + 14 appels météo = 28 appels. Le cache 1h ramène ça à ~24 appels/jour si on rafraîchit souvent. Très en dessous du quota.
