# Kloud — essais

Nouveau frontend de Kloud, construit à côté de l'existant pour tester la direction artistique
« le nuage est fait de son » : noir chaud, crème, ambre et braise, et une page d'accueil qui se
traverse comme un tunnel d'ondes.

Rien d'autre dans le dépôt n'est modifié : ni `frontend-pandore`, ni `backend-pandore`, ni la configuration serveur.
Le front officiel reste en place ; celui-ci est un second client du même back.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5174.

## Deux sources de données, les mêmes écrans

| Mode | Ce que c'est | Session |
|---|---|---|
| `kloud` (par défaut) | le vrai back de Kloud : vrais comptes, vrais achats, vrais dépôts | `kloud_token`, comme le front officiel |
| `demo` | un serveur intégré au navigateur, données inventées, aucun réseau | `kloud_demo_token` |

On passe de l'un à l'autre par le lien en bas de page (le choix est mémorisé), ou avec `VITE_API_MODE=demo`.

```
écrans  →  src/lib/api.js  ┬→  src/api/remote.js  →  /api/...  (vrai back, relayé par Vite)
            (client)       └→  src/api/server.js  →  src/api/db.js  (démo : localStorage + IndexedDB)
```

### Mode `kloud`

Le front appelle `/api/...` sur sa propre origine, comme le site officiel derrière Caddy. En développement
et en aperçu, Vite relaie vers `https://kloud-music.fr` (réglable avec `KLOUD_API_TARGET`, par exemple
`https://dev.kloud-music.fr`). Hébergé ailleurs sans relais, donner l'adresse du back avec `VITE_API_URL`.

`src/api/remote.js` traduit les réponses du vrai back dans la forme attendue par les écrans
(bibliothèque, playlists, statistiques, cagnotte, notifications, admin…). Rien n'est changé côté serveur.

**Tout ce qu'on fait dans ce mode est réel** : une écoute est comptée, un achat passe par Stripe et débite
la carte, un titre publié est en ligne.

Trois limites, parce que le serveur renvoie vers le site officiel :

- la connexion Google est masquée (le retour OAuth est fixé sur `kloud-music.fr`) ;
- le lien de réinitialisation du mot de passe, reçu par e-mail, ouvre le site officiel ;
- après un paiement, Stripe peut revenir sur le site officiel si le serveur impose son adresse publique.

`GET /api/artists` renvoie le document utilisateur presque entier (e-mail, identifiants Stripe).
`publicArtist()` ne garde que les champs affichés, le reste n'entre jamais dans l'état de l'app.

### Mode `demo`

