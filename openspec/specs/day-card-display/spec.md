## ADDED Requirements

### Requirement: Ligne de tableau pour une journée transit
Pour une journée de type transit, le système SHALL afficher une ligne dans le tableau `.journey-table` avec :
- **Colonne Matin** : icône + température matin (`temp.morn`) de la **ville de départ**, avec le nom de la ville en sous-titre
- **Colonne Après-midi** : icône + température journée (`temp.day`) de la **ville d'arrivée**, avec le nom de la ville en sous-titre
- Les deux colonnes sont distinctes (pas de split intra-cellule)

#### Scenario: Rendu d'une ligne transit
- **WHEN** la journée est de type `transit`
- **THEN** la colonne Matin affiche les données de `journey.from` et la colonne Après-midi les données de `journey.to`, avec le nom de ville en sous-titre de chaque cellule

#### Scenario: Flèche de direction
- **WHEN** la ligne transit est rendue
- **THEN** la colonne Étape affiche `{from} → {to}` avec une flèche `→` colorée en bordeaux

### Requirement: Ligne de tableau pour une journée sur-place / départ
Pour une journée de type `sur-place` ou `départ`, le système SHALL afficher une ligne avec les mêmes données (`weatherData`) dans les colonnes Matin et Après-midi (températures morn et day de la même ville).

#### Scenario: Rendu d'une ligne sur-place
- **WHEN** la journée est de type `sur-place` ou `départ`
- **THEN** les deux colonnes météo affichent les données de `journey.city` (morn pour Matin, day pour Après-midi)

### Requirement: Données affichées dans le tableau
Chaque ligne du tableau SHALL contenir les colonnes suivantes :
- **Date** : jour de la semaine abrégé + date (ex: "Mar · 7 avr") en police serif
- **Étape** : nom de ville ou `A → B` avec heure de départ pour transit
- **Matin** : icône OWM + température matin + description + ville (si transit)
- **Après-midi** : icône OWM + température journée + description + ville (si transit)
- **Min/Max** : minimum global / maximum global de la journée (entre les deux villes si transit)
- **Pluie** : cumul mm + probabilité % (de la ville d'arrivée)
- **Vent** : flèche SVG + vitesse en km/h (max entre les deux villes si transit)
- **UV** : badge coloré (de la ville d'arrivée)

#### Scenario: UV non disponible (horizon > 8j)
- **WHEN** les données viennent de `day_summary` (horizon > 8 jours)
- **THEN** la cellule UV affiche le badge "UV N/A" (gris, sans indicateur coloré)

#### Scenario: Pas de pluie
- **WHEN** `rain` est 0 et `rainPop` est null ou < 0.05
- **THEN** affiche "Pas de pluie" en italique vert sauge plutôt que "0 mm"

### Requirement: Colonne Étape
La cellule Étape SHALL afficher :
- Pour transit : `{from} → {to}` avec heure de départ ("Dép. HH:MM") en sous-titre
- Pour sur-place/départ : le nom de la ville

#### Scenario: Formatage de la date en français
- **WHEN** la page est rendue
- **THEN** les dates sont affichées en français (`toLocaleDateString('fr-FR')`, jours et mois en toutes lettres)

### Requirement: État de chargement (ligne squelette)
Chaque ligne SHALL afficher un état de chargement squelette (`.skeleton-cell` avec animation pulse) pendant la récupération des données.

#### Scenario: Données en cours de chargement
- **WHEN** les données météo d'une journée sont en cours de fetch
- **THEN** la ligne affiche des cellules squelettes animées (`skeleton-pulse`)

#### Scenario: Erreur API
- **WHEN** l'appel API échoue (réseau, quota dépassé, ville introuvable, etc.)
- **THEN** la ligne affiche un message d'erreur et un bouton "Réessayer" qui relance le fetch pour cette seule journée

### Requirement: Indicateur de fraîcheur global
Le système SHALL afficher l'heure de dernière mise à jour dans l'en-tête de page (`#header-updated`), une seule fois pour l'ensemble des données.

> **Note** : La spec initiale prévoyait un indicateur par carte. L'implémentation affiche une valeur globale (le `fetchedAt` le plus récent parmi tous les fetches de la session) dans l'en-tête.

#### Scenario: Données fraîches
- **WHEN** les fetches API sont terminés
- **THEN** l'en-tête affiche "Mis à jour à HH:MM" avec l'heure du fetch OWM le plus récent

#### Scenario: Données depuis le cache
- **WHEN** les données viennent du cache localStorage
- **THEN** l'en-tête affiche l'heure de fetch originale (pas l'heure courante)
