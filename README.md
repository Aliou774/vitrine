# Vitrine — Documents, CV & Certifications

Application **Angular 21 + AngularFire (Firestore, Auth)** — forfait Firebase gratuit (Spark).

| Espace | Contenu | Accès |
|---|---|---|
| **Coffre privé** | bulletins, nationalité, extrait de naissance, CNI, passeport… | administrateur seul |
| **Vitrine** | diplômes, certificats, attestations, recommandations | lien de partage (QR) ou ticket validé |
| **Galerie** | dossiers par événement (formations, soutenances, JOJ, forums…) : photos et vidéos ≤ 20 Mo | dossiers publics : lien de partage ou ticket ; privés : admin seul |
| **Mes CV** | un CV par cible (ARTP, génie civil, développeur…), 10 modèles, 8 couleurs | publié via un lien de partage |

## Parcours

**Recruteur avec le QR code du CV (recommandé)** — il scanne le QR → il voit immédiatement le CV
(téléchargeable en PDF) et les diplômes/attestations, **sans aucune démarche**. Chaque lien est rattaché
à un CV, peut expirer (30 j, 3 mois, 1 an, sans limite) et se désactive en un clic. Le coffre privé n'est jamais accessible.

**Visiteur sans QR** — *Demander un ticket de visite* → l'admin reçoit une alerte e-mail (Firebase),
valide sur le site, le visiteur reçoit son lien personnel.

**Administrateur** — e-mail + mot de passe → **code secret** (2e étape). À la première connexion, l'app
fait créer le code et affiche une **clé de secours** à conserver.

## 1. Installation

```bash
npm install          # Node 22.12 ou plus
npm start            # http://localhost:4200
```

## 2. Console Firebase (projet `appdoc-9178e`)

- **Authentication → Méthodes de connexion** : *E-mail/Mot de passe* activé + *Lien envoyé par e-mail*
  (sert aux alertes) ; *Anonyme* activé (visiteurs).
- **Authentication → Paramètres → Domaines autorisés** : `localhost` + votre domaine `.vercel.app`.
- **Paramètres du projet → Nom public** : `Vitrine`.
- **Firestore → users/{votre uid}** : `role` = `admin`.

## 3. Règles de sécurité (à redéployer à chaque mise à jour)

```bash
firebase deploy --only firestore:rules
```

- **Code secret imposé côté serveur** : seul le haché PBKDF2 (150 000 itérations, sel unique) est stocké,
  dans `codes/` (illisible). Les règles n'accordent les droits d'administration qu'à une session
  déverrouillée par le bon code (même connexion, 12 h max). Un mot de passe seul ne donne accès à rien.
- Coffre privé : admin seul. Vitrine et CV : admin, ou session reliée à un lien actif / ticket valide
  (la liaison exige la clé secrète du lien).

## 4. Récupération du compte (page *Mot de passe oublié ?*)

| Situation | Solution |
|---|---|
| Mot de passe oublié | e-mail de réinitialisation Firebase ; le code secret reste inchangé |
| Code secret oublié | écran du code → *Code secret oublié ?* → clé de secours + nouveau code |
| Code et clé perdus | console Firestore : supprimer `codes/{uid}` et `codeSalts/{uid}`, puis se reconnecter |

## 5. CV

*Mes CV → Nouveau CV* : étiquette (cible), puis l'éditeur : identité et photo (recadrée et compressée
automatiquement), coordonnées, profil, expériences, formations, compétences (niveau 1 à 5), langues,
certifications, projets, centres d'intérêt. Onglet *Modèle & couleurs* : 10 modèles (Dakar, Classique,
Moderne, Minimal, Chronologie, Exécutif, Tech, Élégant, Compact, Créatif) × 8 couleurs.
Enregistrement automatique ; **Télécharger en PDF** (choisir « Enregistrer au format PDF », sans marges).
*Dupliquer* crée une variante pour une autre cible.

## 6. Galerie

*Galerie → Nouveau dossier* (titre, date, lieu, description, public/privé), puis glisser-déposer de
plusieurs photos et vidéos à la fois. Les photos sont redimensionnées (1600 px) et compressées dans le
navigateur ; les vidéos (MP4 conseillé, 20 Mo max) sont envoyées telles quelles, découpées en morceaux.
Légendes, ordre, couverture, suppression. Les recruteurs voient les dossiers publics dans l'onglet
*Galerie* de la page du QR code, avec une visionneuse plein écran.

## 7. Mise en ligne (GitHub + Vercel)

Poussez le dossier sur GitHub, importez-le sur Vercel (`vercel.json` règle tout), ajoutez le domaine aux
domaines autorisés Firebase. Créez ensuite vos liens dans *Partage & QR* **depuis le site en ligne** :
le QR code encode l'adresse du site affiché.

## Limites de l'offre gratuite

- E-mails Firebase (alertes + liens visiteurs) : 5 par jour, texte non personnalisable.
- Firestore : 1 Gio (PDF + photos + vidéos ; une photo ≈ 200–400 Ko, une vidéo ≤ 20 Mo), 50 000 lectures / 20 000 écritures par jour. PDF : 15 Mo max.
- Pas de limitation serveur du nombre d'essais du code secret : choisissez 8 caractères ou plus.

## Modèle Firestore

- `users/{uid}` : `role ('admin')` · `codeSalts/{uid}` : `salt` · `codes/{uid}` : `hash, recoveryHash` · `unlock/{uid}` : `proof, authTime, at`
- `documents/{id}` + `documents/{id}/chunks/{n}` (PDF en morceaux de 900 Ko)
- `albums/{id}` : `title, date, place, description, visibility, coverThumb, photoCount, videoCount`
- `media/{id}` : `albumId, kind, public, caption, order, thumb, size, chunkCount` + `media/{id}/chunks/{n}`
- `cvs/{id}` : `label, template, accent, photo, data`
- `shares/{id}` : `label, cvId, key, active, expiresAt`
- `tickets/{id}` : `uid, displayName, email, organization, reason, key, status, expiresAt`
- `access/{uid}` : `kind ('ticket' | 'share'), ref, key, claimedAt` — cumul des accès
