## 1. Structure du projet

- [ ] 1.1 Créer `index.html` avec la structure de base (head, body, liens vers style.css et app.js)
- [ ] 1.2 Créer `config.example.js` avec une structure de voyage fictive commentée (sans clé API)
- [ ] 1.3 Créer `config.js` depuis `config.example.js` avec la vraie clé API et un premier voyage de test
- [ ] 1.4 Ajouter `config.js` au `.gitignore`

## 2. Style de base (journal de voyage)

- [ ] 2.1 Créer `style.css` avec les variables CSS (couleurs, typographies, espacements)
- [ ] 2.2 Styler le fond de page et l'en-tête (nom du voyage, période, bouton Actualiser)
- [ ] 2.3 Styler le conteneur de cartes (flex, scroll horizontal desktop, vertical mobile)
- [ ] 2.4 Styler la structure d'une carte (border-radius, ombre, bordure gauche colorée par type)
- [ ] 2.5 Styler le split matin/après-midi sur les cartes transit
- [ ] 2.6 Styler les états de chargement (squelette) et d'erreur

## 3. Logique de configuration et dérivation des journées

- [ ] 3.1 Dans `app.js`, écrire `validateConfig(trip)` — vérifie la présence de `apiKey` et `stages`, affiche une erreur si absent
- [ ] 3.2 Écrire `deriveJourneys(stages)` — retourne un tableau d'objets `Journey` (type, date, from, to, departureTime)
- [ ] 3.3 Tester `deriveJourneys` manuellement dans la console avec un voyage fictif (départ, transit, sur-place)

## 4. Géocodage et cache

- [ ] 4.1 Écrire `geocodeCity(cityName, apiKey)` — appel API OWM Geocoding, retourne `{lat, lon}`
- [ ] 4.2 Écrire `getCachedGeocode(cityName)` / `setCachedGeocode(cityName, coords)` — cache localStorage sans expiration
- [ ] 4.3 Écrire `getWeatherCache(lat, lon, date)` / `setWeatherCache(lat, lon, date, data)` — cache 1h avec `fetchedAt`
- [ ] 4.4 Écrire `isCacheValid(entry)` — retourne true si `fetchedAt` < 1h

## 5. Récupération des données météo

- [ ] 5.1 Écrire `fetchOnecall(lat, lon, apiKey)` — appel `/data/3.0/onecall`, retourne le tableau `daily`
- [ ] 5.2 Écrire `fetchDaySummary(lat, lon, date, apiKey)` — appel `/data/3.0/onecall/day_summary`, retourne les données normalisées
- [ ] 5.3 Écrire `getWeatherForCity(cityName, date, apiKey)` — orchestre geocode + cache + fetch selon l'horizon (≤8j ou >8j)
- [ ] 5.4 Écrire `normalizeWeatherData(raw, source)` — transforme les données brutes (onecall ou day_summary) en un objet uniforme `{tempMorn, tempDay, tempMin, tempMax, rain, rainPop, windSpeed, windDeg, uvi, icon, description, fetchedAt}`
- [ ] 5.5 Vérifier la déduplification : ne fetch qu'une fois par ville unique même si présente plusieurs fois dans le voyage

## 6. Rendu des cartes

- [ ] 6.1 Écrire `renderHeader(trip)` — affiche nom du voyage, période, bouton Actualiser
- [ ] 6.2 Écrire `renderCardSkeleton(journey)` — insère une carte en état de chargement
- [ ] 6.3 Écrire `renderCardOnPlace(journey, weatherData)` — carte sur-place/départ (un seul bloc météo)
- [ ] 6.4 Écrire `renderCardTransit(journey, morningData, afternoonData)` — carte transit (deux blocs)
- [ ] 6.5 Écrire `renderWeatherBlock(data, label, city)` — bloc météo réutilisable (icône, temp, pluie, vent, UV)
- [ ] 6.6 Écrire `renderWindArrow(deg)` — retourne un SVG de flèche orientée selon `wind_deg`
- [ ] 6.7 Écrire `renderUVBadge(uvi)` — retourne un badge coloré selon l'échelle OMS (vert/jaune/orange/rouge/violet)
- [ ] 6.8 Gérer l'affichage "UV N/A" quand les données viennent de `day_summary`
- [ ] 6.9 Gérer l'affichage "Pas de pluie" quand `rain` = 0 et `pop` < 0.05

## 7. Orchestration principale

- [ ] 7.1 Écrire la fonction `init()` — point d'entrée : valide config, dérive journées, rend squelettes, lance les fetches en parallèle
- [ ] 7.2 Pour chaque journée, remplacer le squelette par la carte rendue dès que les données arrivent
- [ ] 7.3 Brancher le bouton "Actualiser" — vide le cache météo (pas le geocache) et rappelle `init()`
- [ ] 7.4 Afficher l'heure de mise à jour ("Mis à jour à HH:MM") sur chaque carte
- [ ] 7.5 Afficher un message d'erreur et un bouton "Réessayer" si un fetch échoue

## 8. Polish et vérifications finales

- [ ] 8.1 Vérifier le rendu sur mobile (< 640px) — cartes en liste verticale pleine largeur
- [ ] 8.2 Vérifier que les dates et jours sont bien en français (utiliser `toLocaleDateString('fr-FR')`)
- [ ] 8.3 Vérifier le comportement avec une ville présente deux fois dans le voyage
- [ ] 8.4 Vérifier le comportement quand la date d'une étape est > J+8 (day_summary, UV N/A)
- [ ] 8.5 Vérifier le comportement sans connexion (données en cache affichées, erreur sur les cartes non cachées)
