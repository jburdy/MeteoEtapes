## ADDED Requirements

### Requirement: Mise en page en tableau scrollable
Le système SHALL afficher les journées dans un tableau HTML (`.journey-table`) enveloppé dans un conteneur `.table-wrapper` scrollable horizontalement. Cette approche (table vs flex de cartes indépendantes) a été retenue pour permettre la lecture comparée des colonnes (vent, UV, pluie) entre les jours.

#### Scenario: Affichage desktop
- **WHEN** la largeur de fenêtre est ≥ 521px
- **THEN** le tableau est affiché avec toutes ses colonnes (Date, Étape, Matin, Après-midi, Min/Max, Pluie, Vent, UV), scrollable horizontalement si la fenêtre est trop étroite

#### Scenario: Affichage mobile (≤ 520px)
- **WHEN** la largeur de fenêtre est ≤ 520px
- **THEN** la colonne UV est masquée (`display: none`), les cellules sont compressées, les icônes météo réduites à 28px, les descriptions météo masquées — le tableau reste scrollable horizontalement

### Requirement: Style "journal de voyage"
La page SHALL adopter une esthétique de journal de voyage :
- Fond général : blanc cassé / beige (`#faf7f2`)
- Tableau : fond blanc, border-radius 10px, ombre portée légère
- Bordure gauche colorée sur la 1ère cellule de la ligne selon le type :
  - Transit : bordeaux (`#8b3a3a`)
  - Sur-place : vert sauge (`#5c7a5e`)
  - Départ : bleu ardoise (`#4a6580`)
- Typographie : serif (Georgia/Palatino) pour les dates et noms de ville, sans-serif (system-ui) pour les données numériques
- Palette chaude et désaturée — pas de couleurs vives sauf indicateurs UV et vent

#### Scenario: Ligne transit colorée
- **WHEN** une ligne de type transit est affichée
- **THEN** la bordure gauche de la 1ère cellule est de couleur bordeaux

#### Scenario: Ligne sur-place colorée
- **WHEN** une ligne de type sur-place est affichée
- **THEN** la bordure gauche de la 1ère cellule est de couleur vert sauge

### Requirement: En-tête de page
La page SHALL afficher un en-tête avec :
- Le nom du voyage (`TRIP.name`)
- La période couverte (première et dernière date du voyage, en français)
- Un indicateur de mise à jour globale `#header-updated` ("Mis à jour à HH:MM")

> **Note (dette)** : Un bouton "Actualiser" est prévu (fonction `clearWeatherCache()` implémentée) mais l'élément UI n'est pas encore ajouté à l'en-tête. À implémenter.

#### Scenario: Actualisation manuelle (à implémenter)
- **WHEN** l'utilisateur clique sur "Actualiser"
- **THEN** le cache météo (pas le cache geocode) est vidé et toutes les données sont rechargées

### Requirement: Compte à rebours avant le départ
La page SHALL afficher un compte à rebours jusqu'au premier jour du voyage sous l'en-tête principal.

#### Scenario: Avant le départ
- **WHEN** la date du premier stage est dans le futur
- **THEN** le compte à rebours affiche "Départ dans Xj XXh XXm XXs", mis à jour chaque seconde

#### Scenario: Voyage commencé
- **WHEN** la date du premier stage est aujourd'hui ou dans le passé
- **THEN** le compte à rebours est masqué (`display: none`)

### Requirement: Indicateur UV coloré
Le système SHALL afficher l'index UV avec un badge coloré selon l'échelle standard OMS :
- 0–2 : vert (faible)
- 3–5 : jaune (modéré)
- 6 : orange (élevé)
- 7–10 : rouge (très élevé)
- 11+ : violet (extrême)

> **Note** : La spec initiale indiquait 6–7 = orange et 8–10 = rouge. L'implémentation utilise le seuil 6 = orange et 7–10 = rouge (UV 7 classé "très élevé"), ce qui est cohérent avec les recommandations OMS.

#### Scenario: UV élevé
- **WHEN** l'UV index est 7 ou plus
- **THEN** l'indicateur est rouge avec le label "Très élevé"

#### Scenario: UV modéré
- **WHEN** l'UV index est 6
- **THEN** l'indicateur est orange avec le label "Élevé"

### Requirement: Indicateur de vitesse de vent
Le système SHALL colorier la cellule Vent selon l'intensité pour un usage à vélo :
- `< 20 km/h` : couleur neutre
- `20–29 km/h` : ambre ("gênant")
- `30–39 km/h` : orange foncé ("difficile")
- `≥ 40 km/h` : rouge ("dangereux")

#### Scenario: Vent fort
- **WHEN** la vitesse de vent maximale est ≥ 40 km/h
- **THEN** la cellule vent est affichée en rouge gras

### Requirement: Flèche de direction du vent
Le système SHALL afficher la direction du vent sous forme d'une flèche SVG orientée dans la direction d'où vient le vent.

#### Scenario: Vent du nord
- **WHEN** `wind_deg` est 0
- **THEN** la flèche pointe vers le bas (vent venant du nord, soufflant vers le sud)

### Requirement: Atténuation des jours passés
Les lignes dont la date est strictement antérieure à aujourd'hui SHALL être visuellement atténuées.

#### Scenario: Jour passé
- **WHEN** la date d'une ligne est strictement avant aujourd'hui
- **THEN** la ligne est affichée avec `opacity: 0.42` et un léger filtre grayscale

### Requirement: Légende de géocodage
Le système SHALL afficher en bas de page une légende listant chaque étape avec les coordonnées résolues par OWM et la distance orthodromique jusqu'à l'étape suivante.

#### Scenario: Mauvais géocodage détectable
- **WHEN** la distance entre deux étapes consécutives dépasse 160 km
- **THEN** la distance est affichée en rouge avec un symbole ⚠

### Requirement: Légende des colonnes
Le système SHALL afficher sous le tableau une légende explicative de chaque colonne (Matin, Après-midi, Min/Max, Pluie, Vent, UV, couleur de bordure).
