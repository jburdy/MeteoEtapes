## ADDED Requirements

### Requirement: Mise en page en colonnes horizontales scrollables
Le système SHALL afficher les cartes journée dans un conteneur scrollable horizontalement sur desktop, et en liste verticale sur mobile (< 640px).

#### Scenario: Affichage desktop
- **WHEN** la largeur de fenêtre est ≥ 640px
- **THEN** les cartes sont disposées en ligne, scrollables horizontalement, chaque carte faisant entre 280px et 340px de large

#### Scenario: Affichage mobile
- **WHEN** la largeur de fenêtre est < 640px
- **THEN** les cartes s'empilent verticalement en pleine largeur

### Requirement: Style "journal de voyage"
La page SHALL adopter une esthétique de journal de voyage :
- Fond général : blanc cassé / beige (`#faf7f2`)
- Cartes : fond blanc, border-radius 12px, ombre portée légère
- Bordure gauche colorée selon le type : terracotta pour transit, vert sauge pour sur-place, bleu ardoise pour départ
- Typographie : serif (Georgia/Palatino) pour les dates et titres de ville, sans-serif (system-ui) pour les données numériques
- Palette chaude et désaturée — pas de couleurs vives sauf indicateurs UV

#### Scenario: Carte transit colorée
- **WHEN** une carte de type transit est affichée
- **THEN** sa bordure gauche est de couleur terracotta/bordeaux

#### Scenario: Carte sur-place colorée
- **WHEN** une carte de type sur-place est affichée
- **THEN** sa bordure gauche est de couleur vert sauge

### Requirement: En-tête de page
La page SHALL afficher un en-tête avec :
- Le nom du voyage (`TRIP.name`)
- La période couverte (première et dernière date du voyage)
- Un bouton "Actualiser" qui vide le cache météo et recharge les données

#### Scenario: Actualisation manuelle
- **WHEN** l'utilisateur clique sur "Actualiser"
- **THEN** le cache météo (pas le cache geocode) est vidé et toutes les données sont rechargées

### Requirement: Indicateur UV coloré
Le système SHALL afficher l'index UV avec un indicateur visuel coloré selon l'échelle standard OMS :
- 0–2 : vert (faible)
- 3–5 : jaune (modéré)
- 6–7 : orange (élevé)
- 8–10 : rouge (très élevé)
- 11+ : violet (extrême)

#### Scenario: UV élevé
- **WHEN** l'UV index est 8
- **THEN** l'indicateur est rouge avec le label "Très élevé"

### Requirement: Flèche de direction du vent
Le système SHALL afficher la direction du vent sous forme d'une flèche SVG orientée dans la direction d'où vient le vent.

#### Scenario: Vent du nord
- **WHEN** `wind_deg` est 0
- **THEN** la flèche pointe vers le bas (vent venant du nord, soufflant vers le sud)