- `src/api/server.js` reproduit l'API dans le navigateur : mêmes chemins, mêmes règles métier.
- `src/api/seed.js` fabrique les données : 10 artistes, 35 titres, 4 albums, des ventes, un concours en cours.
- `src/api/audio.js` compose chaque titre de démo et le rend en WAV dans le navigateur.
- Trois comptes en un clic sur la page de connexion (auditeur, artiste, admin).
- Stripe, Stripe Connect, Google et les e-mails sont simulés (page `/paiement`, activation immédiate, lien affiché à l'écran).
- Réglages → Compte → « Remettre les données d'origine » efface tout.

## Partager par un lien temporaire

```bash
npm run build
npx vite preview
cloudflared tunnel --url http://localhost:4174
```

`cloudflared` affiche une adresse `https://….trycloudflare.com`. Elle fonctionne tant que les deux commandes
tournent sur cette machine, et change à chaque lancement.

## Ce qui est fait

| Chemin | Contenu |
|---|---|
| `/` | Accueil en un seul voyage 3D : le nuage et le mot « Kloud » qui se décompose, puis dans le tunnel les pochettes (cliquables), le manifeste, les artistes en orbite, l'appel aux artistes |
| `/browse` | Catalogue en deux vues, mêmes filtres : le **ciel** (3D, par défaut) et la liste. Titres, albums, artistes, recherche, genres, tris, filtres mémorisés (prix libre, hors albums, déjà à moi, à découvrir) |
| `/track/:id` `/album/:id` `/artist/:id` | Fiches publiques : extrait, achat, j'aime, playlist, partage, abonnement |
| `/login` `/register` `/forgot-password` `/reset-password` `/auth/callback` | Comptes |
| `/paiement` | Paiement simulé, retour sur `/library?session_id=…` ou `/browse` |
| `/library` `/library/tracks/:id` `/library/albums/:id` | Ce qui est à toi : lecture intégrale, téléchargement, j'aime, abonnements |
| `/playlists` `/playlist/:id` | Créer, renommer, réordonner, supprimer |
| `/artist-dashboard` | Aperçu et statistiques, titres (dépôt audio et pochette, quatre cas de prix, publication), albums, cagnotte et retrait, profil public |
| `/settings` | Compte, audio, notifications, confidentialité, passage en compte artiste |
| `/admin` | Aperçu, audience, concours, titres, albums (export CSV), transactions, retours, journal |
| `/concours` | Classement et courbes du concours courant |
| `/nous-decouvrir` `/aide` `/contact` | Le projet, la FAQ, le formulaire de contact |
| `/legal` et les cinq documents | `src/lib/legalContent.js` est la copie exacte du fichier de `frontend-pandore` |
| `/logos` | Les logos régénérés et les règles d'usage |

Partout : lecteur persistant (extrait ou titre entier, avance, file d'attente, répétition, volume),
notifications, bandeau cookies, annonce du concours, retour à la page demandée après connexion.

Règles métier reprises du cahier de reprise (`docs/REFONTE_FRONTEND.md`) :
quatre cas de prix, fichier complet réservé au propriétaire, un album acheté donne ses titres,
impossible d'acheter son propre contenu ou de racheter, commission de 5 %, retrait dès 10 €,
passage artiste définitif, concours classé sur le net vendeur des ventes payantes.

## Relief et mouvement (hors accueil)

Découvrir a aussi sa scène, le ciel (`src/three/sky.js`, pilotée par `src/components/Sky.jsx`) : tout le catalogue
flotte en 3D et vole entre quatre formations (le nuage Kloud, une constellation par genre ou par artiste, une
spirale dans l'ordre du tri). On glisse pour se déplacer, la molette plonge vers le curseur, un clic met une
pochette au point et lance son extrait ; les extraits s'enchaînent et la caméra suit (la balade). Ce que les
filtres écartent recule au loin. Sans WebGL, ou si le système demande moins de mouvement, la liste est servie.

Les pages riches en données (espace artiste, page artiste, fiches titre et album, bibliothèque) partagent
`src/components/Charts.jsx` et `src/styles/espace.css` : chiffres clés, jauge, classement en barres, parts d'un
tout, entonnoir, tableau triable, frise de l'extrait. Une seule teinte par graphique, chaque valeur écrite à côté.
L'espace artiste reprend toutes les données de l'ancien tableau de bord : écoutes et temps d'écoute, ventes, ajouts
gratuits, j'aime, revenus par titre et par album, périodes 7 et 30 jours, et dans le formulaire d'un titre les
crédits, le mastering, la répartition des revenus, l'ISRC, la tonalité, la date de sortie, la version et la disponibilité.

L'accueil a sa propre scène 3D. Les autres pages partagent un socle léger, `src/motion/Motion.jsx`,
qui fait vivre trois attributs : `data-rv` (apparition au défilement), `data-tilt` (inclinaison 3D sous
le curseur) et `data-pulse` (réaction au son). Les écrans posent l'attribut, `src/styles/motion.css` fait le reste.

- Changement de page : le tunnel de fond plonge vers l'avant (`src/three/ambient.js`) et le contenu arrive en cascade.
- Fiches titre, album, playlist : pochette en 3D, ondes qui battent avec les basses, vinyle qui sort pendant la lecture (`Stage`).
- Artiste : avatar au centre d'anneaux en orbite (`Orb`).
- Bibliothèque : la collection en carrousel 3D (`Coverflow`).
- Concours : podium en volume (`Podium`).
- Tableaux de bord : chiffres qui défilent, barres qui poussent ; lecteur : spectre en direct.

Tout s'arrête si le système demande moins d'animations.

## Parité avec l'ancien front

Repris de l'inventaire `docs/REFONTE_FRONTEND.md` (§6), en plus des écrans : partage avec lien, envoi natif et QR
code (le QR pointe vers le site officiel, seul accepté par l'API), j'aime sur un artiste, albums et artistes aimés
dans la bibliothèque, lecture aléatoire (bibliothèque, album, playlist), avatars « masques », réglage « lecture
automatique » respecté par le lecteur, filtre de récence dans Découvrir, titre d'onglet et description par page,
retour à la hauteur d'où l'on venait avec « précédent », sessions ouvertes sous les anciennes clés `pandore_*`,
déconnexion qui révoque le jeton de renouvellement. Côté artiste : choix de l'album dans le formulaire d'un titre,
création d'un titre depuis un album, nom d'artiste et type de chaque lien dans le profil, profil et retraits aussi
dans Réglages → Artiste, retours Stripe `connect=return` et `connect=refresh`, espace Stripe ouvert dans sa fenêtre.
Côté admin : tout ce que mesure `GET /api/admin/analytics` est affiché dans « Datas + » (visiteurs en direct par
page et par région, durée des sessions, activité quotidienne en huit courbes, heures et jours d'activité, entonnoir
du compte à l'achat, taux de rétention, régions, langues, titres les plus écoutés, dernières visites), relu toutes
les 25 secondes. L'aperçu détaille l'argent (brut, commission, reversé, 30 jours, panier moyen) et le stockage ;
titres, albums et transactions ont leurs chiffres clés, un tableau triable, une correction de prix et un export CSV.
En mode démo, les sessions ne sont pas suivies : elles sont reconstituées et l'écran le dit.

## Genres

- Les artistes choisissent leurs genres dans une liste fixe (`src/lib/genres.js`, 30 genres, jusqu'à 3 par
  titre) avec `GenrePicker`. La valeur envoyée au back reste « Rap, Trap ».
- Les genres déjà saisis à la main sont ramenés au libellé de la liste à l'affichage (« hip hop » → Rap).
- Dans Découvrir, tous les genres présents au catalogue sont proposés, sur une rangée qui défile à l'horizontale.

## Playlists, partage, avatars

- Playlists : mosaïques de pochettes qui se lancent depuis la carte, la playlist du moment en avant, « Titres aimés »
  comme une playlist. Page d'une playlist : grand en-tête teinté par sa première pochette, mode « Organiser »
  (monter, descendre, retirer), suggestions des mêmes artistes et genres pour la prolonger.
- Partage d'un artiste (`src/components/Share.jsx`) : cartes à poster (story 9:16, post 4:5, carré) dessinées aux
  couleurs de la palette avec un QR code, QR code seul en PNG ou SVG, lien et réseaux. Les QR codes sont générés
  dans le navigateur (`src/lib/qr.js`, vérifiés avec le lecteur de QR de macOS). En démo, le lien et le QR mènent
  à ce site ; avec les vraies données, au site officiel.
- Avatars : sans photo, chaque compte a un masque dessiné en courbes de niveau (`portrait()` dans
  `src/lib/fingerprint.js`) : un relief de visage dont on trace les lignes aux couleurs de la palette, un petit
  nuage Kloud au front, et des motifs propres à chacun. Les masques photo du serveur (`/avatars/mask-…`, donnés
  d'office) ne sont pas affichés ; seule une vraie photo remplace le masque dessiné.

## Ajout d'un titre ou d'un album

- Prix : « Payant » ou « Gratuit ». Payant : un montant et l'interrupteur « Prix libre » ; en prix libre,
  « Garder un minimum » (le montant devient le minimum). Les quatre cas de l'API sont inchangés.
- Crédits en deux étapes sans défilement (« Les crédits », « Les détails »).
- Vérification : chaque ligne mène à son étape ; une étape incomplète est signalée sur sa ligne.
- Dernière étape : « Enregistrer et publier » est le bouton principal (Entrée le déclenche) ; « Garder en
  brouillon » reste à côté. Si une étape bloque, on y est renvoyé avec le message.

## Contrôle de parité avec le Kloud d'origine

Relevé fait route par route (102 routes de `backend-pandore`) et avec la checklist de `docs/REFONTE_FRONTEND.md` :
tout ce que le front doit appeler est branché (paiement Stripe et retour `session_id`, Stripe Connect, solde et
retraits, téléchargement authentifié, likes et follows en lot, notifications, concours, admin et ses exports CSV,
réglages dont `normalize_volume`, Google, mot de passe oublié). Ce que le front n'appelle pas lui-même : fichiers
audio et pochettes (adresses directes), aperçus `/og/...` pour les robots, webhooks Stripe, santé du serveur.

- Accueil : le formulaire de retour (comme sur l'origine) est sur l'accueil téléphone ; à la fin du tunnel, un lien
  mène à Contact (même formulaire, `src/components/Feedback.jsx`).
- Retour de paiement : la bibliothèque revérifie la session quelques secondes si Stripe valide en différé, puis se
  relit avec le nouvel achat.
- Limite à connaître : avec les vraies données, Stripe renvoie après paiement vers `PUBLIC_FRONTEND_URL` (le site
  officiel), pas vers essais : le serveur le décide, le front ne peut pas le changer.
- Prix écrits à la française partout (« 1,50 € ») ; sur les cartes, version courte (« 2 € », « Libre dès 2 € »).

## Concours

- **Concours artistes** (`/concours`, course aux revenus) : podium des trois premiers, sans tableau ; page d'un
  écran. Accessible seulement pendant un concours publié en cours (sinon redirection).
- **Concours fans** (`/concours-fans`, tombola) : chaque euro payé pendant le concours donne un ticket ; un ticket
  gratuit par compte sans achat ; tirage au sort pondéré par les tickets, depuis l'admin (onglet Concours).
  Le gagnant est annoncé par son prénom et une initiale, et prévenu par notification.
- `src/state/contests.jsx` lit les deux concours une fois pour tout le site : le menu, le pied de page,
  l'accueil et l'annonce ne montrent que ce qui est en cours (tombola pour les fans, course pour les artistes).
- Le concours fans tourne en démo. Le vrai back ne l'a pas encore : en mode réel il n'est pas demandé, sauf avec
  `VITE_FAN_CONTESTS=1`. Routes à créer côté serveur (même forme que la démo, `src/api/server.js`) :
  `GET /fan-contests/current`, `POST /fan-contests/:id/free-entry`, `GET|POST /admin/fan-contests`,
  `PATCH|DELETE /admin/fan-contests/:id`, `POST /admin/fan-contests/:id/draw`.
- Une tombola liée à un achat est encadrée en France (loterie publicitaire) : prévoir un règlement et le faire
  valider avant le lancement ; la participation gratuite va dans ce sens.

## Tunnel et ciel

- Les pochettes du tunnel suivent la largeur de la fenêtre (plus petites et plus proches de l'axe quand elle
  rétrécit). Au survol, une fiche s'accroche à la pochette (`Peek` dans `Journey.jsx`) : titre, artiste,
  crédits, écoute, achat ou « dans ta bibliothèque ». Sans compte, « Acheter » mène à la connexion puis
  revient sur la page du titre (`BuyButton back=…`).
- Au bout, le tunnel s'ouvre : le nuage de pochettes est vu de face, sous le titre « Découvrir » et le
  bouton « Entrer ». Descendre encore (ou « Entrer ») plonge dedans et ouvre Découvrir en vue liste
  (`state.liste`). Dans les deux vues, le même rail à gauche (en bas sur téléphone) passe d'une vue à l'autre :
  Nuage, Genres, Artistes, Spirale, Liste.
- Ciel de Découvrir : la formation tient entière entre l'en-tête, le rail et le bas de l'écran ; le nuage
  épouse la place libre (plus haut sur un écran en hauteur) ; ce que les filtres écartent recule derrière,
  dans le cadre. L'annonce du concours n'y est pas affichée.
- Cliquer une pochette ouvre la fiche complète dans un volet (`src/components/Fiches.jsx`, mêmes blocs
  que les pages : chiffres, extrait, où va l'argent, crédits, pistes d'album, titres d'un artiste).

## Tenue de la 3D et du téléphone

- `src/three/quality.js` règle les trois scènes selon l'appareil (définition plafonnée à 1,5 sur téléphone,
  sans anticrénelage sur écran dense), baisse la définition quand les images ralentissent et la remonte ensuite,
  réduit chaque image avant de l'envoyer à la carte graphique, et reconstruit la scène après une perte du
  contexte WebGL (sinon, la version sans 3D prend le relais).
- Le tunnel ne dessine que les anneaux devant la caméra (une quinzaine d'unités au lieu des 124).
- Les pochettes de la fin du tunnel ne se chargent qu'à l'approche des artistes.
- Les pochettes du vrai back pèsent 4 à 6 Mo : le serveur d'essais (`vite.config.js`) les sert réduites
  (`?w=256`, `512`…, cache dans `node_modules/.cache/kloud-covers`), et convertit en JPEG celles en HEIC
  (photos d'iPhone, illisibles dans Chrome) avec l'outil `sips` du Mac.
- En ligne (image Docker), c'est le nginx du front qui fait ces miniatures : `/miniatures/<128|256|512|1024>/<id>`
  (`nginx.conf`, module `image_filter`, `nginx-main.conf`). Il va chercher l'originale auprès du back
  (`backend_dev:8000` pour `dev.*`, `backend:8000` sinon), la recadre au carré en JPEG, et la garde 30 jours
  en cache (1 Go au plus, perdu à chaque reconstruction de l'image, puis refait à la demande). Une pochette
  qu'il ne sait pas réduire (HEIC, fichier abîmé, back absent) renvoie vers l'originale. Mesure : 21 Mo →
  64 Ko, 1,1 s la première fois puis 4 ms. Avant ça, Découvrir téléchargeait 115 Mo de pochettes sur dev.
  Le même nginx compresse les scripts (gzip : 514 Ko → 161 Ko pour le principal).
- Sur téléphone (écran tactile ou fenêtre de moins de 760 px, voir `src/lib/device.js`), **pas de WebGL** :
  - l'accueil est `src/pages/HomeLite.jsx` (aussi servi sans WebGL ou quand le mouvement est réduit) :
    logo qui réagit au son, rangées de titres et d'artistes qui défilent au doigt, principes, appel aux artistes ;
  - le fond des pages est le symbole en grand, fixe, qui ne bouge qu'avec le son (`Ambient.jsx`) ;
  - Découvrir s'ouvre en liste ; le ciel 3D reste à un bouton (« Vue ciel ») ;
  - les fenêtres (ajout de titre, d'album…) deviennent des feuilles pleine largeur ;
  - le son en direct (`data-pulse`) est mis à jour 30 fois par seconde.
- three.js, le tunnel, le ciel et le fond 3D sont des morceaux à part, téléchargés seulement s'ils s'affichent :
  un téléphone ne les charge jamais (sauf en ouvrant la vue ciel). `src/components/Safe.jsx` rattrape une scène
  qui plante ou ne se télécharge pas, et affiche la version légère à la place.
- Choix de palette dans le menu.

## Pas fait

- Le thème clair : la direction artistique est sombre uniquement.
- La barre de navigation déplaçable et la navigation mobile en bas d'écran (remplacée par un menu).
- Sur l'accueil : la roulette de titres et le formulaire de retour (le formulaire est sur la page Contact).
- Les pages Open Graph pour les robots : elles sont servies par le backend.
- En mode `kloud` : changement de mot de passe depuis les réglages (l'API n'a pas de route), historique des
  mouvements de la cagnotte et courbes jour par jour de l'espace artiste (l'API ne les renvoie pas).

## Logos

```bash
npm run brand
```

`scripts/build-brand.mjs` régénère tous les fichiers de `public/brand`, le favicon, les icônes,
l'image de partage et `src/brand/paths.js`. Deux sources seulement : la forme du nuage
(`src/lib/cloud.js`) et la police Unbounded, convertie en tracés.

## Repères dans le code

- `src/three/journey.js` — tout le voyage : anneaux (une géométrie, un shader), mot en plans, pochettes, textes et avatars. `plan()` place chaque section le long du tunnel et règle la longueur de scroll.
- `src/three/ambient.js` — le tunnel en fond des pages intérieures.
- `src/components/Journey.jsx` — le lien entre le scroll, le lecteur et la scène.
- `src/audio/Player.jsx` — le lecteur, branché sur un `AnalyserNode` pour que les anneaux réagissent au son.
- `src/components/Actions.jsx` — acheter, aimer, suivre, playlist, partager, télécharger.
- `src/state/auth.jsx` — session, bibliothèque, j'aime et abonnements partagés par tous les écrans.
- `src/styles/global.css` — les couleurs et les polices de la DA, en variables CSS.

Sans WebGL, ou si le système demande moins d'animations, l'accueil s'affiche à plat avec le même contenu.

## Sécurité

Audit fait sur essais (corrigé) et relu sur le back d'origine (signalé, non modifié).

Dans essais :
- Navigation : `src/lib/safe.js`. Retour après connexion et liens de notification limités aux chemins du
  site (refuse `//…`, `/\…` et leurs formes encodées : faille de redirection connue de react-router 6, corrigée
  seulement en v7). Paiement et Stripe Connect : redirection acceptée seulement vers `https://*.stripe.com` ; la
  fenêtre Stripe Express n'a pas accès à l'onglet qui l'ouvre.
- Connexion Google : le jeton de retour n'est accepté que si la connexion a été lancée dans ce navigateur depuis
  moins de dix minutes (un lien piégé ne peut plus connecter quelqu'un au compte d'un autre).
- Réducteur de pochettes (`vite.config.js`) : JPEG, PNG, WebP et HEIC seulement (pas de SVG), 25 Mo et
  40 mégapixels au plus, délais d'attente, fichiers temporaires supprimés.
- Serveurs locaux : écoute sur cette machine seulement (127.0.0.1) ; en-têtes `nosniff`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy` ; politique de contenu stricte sur l'aperçu (`npx vite preview`), celle
  qu'on partage par tunnel. Le tunnel public est à ouvrir à la demande et à fermer après usage.
- Export CSV de l'admin protégé contre l'injection de formules.
- Rien d'injecté en HTML brut, liens externes en `noopener`, aucun secret dans le dépôt, statistiques seulement
  après consentement.
- À faire (téléchargement à valider) : `sharp` 0.33.5 → 0.35.6 (failles libvips et libheif ; atténuées par le
  filtrage ci-dessus).

À corriger dans `backend-pandore` (non modifié ici) :
- CORS : toute origine est renvoyée avec `Allow-Credentials: true` (`allow_origin_regex=".*"` et un middleware
  qui recopie l'origine). Limiter aux domaines de Kloud.
- Cookies de session : `httponly=False`, `secure=False`. Passer `HttpOnly` et `Secure` (le front officiel n'a
  pas à les lire si l'auth passe par le cookie ou l'en-tête).
- `JWT_SECRET` a une valeur par défaut écrite dans le code : refuser de démarrer sans la variable.
- Aucune limitation de débit trouvée sur connexion, inscription, mot de passe oublié.
- Secrets dans l'image Docker : le `Dockerfile` fait `COPY . .` sans `.dockerignore`, donc `.env`,
  `.env.production` et `password_reset.config.json` sont copiés dans l'image. Ajouter un `.dockerignore`
  (`.env*`, `*.config.json`, `__pycache__`, `scripts/`…) et passer les secrets par l'environnement du conteneur.
