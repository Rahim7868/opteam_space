# OPTEAM_SPACE

Application de gestion des fixings de change pour bureaux de change.

## Stack

- Backend: Laravel 12 API REST, Sanctum, MySQL
- Frontend: React + Vite, React Router, Axios, Tailwind CSS
- Tests backend: PHPUnit

## Installation backend

```bash
cd backend
composer install
copy .env.example .env
php artisan key:generate
```

Configurer MySQL dans `backend/.env`:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=opteam_space
DB_USERNAME=root
DB_PASSWORD=
```

Créer la base `opteam_space`, puis lancer:

```bash
php artisan migrate --seed
php artisan admin:create
php artisan storage:link
php artisan serve
```

Le seeder crée uniquement les permissions et le rôle `Admin`. La commande
`admin:create` demande interactivement les informations du premier administrateur
et un mot de passe temporaire; celui-ci devra être changé à la première connexion.
Les agences, les autres rôles et les autres utilisateurs sont à créer dans l'application.
Pour tout compte avec changement obligatoire, le backend bloque aussi les autres routes
API jusqu'au changement; seuls le profil, la déconnexion et le changement de mot de passe
restent accessibles.

## Installation frontend

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

Le frontend consomme par défaut `http://127.0.0.1:8000/api`.

## Verification

```bash
cd backend
php artisan test

cd ../frontend
npm run lint
npm run build
```

## Préparation avant mise en production

- Utiliser un fichier `.env` propre au serveur; ne jamais publier les identifiants
  MySQL, la clé `APP_KEY` ou les identifiants SMTP.
- Configurer `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL`, `FRONTEND_URL`
  et `CORS_ALLOWED_ORIGINS` avec les domaines HTTPS retenus.
- Définir `VITE_API_URL` avec l'URL HTTPS de l'API avant `npm run build`.
- Pour les sous-domaines actuellement envisagés:

  ```env
  APP_URL=https://api.sfcibank.com
  FRONTEND_URL=https://fixing.sfcibank.com
  CORS_ALLOWED_ORIGINS=https://fixing.sfcibank.com
  ```

  Et dans `frontend/.env` avant de construire le frontend:

  ```env
  VITE_API_URL=https://api.sfcibank.com/api
  ```

- Configurer un serveur SMTP: les emails de réinitialisation du mot de passe et les
  rapports utilisent le mailer Laravel (`MAIL_MAILER=smtp`, hôte, port,
  identifiant, mot de passe et adresse d'expédition fournis par le serveur mail).
- Le backend doit servir `backend/public`; le frontend doit servir le contenu de
  `frontend/dist`. Le fichier `frontend/public/.htaccess` fournit le fallback
  nécessaire aux routes React sur Apache/LiteSpeed.
- Exécuter `php artisan storage:link` et vérifier que `storage` et `bootstrap/cache`
  sont accessibles en écriture par PHP.
- Configurer une tâche cron qui lance `php artisan schedule:run` chaque minute pour
  l'envoi planifié des rapports.
- Vérifier les migrations et le parcours de connexion, changement obligatoire du
  mot de passe, pièces jointes, emails et rapports sur une base de préproduction
  avant d'importer des données réelles.

## Fonctionnalites

- Authentification token Sanctum: login, logout, profil courant
- Roles Admin et Agent avec routes protegees
- CRUD bureaux de change et agents
- Creation, filtrage, consultation, approbation et refus des fixings
- Demandes de modification de fixing avec workflow admin
- Tableau de bord par role
- Historique des actions importantes
- Validation backend via Form Requests
- Autorisations via Policies et middleware de role
