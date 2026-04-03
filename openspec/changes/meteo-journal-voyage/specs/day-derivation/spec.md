## ADDED Requirements

### Requirement: Dérivation du type de journée
Le système SHALL dériver automatiquement le type de chaque journée à partir de la liste ordonnée des étapes :
- Première étape → `JournéeDépart` (assimilée à "sur place")
- Étape[i].city === Étape[i-1].city → `JournéeSurPlace`
- Étape[i].city !== Étape[i-1].city → `JournéeTransit`

#### Scenario: Premier jour
- **WHEN** il n'y a pas d'étape précédente
- **THEN** la journée est de type `départ` avec une seule ville affichée

#### Scenario: Même ville deux jours consécutifs
- **WHEN** stage[i].city === stage[i-1].city
- **THEN** la journée est de type `sur-place` et affiche une seule ville

#### Scenario: Villes différentes
- **WHEN** stage[i].city !== stage[i-1].city
- **THEN** la journée est de type `transit` avec ville de départ (matin) et ville d'arrivée (après-midi)

### Requirement: Fenêtre temporelle de la journée
Pour une journée de transit, le système SHALL définir deux fenêtres :
- **Matin** (départ) : de `departureTime` jusqu'à midi. Météo de la ville de départ.
- **Après-midi** (arrivée) : de midi jusqu'à 18h. Météo de la ville d'arrivée.

#### Scenario: Heure de départ par défaut
- **WHEN** aucune `departureTime` n'est spécifiée pour l'étape
- **THEN** le système utilise `TRIP.defaultDepartureTime` ("09:00" si non défini)

#### Scenario: Transit avec heure personnalisée
- **WHEN** une étape a `departureTime: "07:00"`
- **THEN** la carte affiche "Départ 07h00" dans le bloc matin

### Requirement: Ordre des cartes
Les cartes SHALL être affichées dans l'ordre chronologique des étapes.

#### Scenario: Affichage séquentiel
- **WHEN** le voyage a N étapes
- **THEN** N cartes sont affichées, ordonnées par date croissante
