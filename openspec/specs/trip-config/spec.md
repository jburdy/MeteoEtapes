## ADDED Requirements

### Requirement: Fichier de configuration du voyage
Le système SHALL lire la configuration du voyage depuis un fichier `config.js` chargé dans `index.html`. Ce fichier expose une variable globale `TRIP`.

#### Scenario: Structure minimale valide
- **WHEN** `config.js` définit `TRIP` avec `apiKey` et au moins un élément dans `stages`
- **THEN** la page charge et affiche les cartes sans erreur

#### Scenario: Champ departureTime absent
- **WHEN** une étape ne définit pas `departureTime`
- **THEN** le système utilise `TRIP.defaultDepartureTime` (défaut : `"09:00"`)

#### Scenario: config.js manquant
- **WHEN** `config.js` n'est pas trouvé ou `TRIP` n'est pas défini
- **THEN** la page affiche un message d'erreur explicite invitant à copier `config.example.js`

### Requirement: Fichier exemple commité
Le repo SHALL contenir un fichier `config.example.js` avec une structure complète mais sans clé API réelle, pouvant servir de point de départ.

#### Scenario: Utilisation du fichier exemple
- **WHEN** l'utilisateur copie `config.example.js` en `config.js` et renseigne sa clé API et ses étapes
- **THEN** la page fonctionne correctement

### Requirement: Structure d'une étape
Chaque élément de `TRIP.stages` SHALL contenir :
- `date` : chaîne `YYYY-MM-DD` (obligatoire)
- `city` : nom de ville (obligatoire), peut inclure un code pays (`"Lyon,FR"`)
- `departureTime` : heure de départ `HH:MM` (optionnel)

#### Scenario: Date invalide
- **WHEN** une étape contient une date au format incorrect
- **THEN** la page affiche un avertissement pour cette étape et continue avec les autres
