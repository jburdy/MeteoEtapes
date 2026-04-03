## 1. Structure du projet

- [x] 1.1 Créer `index.html` avec la structure de base (head, body, liens vers style.css et app.js)
- [x] 1.2 Créer `config.example.js` avec une structure de voyage fictive commentée (sans clé API)
- [x] 1.3 Créer `config.js` depuis `config.example.js` avec la vraie clé API et un premier voyage de test
- [x] 1.4 Ajouter `config.js` au `.gitignore`

## 2. Style de base (journal de voyage)

- [x] 2.1 Créer `style.css` avec les variables CSS (couleurs, typographies, espacements)
- [x] 2.2 Styler le fond de page et l'en-tête (nom du voyage, période, bouton Actualiser)
- [x] 2.3 Styler le conteneur de cartes (flex, scroll horizontal desktop, vertical mobile)
- [x] 2.4 Styler la structure d'une carte (border-radius, ombre, bordure gauche colorée par type)
- [x] 2.5 Styler le split matin/après-midi sur les cartes transit
- [x] 2.6 Styler les états de chargement (squelette) et d'erreur

## 3. Logique de configuration et dérivation des journées

- [x] 3.1 Dans `app.js`, écrire `validateConfig(trip)` — vérifie la présence de `apiKey` et `stages`, affiche une erreur si absent
- [x] 3.2 Écrire `deriveJourneys(stages)` — retourne un tableau d'objets `Journey` (type, date, from, to, departureTime)
- [x] 3.3 Tester `deriveJourneys` manuellement dans la console avec un voyage fictif (départ, transit, sur-place)

## 4. Géocodage et cache

- [x] 4.1 Écrire `geocodeCity(cityName, apiKey)` — appel API OWM Geocoding, retourne `{lat, lon}`
- [x] 4.2 Écrire `getCachedGeocode(cityName)` / `setCachedGeocode(cityName, coords)` — cache localStorage sans expiration
- [x] 4.3 Écrire `getWeatherCache(lat, lon, date)` / `setWeatherCache(lat, lon, date, data)` — cache 1h avec `fetchedAt`
- [x] 4.4 Écrire `isCacheValid(entry)` — retourne true si `fetchedAt` < 1h

## 5. Récupération des données météo

- [x] 5.1 Écrire `fetchOnecall(lat, lon, apiKey)` — appel `/data/3.0/onecall`, retourne le tableau `daily`
- [x] 5.2 Écrire `fetchDaySummary(lat, lon, date, apiKey)` — appel `/data/3.0/onecall/day_summary`, retourne les données normalisées
- [x] 5.3 Écrire `getWeatherForCity(cityName, date, apiKey)` — orchestre geocode + cache + fetch selon l'horizon (≤8j ou >8j)
- [x] 5.4 Écrire `normalizeWeatherData(raw, source)` — transforme les données brutes (onecall ou day_summary) en un objet uniforme `{tempMorn, tempDay, tempMin, tempMax, rain, rainPop, windSpeed, windDeg, uvi, icon, description, fetchedAt}`
- [x] 5.5 Vérifier la déduplification : ne fetch qu'une fois par ville unique même si présente plusieurs fois dans le voyage

## 6. Rendu des cartes

- [x] 6.1 Écrire `renderHeader(trip)` — affiche nom du voyage, période, bouton Actualiser
- [x] 6.2 Écrire `renderCardSkeleton(journey)` — insère une carte en état de chargement
- [x] 6.3 Écrire `renderCardOnPlace(journey, weatherData)` — carte sur-place/départ (un seul bloc météo)
- [x] 6.4 Écrire `renderCardTransit(journey, morningData, afternoonData)` — carte transit (deux blocs)
- [x] 6.5 Écrire `renderWeatherBlock(data, label, city)` — bloc météo réutilisable (icône, temp, pluie, vent, UV)
- [x] 6.6 Écrire `renderWindArrow(deg)` — retourne un SVG de flèche orientée selon `wind_deg`
- [x] 6.7 Écrire `renderUVBadge(uvi)` — retourne un badge coloré selon l'échelle OMS (vert/jaune/orange/rouge/violet)
- [x] 6.8 Gérer l'affichage "UV N/A" quand les données viennent de `day_summary`
- [x] 6.9 Gérer l'affichage "Pas de pluie" quand `rain` = 0 et `pop` < 0.05

## 7. Orchestration principale

- [x] 7.1 Écrire la fonction `init()` — point d'entrée : valide config, dérive journées, rend squelettes, lance les fetches en parallèle
- [x] 7.2 Pour chaque journée, remplacer le squelette par la carte rendue dès que les données arrivent
- [ ] 7.3 Ajouter le bouton "Actualiser" dans l'en-tête et le brancher sur `clearWeatherCache()` + `init()` — ⚠️ `clearWeatherCache()` est implémentée mais le bouton UI est absent (tâche mal cochée)
- [x] 7.4 Afficher l'heure de mise à jour ("Mis à jour à HH:MM") sur chaque carte
- [x] 7.5 Afficher un message d'erreur et un bouton "Réessayer" si un fetch échoue

## 8. Polish et vérifications finales

- [x] 8.1 Vérifier le rendu sur mobile (< 640px) — cartes en liste verticale pleine largeur
- [x] 8.2 Vérifier que les dates et jours sont bien en français (utiliser `toLocaleDateString('fr-FR')`)
- [x] 8.3 Vérifier le comportement avec une ville présente deux fois dans le voyage
- [x] 8.4 Vérifier le comportement quand la date d'une étape est > J+8 (day_summary, UV N/A)
- [x] 8.5 Vérifier le comportement sans connexion (données en cache affichées, erreur sur les cartes non cachées)
