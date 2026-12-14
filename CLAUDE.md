# CLAUDE.md — Meubles&moi

Consignes pour Claude Code sur ce dépôt. Elles s'appliquent à **chaque session**, en local comme dans le cloud.
Réponds au propriétaire du site en français.

## Le projet

Site vitrine de Meubles&moi (aménagement clé en main avec du mobilier de seconde main, Lyon et Paris).

- **Framework** : Next.js 14.2 (App Router), React 18, TypeScript
- **Styles** : Tailwind CSS 3 (`tailwind.config.js`), animations avec `framer-motion`, icônes `lucide-react`
- **Hébergement** : Vercel, projet `meubles-et-moi-site` (équipe `meublesetmoi`), relié au dépôt GitHub `raphaelortega/meubles-et-moi-site`. Un push sur `main` déploie en production, et un push sur une autre branche crée un déploiement de preview.
- **Node** : 18.17 minimum (testé avec Node 22)

### Commandes

| Action | Commande | Détail |
| --- | --- | --- |
| Installer les dépendances | `npm install` | `package-lock.json` est versionné |
| Serveur de dev | `npm run dev` | `next dev -H 0.0.0.0 -p 3000`, soit **http://localhost:3000** |
| Build de production | `npm run build` | `next build`, sortie dans `.next/` |
| Serveur de production | `npm run start` | `next start -p 3000`, après un build |
| Lint | `npm run lint` | `next lint` avec `next/core-web-vitals` (`.eslintrc.json`). Doit finir sans erreur ; les avertissements `<img>` sont connus. |

Il n'y a pas de tests automatisés. Avant chaque commit : `npm run lint` puis `npm run build` (qui vérifie aussi les types TypeScript).

`./start-server.sh` libère le port 3000, lance `npm run dev` en arrière-plan (logs dans `server.log`) et attend que le site réponde.

### Structure

- `app/page.tsx` : page d'accueil. Elle assemble les sections dans l'ordre Header, Hero, Pillars, Method, Gallery, FAQ, FinalCTA et Footer, plus la fenêtre de devis `QuoteModal`.
- `app/blog/` : blog (`/blog` et un article)
- `app/api/quote/route.ts` : route API qui envoie les demandes de devis par e-mail (Resend, Brevo ou Formspree)
- `components/` : une section du site par fichier.
- `data/` : sources uniques des contenus chiffrés et répétés : `co2.ts` (CO₂e évité), `realisations.ts` (carrousel), `faq.ts` (FAQ affichée et JSON-LD).
- `components/composer/`, `data/catalogue.ts`, `lib/plan3d.ts`, `lib/modeles3d.ts`, `lib/planImporte.ts` : configurateur « Composer mon projet » (étape Meubles de `QuoteModal`) avec plan 3D isométrique et import de plan. Catalogue volontairement simple : pas d'électroménager, rien qui demande perçage ou travaux, couleurs courantes en seconde main.
- `components/Gallery.tsx` : réalisations clients. Les photos sont dans `public/images/realisations/`, en portrait 3:4, 768×1024.
- `lib/supabase.ts` et `supabase/schema.sql` : enregistrement des demandes dans la table `leads`. **Inactif en production** (novembre 2026) : les variables Supabase de Vercel ne contiennent pas d'URL valide, donc les demandes partent seulement par e-mail via Formspree, avec une copie dans le `localStorage` du visiteur. Mettre à jour la politique de confidentialité si on l'active (choisir une région UE).
- `public/` : images, logo et favicon

### Variables d'environnement

