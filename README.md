# Bubble Péteur

## Lancer le jeu

```bash
npm install
npm run dev
```

## Version de production

```bash
npm run build
npm run preview
```

Le jeu compilé se trouve dans `dist/`.

## Commandes

- Sur mobile : glisse le doigt pour viser, lâche pour tirer (lâcher sous le canon annule le tir)
- Viser : souris, ← → ou Q / D
- Tirer : clic gauche, Espace ou ↑
- Rejouer : clic ou Espace en fin de partie

Sur téléphone en portrait, le plateau passe en 11 colonnes et s'allonge pour remplir l'écran ; à l'horizontale ou sur ordinateur, on garde le plateau d'origine.

## Mettre ses propres têtes

Par défaut les boules sont des boules de couleur classiques. Bouton « Mes têtes » sous le jeu : touche (ou clique) une boule, choisis une photo, puis place-la pile dans le rond (glisser pour déplacer, pincer / molette / curseur pour zoomer). Toucher une boule qui a déjà une photo permet de la recadrer ou d'en choisir une autre.

Les photos sont enregistrées dans le navigateur **et dans le lien** de la page. Avec Firebase configuré, le lien est court (`…/#p=95xza6s0it`) : les photos sont rangées dans Firestore et le code est une empreinte de leur contenu, vérifiée à l'ouverture. Sans Firebase ou hors ligne, le lien contient directement les photos (`#t=…`, environ 3 à 4 Ko par photo différente). Les anciens liens longs restent valables et sont convertis en lien court. Le bouton « Partager le lien » envoie ou copie ce lien : la personne qui l'ouvre joue directement avec tes têtes.

## Classement mondial (Firebase)

Le classement est désactivé tant que la config Firebase n'est pas renseignée (les boutons n'apparaissent pas).

1. Crée un projet sur <https://console.firebase.google.com> puis ajoute une **application Web** : Firebase affiche un objet `firebaseConfig`.
2. **Authentication** → Sign-in method → active **Anonyme**.
3. **Firestore Database** → crée la base, puis onglet **Règles** : colle le contenu de `firestore.rules` et publie.
4. Copie `.env.example` en `.env` et remplis-le avec les valeurs de `firebaseConfig` :

```bash
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_APP_ID=...
```

Ces valeurs ne sont pas secrètes (elles finissent dans le JS du site) : c'est `firestore.rules` qui protège la base. Le `.env` peut donc être commité, ou ces variables peuvent être déclarées chez l'hébergeur avant le build.

Chaque joueur a une seule ligne au classement (son meilleur score), liée à un compte anonyme créé à son premier envoi. Le pseudo est demandé une fois puis les scores suivants partent tout seuls.

## Événement de Noël

Chaque année du 30 novembre au 2 janvier, le jeu passe en mode Noël : neige qui tombe et congère en bas de l'écran, guirlande, sapins décorés avec les boules du jeu, et le Père Noël qui traverse le ciel (une première fois 20 secondes après l'ouverture, puis toutes les 5 minutes). Hors de ces dates, rien n'est chargé.

Pour forcer l'affichage et tester : ajouter `?noel=1` à l'adresse (ou `?noel=0` pour le couper).

