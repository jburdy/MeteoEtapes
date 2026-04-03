## ADDED Requirements

### Requirement: Carte de journée transit
Pour une journée de type transit, le système SHALL afficher une carte divisée en deux blocs horizontaux :
- **Bloc matin** (gauche) : ville de départ, météo matin (`temp.morn`, vent, pluie matin si dispo)
- **Bloc après-midi** (droite) : ville d'arrivée, météo journée (`temp.day`, vent, pluie, UV)

#### Scenario: Rendu d'une carte transit
- **WHEN** la journée est de type `transit`
- **THEN** la carte affiche deux colonnes avec les labels "Matin · {Ville départ}" et "Après-midi · {Ville arrivée}"

#### Scenario: Flèche de direction
- **WHEN** la carte transit est rendue
- **THEN** une flèche "→" ou un séparateur visuel sépare les deux blocs

### Requirement: Carte de journée sur place / départ
Pour une journée de type `sur-place` ou `départ`, le système SHALL afficher une carte à un seul bloc couvrant la journée complète, avec les données daily de la ville.

#### Scenario: Rendu d'une carte sur place
- **WHEN** la journée est de type `sur-place` ou `départ`
- **THEN** la carte affiche un seul bloc météo avec toutes les données journalières

### Requirement: Données affichées dans chaque bloc météo
Chaque bloc météo SHALL afficher :
- Icône météo OWM (`img/wn/{icon}@2x.png`)
- Description météo (ex: "Pluie modérée")
- Température principale (morn pour bloc matin, day pour bloc après-midi)
- Température min/max (sur la carte complète, pas dans chaque bloc)
- Pluie : total en mm + probabilité (%)
- Vent : vitesse en km/h + direction (flèche SVG rotative)
- UV : index avec indicateur coloré (vert/jaune/orange/rouge/violet)

#### Scenario: UV non disponible (horizon > 8j)
- **WHEN** les données viennent de `day_summary` (horizon > 8 jours)
- **THEN** la zone UV affiche "UV N/A" sans indicateur coloré

#### Scenario: Pas de pluie
- **WHEN** `rain` est absent ou 0 et `pop` < 0.05
- **THEN** affiche "Pas de pluie" plutôt que "0 mm · 0%"

### Requirement: En-tête de carte
Chaque carte SHALL afficher en en-tête :
- Jour de la semaine + date complète (ex: "Mardi 7 avril 2026")
- Pour transit : "Paris → Lyon"
- Pour sur-place : "Paris"
- Badge de type : "Transit" / "Étape" / "Départ"

#### Scenario: Formatage de la date en français
- **WHEN** la page est rendue
- **THEN** les dates sont affichées en français (jours et mois en toutes lettres)

### Requirement: État de chargement
Chaque carte SHALL afficher un état de chargement pendant la récupération des données.

#### Scenario: Données en cours de chargement
- **WHEN** les données météo sont en cours de fetch
- **THEN** la carte affiche un squelette ou un indicateur de chargement

#### Scenario: Erreur API
- **WHEN** l'appel API échoue (réseau, quota dépassé, etc.)
- **THEN** la carte affiche un message d'erreur et un bouton "Réessayer"