Voir `.env.example`. Les variables utilisées par le code sont `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `RESEND_API_KEY` ou `BREVO_API_KEY`, `EMAIL_FROM`, `NOTIFICATION_EMAIL(S)`, `FORMSPREE_ID`, `FORMSPREE_URL`, `NEXT_PUBLIC_FORMSPREE_URLS` et, en option, `ANTHROPIC_API_KEY` (lecture des plans importés, `app/api/plan/route.ts`). Sans cette clé, sur Vercel, la lecture passe par Vercel AI Gateway avec le jeton OIDC du projet, facturée sur le compte Vercel. `PLANS_CODE_ILLIMITE` (optionnelle) lève la limite de 3 plans pour les fondateurs : ouvrir une fois le site avec `?acces-plans=<code>`. `BLOB_READ_WRITE_TOKEN` (ajoutée automatiquement par Vercel) donne accès au stockage Vercel Blob `meubles-et-moi-inspirations` (région Paris, accès public par lien impossible à deviner) : photos d'inspiration jointes aux meubles du projet (`app/api/photo/route.ts`, `lib/photos.ts`), supprimées automatiquement 365 jours après l'envoi (`ttlDays`). Le même stockage garde les fiches projet (`app/api/fiche/route.ts`, page `/fiche/<id>`, non indexée) : tableau des meubles avec photos et lien vers la 3D, dont l'adresse courte est mise en tête de l'e-mail de devis, sans donnée personnelle, supprimées aussi après 365 jours. Sans elle, l'ajout de photo affiche un message d'indisponibilité. Les variables `VITE_*` ne sont plus lues.
Le site se lance et se compile sans ces variables. Seuls l'envoi et l'enregistrement des devis ne fonctionnent pas.
Ne jamais versionner `.env` ou `.env.local`, ni afficher la valeur d'une clé.

### Points d'attention

- Le Meta Pixel (`components/MetaPixelPageView.tsx` et `app/layout.tsx`) et Vercel Analytics / Speed Insights sont actifs. Ne pas les casser, et ne pas générer de faux événements pendant les tests.
- Ne jamais inventer d'avis client, de chiffre (CO₂, loyers, délais) ni de nom présenté comme réel. Demander les vraies informations au propriétaire, et signaler clairement toute valeur provisoire.
- Garder la charte existante : fond `#FAF8F5`, vert `#063B39`, terracotta `#C55D45`, cartes `rounded-3xl`. Vérifier le rendu sur mobile, tablette et ordinateur.

## Règles permanentes de contenu

Issues de l'audit SEO & GEO de novembre 2026. Elles s'appliquent à tout texte visible, aux métadonnées et au JSON-LD.

- **Aucun chiffre, client, témoignage, prix ou résultat inventé.**
- **Qui nous sommes** : Meubles&moi, ce sont deux fondateurs, Raphaël Ortega et Maxence Aucourt, sans salarié ni entrepôt. Ne jamais écrire « notre équipe », « nos équipes » ou « nos déménageurs ».
- **Statut juridique** : Meubles&moi est le nom commercial de l'entreprise individuelle (EI) de Maxence Aucourt, immatriculée au RNE, SIREN 944 056 746, siège 4 rue des Écoles, 69540 Irigny. Maxence Aucourt est le directeur de la publication. Le régime fiscal et la TVA sont en cours de vérification avec un comptable : n'écrire **rien** à ce sujet (ni « micro-entreprise », ni « TVA non applicable, art. 293 B du CGI ») sans validation des fondateurs. Utiliser le SIREN, jamais un SIRET.
- **Fiscalité** : jamais de résultat garanti ni de taux fixe. Seule formulation autorisée : « Dans certains cas, le LMNP au réel peut permettre de ramener le résultat imposable proche de 0 grâce aux amortissements. La validation doit être faite avec un expert-comptable selon votre situation. »
- **Écologie** : pas d'allégation absolue (« zéro impact », « neutre en carbone », « 100 % écologique »). Les chiffres CO₂ viennent uniquement de `/methode-co2` (données `data/co2.ts`), arrondis vers le bas.
- **Prix** : aucun prix affiché sans validation écrite des fondateurs.
- **Simulateur** : il n'existe plus. Ne jamais écrire « simulateur » pour parler d'un outil Meubles&moi.
- **Délais validés** : « Devis sous 24 h » et « Installation en général en moins de 48 h après la remise des clés ».
- **Paiement** : virement uniquement. Pas de carte bancaire.
- **Concurrence** : ne jamais citer nommément un concurrent ou une enseigne pour s'y comparer.
- **Graphie de la marque** : **Meubles&moi** (m minuscule), partout.

## Workflow obligatoire : chaque modification est vue avant la production

Le propriétaire veut voir chaque changement avant sa mise en ligne.

### 1. Une branche par demande, jamais de push sur `main`

- Avant toute modification, partir d'un `main` à jour et créer une branche dédiée à la demande : `git fetch origin main && git checkout -b <type>/<sujet> origin/main`.
- Types de branche : `feat/` pour une nouveauté, `fix/` pour une correction, `content/` pour un texte ou une photo, `chore/` pour la maintenance. Exemples : `feat/page-contact`, `content/realisation-paris`.
- Ne jamais committer ni pousser directement sur `main`, ne jamais fusionner sur `main` en local, ne jamais forcer un push sur `main`.
- Une nouvelle demande sans rapport avec la précédente va sur une nouvelle branche.

Pour savoir si la session tourne en local ou dans le cloud : la variable d'environnement `CLAUDE_CODE_REMOTE=true` indique une session cloud (claude.ai/code). Sinon, la session tourne sur l'ordinateur du propriétaire.

