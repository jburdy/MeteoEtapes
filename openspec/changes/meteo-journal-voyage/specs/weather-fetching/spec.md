## ADDED Requirements

### Requirement: Géocodage des villes
Le système SHALL convertir chaque nom de ville en coordonnées (lat, lon) via l'API OWM Geocoding avant de récupérer la météo.

#### Scenario: Géocodage réussi
- **WHEN** le nom de ville est reconnu par l'API OWM
- **THEN** le système obtient lat/lon et procède à la récupération météo

#### Scenario: Ville non trouvée
- **WHEN** l'API géocodage retourne un tableau vide
- **THEN** la carte affiche "Ville introuvable : {city}" et les autres cartes continuent de se charger

### Requirement: Sélection de l'endpoint selon l'horizon
Le système SHALL utiliser l'endpoint approprié selon le nombre de jours séparant aujourd'hui de la date de la journée :
- Horizon ≤ 8 jours : `GET /data/3.0/onecall` avec `exclude=current,minutely,hourly,alerts`, `units=metric`
- Horizon > 8 jours : `GET /data/3.0/onecall/day_summary` avec `units=metric`

#### Scenario: Journée dans les 8 prochains jours
- **WHEN** la date de la journée est à J+0 à J+7 par rapport à aujourd'hui
- **THEN** le système utilise l'endpoint `onecall` et extrait depuis `daily[]` le jour correspondant

#### Scenario: Journée au-delà de J+8
- **WHEN** la date de la journée est à J+9 ou plus
- **THEN** le système utilise `day_summary` et n'affiche pas l'UV (données non disponibles)

### Requirement: Données extraites par endpoint

Pour `onecall` daily, le système SHALL extraire :
- `temp.morn`, `temp.day`, `temp.min`, `temp.max`
- `rain` (mm, total journée), absent si 0
- `wind_speed` (m/s, max journée), `wind_deg`
- `uvi` (index max)
- `weather[0].icon`, `weather[0].description`
- `pop` (probabilité de précipitation, 0–1)

Pour `day_summary`, le système SHALL extraire :
- `temperature.morning`, `temperature.afternoon`, `temperature.min`, `temperature.max`
- `precipitation.total` (mm)
- `wind.max.speed` (m/s), `wind.max.direction` (= `raw.wind.max.direction`)
- UV : non disponible

### Requirement: Conversion des unités de vent
Le système SHALL convertir la vitesse du vent de m/s (format OWM) en km/h pour l'affichage (`Math.round(wind_speed * 3.6)`). Cette conversion s'applique aux deux endpoints (`onecall` et `day_summary`).

#### Scenario: Champ rain absent dans onecall
- **WHEN** le champ `daily[i].rain` est absent (pas de précipitation)
- **THEN** le système affiche `0 mm`

### Requirement: Appels API uniquement pour les villes nécessaires
Le système SHALL dédupliquer les villes avant de faire les appels API — une seule requête météo par ville unique dans le voyage.

#### Scenario: Ville présente plusieurs fois dans le voyage
- **WHEN** la même ville apparaît dans plusieurs étapes
- **THEN** un seul appel API est effectué pour cette ville (les données sont réutilisées depuis le cache)
