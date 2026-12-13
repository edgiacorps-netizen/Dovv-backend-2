# DÔVV — Backend (API)

Node.js ≥ 18, **aucune dépendance à installer**. Stockage dans un fichier (data/db.json, créé au premier lancement avec des commandes de démonstration ; SEED_DEMO=0 pour s'en passer).

## Lancer
    ADMIN_PIN=votre-code TOKEN_SECRET=chaine-aleatoire-stable node server.js
Port : PORT (3000 par défaut). Sans ADMIN_PIN, le code par défaut est 1234 (avertissement affiché).

## Mettre le backend sur Render (pas à pas)
1. Créer un dépôt GitHub et y déposer **le contenu** du dossier dovv-backend (server.js doit être à la racine du dépôt).
2. Render → New → Web Service → choisir le dépôt. **Language : Node** (pas Elixir ni Docker).
3. Build Command : `npm install` — Start Command : `node server.js` — Health Check Path : `/api/health` — Root Directory : vide.
4. Variables d'environnement : ADMIN_PIN, TOKEN_SECRET, ALLOWED_ORIGINS (adresses des deux sites). Ne pas définir DATA_FILE sans disque.
5. Alternative : New → Blueprint avec le fichier render.yaml fourni (tout est déjà rempli).
6. Test : ouvrir `https://votre-service.onrender.com/api/health` → doit afficher {"ok":true}.

### Erreurs fréquentes
| Message dans les « Logs » | Cause | Solution |
|---|---|---|
| `mix: command not found` | mauvais langage (Elixir) | choisir Node |
| `Cannot find module '/opt/render/project/src/server.js'` | server.js n'est pas à la racine du dépôt | déposer le contenu du dossier, ou renseigner Root Directory |
| `No open ports detected` | serveur non démarré ou mauvaise commande | Start Command = `node server.js` |
| `Impossible d'écrire dans … Repli sur …` | DATA_FILE pointe vers un dossier sans disque | retirer DATA_FILE, ou attacher un disque (offre payante) |
| données qui disparaissent | offre gratuite sans disque | offre payante + disque, ou vraie base de données |
| le site affiche « Serveur injoignable » | ALLOWED_ORIGINS / API_URL incorrects, ou service gratuit endormi (≈1 min pour se réveiller) | vérifier les deux adresses, ouvrir /api/health pour réveiller |

## Hébergement séparé des sites (production)
- Héberger ce dossier sur un serveur Node.js avec **disque persistant** ; HTTPS obligatoire.
- Variables : voir .env.example. `ALLOWED_ORIGINS` = adresses du site public et du site d'administration (ex. https://www.votre-domaine.com,https://admin.votre-domaine.com).
- Dans chaque site (js/config.js), renseigner `API_URL` avec l'adresse de ce backend.
- Sauvegarder régulièrement data/db.json.

## Essai local avec les deux sites
Décompresser dovv-backend, dovv-site-public et dovv-site-admin **dans le même dossier**, puis lancer `node server.js` depuis dovv-backend :
site public http://localhost:3000/ — administration http://localhost:3000/admin/ (API_URL vide dans les deux sites). Sinon : PUBLIC_DIR=… ADMIN_DIR=….

## API (JSON ; erreurs : {"error":"message"})
Public :
    GET  /api/products · /api/settings · /api/jobs
    POST /api/orders {name,phone,mode:"livraison"|"retrait",addr,lines:[{id,q,v}]} -> {ref,total,fee,date}   (prix, frais, stock calculés côté serveur)
    GET  /api/track?ref=&phone4=   (référence + 4 derniers chiffres du téléphone)
    POST /api/applications · /api/messages
Administrateur (Authorization: Bearer <jeton>) :
    POST /api/admin/login {pin} -> {token} (12 h ; 8 tentatives / 15 min / IP)
    GET  /api/admin/data
    PATCH /api/admin/orders/:ref {status} · POST/PATCH/DELETE /api/admin/products[/:id]
    POST/DELETE /api/admin/jobs[/:id] · PATCH /api/admin/applications/:id · PATCH /api/admin/messages/:id
    POST/DELETE /api/admin/expenses[/:id] · PUT /api/admin/settings

## Limites
Aucun paiement réel ; stockage fichier (petite activité) ; un seul code administrateur (pas de comptes nominatifs) ; pas d'envoi automatique de WhatsApp/e-mails ; limitation des requêtes en mémoire ; non audité en sécurité, non testé sous forte charge. Produits, prix et stocks fictifs.