### 2. En local, sur l'ordinateur du propriétaire

1. Installer les dépendances si `node_modules/` est absent ou si `package.json` ou `package-lock.json` a changé : `npm install`.
2. Lancer le serveur de dev en arrière-plan, avec `npm run dev` ou `./start-server.sh`, et vérifier que http://localhost:3000 répond.
3. Ouvrir l'aperçu pour le propriétaire (`open http://localhost:3000` sur macOS) et **laisser le serveur tourner** pour qu'il voie les changements en direct (rechargement automatique).
4. Faire les modifications, puis indiquer quelle page ou section regarder.
5. Committer sur la branche au fil de l'eau, mais **ne pousser que lorsque le propriétaire dit que c'est validé**. Ce même message déclenche ensuite la PR et la mise en ligne (section 4).

### 3. Dans le cloud (claude.ai/code)

Le propriétaire ne peut pas accéder au localhost du conteneur. Après chaque série de modifications :

1. Vérifier que le build passe : `npm install` si besoin, puis `npm run build`. En cas d'échec, corriger avant de pousser.
2. Committer et pousser la branche : `git push -u origin <branche>`.
3. Donner l'**URL de preview Vercel de cette branche** :
   - URL de branche, stable et mise à jour à chaque push : `https://meubles-et-moi-site-git-<branche>-meublesetmoi.vercel.app`. Dans `<branche>`, remplacer `/` et les caractères spéciaux par `-`. Exemple : `content/realisation-paris` devient `meubles-et-moi-site-git-content-realisation-paris-meublesetmoi.vercel.app`. Vercel raccourcit les noms trop longs : en cas de doute, prendre l'URL exacte dans le déploiement.
   - Pour obtenir l'URL exacte et vérifier que le déploiement est en état `READY`, utiliser les outils Vercel (`list_deployments` filtré sur la branche, puis `get_deployment`). Si l'accès à l'équipe `meublesetmoi` est refusé, lancer `authorize_team_access` et donner le lien au propriétaire. Sinon, prendre l'URL dans le commentaire ou le statut que Vercel ajoute sur GitHub (`gh api repos/raphaelortega/meubles-et-moi-site/commits/<sha>/statuses`).
   - Si le déploiement échoue, lire les logs de build Vercel, corriger, pousser à nouveau et redonner l'URL.
4. Ne pas présenter le travail comme terminé tant que l'URL de preview n'a pas été donnée. Terminer en rappelant que rien n'est en ligne et qu'il suffit d'un message du type « on envoie » pour publier.

### 4. Validation, pull request et mise en ligne

Le propriétaire valide en un seul message, par exemple « Ok, les modifications me plaisent, on envoie », « c'est validé, on publie » ou « tu peux mettre en ligne ». Ce message vaut accord pour **ouvrir la pull request et la fusionner**, donc pour mettre en production. Il ne faut pas lui redemander de confirmer.

À la réception de ce message, pour la branche dont il vient de voir l'aperçu :
1. Ouvrir une pull request de la branche vers `main` (`gh pr create --base main` ; dans le cloud, où GraphQL est bloqué, utiliser `gh api repos/raphaelortega/meubles-et-moi-site/pulls --method POST`). Elle contient :
   - un titre clair en français ;
   - un résumé des changements visibles sur le site, puis des détails techniques (fichiers touchés) ;
   - l'URL de preview Vercel ;
   - les points restant à confirmer (valeurs provisoires, textes à valider).
2. Vérifier que la PR peut être fusionnée sans conflit, puis la fusionner (`gh api repos/raphaelortega/meubles-et-moi-site/pulls/<n>/merge --method PUT`).
3. Attendre que le déploiement de production Vercel soit terminé (statut du commit de fusion sur GitHub, ou outils Vercel), puis confirmer au propriétaire que c'est en ligne, avec le lien de la PR.
4. Si la PR contient encore des valeurs provisoires, le rappeler en une ligne **avant** de fusionner. S'il maintient sa validation, fusionner.

Règles strictes :
- **Pas de mise en ligne sans ce message de validation**, donné après qu'il a vu l'aperçu de ces changements. Une demande de modification (« change ça », « ajoute ça ») n'est jamais une validation.
- Une validation porte sur les changements qu'il vient de voir. Si d'autres modifications sont faites ensuite, il faut un nouvel aperçu et une nouvelle validation.
- En cas de doute sur la branche visée, ou si son message est ambigu, demander avant de fusionner.
- Après la fusion, toute nouvelle demande repart d'un `main` à jour, sur une nouvelle branche.
