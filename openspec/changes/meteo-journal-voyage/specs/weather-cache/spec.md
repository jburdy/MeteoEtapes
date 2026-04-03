## ADDED Requirements

### Requirement: Cache des coordonnées géographiques
Le système SHALL mettre en cache les coordonnées (lat, lon) de chaque ville dans localStorage avec une durée de vie illimitée.

#### Scenario: Ville déjà géocodée
- **WHEN** la ville est présente dans le cache geocode
- **THEN** aucun appel à l'API Geocoding n'est effectué

#### Scenario: Nouvelle ville
- **WHEN** la ville n'est pas dans le cache
- **THEN** le système appelle l'API Geocoding, stocke le résultat et procède

### Requirement: Cache des données météo
Le système SHALL mettre en cache les réponses météo dans localStorage, identifiées par `weather_{lat}_{lon}_{YYYY-MM-DD}`, avec une invalidation après 1 heure.

#### Scenario: Cache valide
- **WHEN** des données météo sont en cache et ont moins d'une heure
- **THEN** le système utilise les données en cache sans appel API

#### Scenario: Cache expiré
- **WHEN** des données météo sont en cache mais ont plus d'une heure
- **THEN** le système effectue un nouvel appel API et met à jour le cache

#### Scenario: Pas de cache
- **WHEN** aucune donnée n'est en cache pour cette ville/date
- **THEN** le système effectue un appel API et stocke la réponse avec un timestamp `fetchedAt`

### Requirement: Indicateur de fraîcheur
Le système SHALL afficher l'heure de dernière mise à jour des données sur chaque carte.

#### Scenario: Données fraîches
- **WHEN** les données ont été récupérées il y a moins d'une heure
- **THEN** la carte affiche "Mis à jour à HH:MM"

#### Scenario: Données depuis le cache
- **WHEN** les données viennent du cache
- **THEN** la carte affiche l'heure de fetch originale (pas l'heure actuelle)
