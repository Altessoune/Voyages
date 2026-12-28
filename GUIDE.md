# Voyages : guide

La partie 1 est faite depuis le 28 décembre 2026 ; elle reste ici pour mémoire. La suite sert à mettre l'application en ligne. Comptez un ordinateur et vos propres mots de passe : ne les donnez à personne, moi compris.

## 1. Créer le service en ligne (Supabase)

1. Sur supabase.com, créez un compte, puis un projet « voyages ». Région : **Europe** (Paris ou Francfort). Offre : gratuite. Gardez le mot de passe de la base dans votre gestionnaire de mots de passe.
2. Ouvrez **SQL Editor**. Collez et exécutez, dans cet ordre, une seule fois chacun :
   - `sql/schema.sql`
   - `sql/droits.sql` : le résultat affiche le **code de groupe**, à noter. Vos proches en auront besoin pour créer leur compte. Pour le revoir : `select valeur from interne.reglages where cle = 'code_groupe';`
   - `sql/version-2.sql` (dépenses, bagages, captures) : le résultat doit être « Version 2 installée, avec les captures. »
3. Collez et exécutez `sql/test-droits.sql`. Le résultat doit être « Tous les droits sont vérifiés. » En cas d'erreur, n'allez pas plus loin et envoyez-moi le message.
4. **Authentication > Sign In / Providers** : désactivez « Confirm email ».
5. Bouton **Connect** : relevez l'**adresse du projet** et la clé **publique** (`sb_publishable_…`, aussi dans **Settings > API Keys**). Ces deux valeurs peuvent m'être données. La clé `sb_secret_…`, jamais.

Je les place ensuite dans `app/config.js`.

## 2. Créer l'adresse publique (GitHub)

L'application ne doit pas partager l'adresse de « Bilans » : les deux auraient le même stockage dans un navigateur.

1. Sur github.com : votre photo > **Your organizations** > **New organization** > offre gratuite. Son nom fait l'adresse : `https://NOM.github.io/voyages/`.
2. Dans l'organisation, créez un dépôt **public** nommé `voyages`, vide.
3. Dans le dépôt, **Settings > Pages > Source** : « GitHub Actions ».
4. **Settings > Secrets and variables > Actions > Variables** : ajoutez `SUPABASE_ADRESSE` et `SUPABASE_CLE` (la clé publique). Elles servent au signe de vie quotidien.

Organisation choisie : Altessoune. Adresse de l'application : **https://altessoune.github.io/Voyages/** (avec un V majuscule). Ne la changez plus : les données des téléphones y sont liées.

## 3. Installer

- **iPhone, iPad** : ouvrir l'adresse dans Safari, Partager, « Sur l'écran d'accueil ». L'application installée démarre vide : s'y connecter.
- **Android, Edge, Brave, Chrome** : menu du navigateur, « Installer l'application ».
- **Mac, Safari** : Fichier, « Ajouter au Dock ».
- **Firefox** : dans un onglet.

Avant de partir : « Préparer hors-ligne », puis ouvrir une fois l'application en mode avion.

## Version 2

- **Dépenses** : une seule devise pour les comptes, chaque dépense dans la devise payée. Le taux du jour est proposé et reste modifiable. Parts égales entre les personnes cochées.
- **Où manger ?** : sous chaque jour de l'itinéraire. Propose les restaurants proches de l'activité qui précède le repas, avec cuisine, distance et horaires quand OpenStreetMap les connaît. Demande une connexion.
- **Captures d'écran** : bouton « Captures » de l'itinéraire. Ajoutez-les depuis n'importe quel appareil ; l'ordinateur équipé d'Ollama les lit, puis chacun trie les propositions. Vérifiez les références, car l'IA peut se tromper d'un chiffre. La capture d'une réservation y reste jointe ; les autres sont supprimées une fois triées, et son fichier est effacé du service en ligne après 7 jours.
  - Une seule fois, dans PowerShell sur cet ordinateur : `[Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', 'https://altessoune.github.io', 'User')`, puis quitter Ollama (icône près de l'horloge) et le relancer.
  - Utiliser Edge ou Chrome, et accepter l'accès au réseau local. Après une première lecture réussie, les nouvelles captures sont lues dès l'ouverture de l'application.
- **Voyageurs sans compte** : un prénom ajouté dans « Voyageurs » compte dans les dépenses et les bagages.
- **Météo** : visible à partir de 15 jours avant chaque étape.
- Pour une évolution qui touche la base, exécuter le fichier SQL **avant** de publier l'application.

## En cas de besoin

- **Mot de passe oublié** : aucun e-mail n'est envoyé. Dans Supabase, SQL Editor, en remplaçant les deux valeurs, puis en effaçant la requête :
  `update auth.users set encrypted_password = extensions.crypt('MOT-DE-PASSE-PROVISOIRE', extensions.gen_salt('bf')) where email = 'adresse@exemple.fr';`
- **Changer le code de groupe** : `update interne.reglages set valeur = interne.nouveau_code() where cle = 'code_groupe' returning valeur;`
- **« Partage en pause »** : le projet Supabase est sans doute en veille. Tableau de bord > « Restore project ». Les voyages restent lisibles sur les appareils.
- **Documents supprimés** : leurs fichiers sont effacés du service en ligne après 7 jours.

## Tester en local

`python tests/servir.py`, puis dans un navigateur :
- http://voyages.localhost:8097/app/ : l'application, reliée au **vrai** service (sans mode hors-ligne à cette adresse)
- http://localhost:8097/tests/ : tests automatiques. Les tests SQL demandent PGlite 0.6.4 (dossier `dist` du paquet npm) dans `tests/vendor/`
- http://localhost:8097/demo/ et http://127.0.0.1:8097/demo/ : deux appareils reliés à un faux serveur (code de groupe : GROUPE)

`python tests/sans-reseau.py edge DOSSIER` coupe réellement le réseau. À chaque modification de `app/`, changer `VERSION` dans `app/sw.js`.
