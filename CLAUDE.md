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
- `app/fiche/[id]/page.tsx` : fiche projet (tableau des meubles, photos, bouton vers la 3D), non indexée, interdite dans `app/robots.ts`
- `app/api/plan/route.ts` (lecture d'un plan importé), `app/api/photo/route.ts` (photos d'inspiration), `app/api/fiche/route.ts` (fiches projet)
- `app/api/quote/route.ts` : route API qui envoie les demandes de devis par e-mail (Resend, Brevo ou Formspree)
- `app/api/recap/route.ts` + `lib/recapEmail.ts` : e-mail récapitulatif envoyé au client après sa demande (meubles par pièce, photos, liens fiche et 3D). Envoyé par Brevo (`BREVO_API_KEY`, domaine meubles-et-moi.fr authentifié le 15/12/2026, clé « site recap » à accès restreint aux e-mails transactionnels), Resend en secours ; expéditeur `EMAIL_RECAP_FROM` (`Meubles&moi <r.ortega@meubles-et-moi.fr>`). Sans clé, rien n'est envoyé et le devis part quand même. **La clé Brevo expire le 15/12/2027, ou après 90 jours sans envoi** : la recréer dans Brevo (SMTP et API → Clés API) et la remplacer dans Vercel. `lib/fiche.ts` : lecture d'une fiche et regroupement par pièce.
- `components/` : une section du site par fichier.
- `data/` : sources uniques des contenus chiffrés et répétés : `co2.ts` (CO₂e évité), `realisations.ts` (carrousel), `faq.ts` (FAQ affichée et JSON-LD).
- `components/composer/`, `data/catalogue.ts`, `lib/plan3d.ts`, `lib/iso3d.ts`, `lib/modeles3d.ts`, `lib/planImporte.ts`, `lib/projet.ts`, `lib/partage.ts` : configurateur « Composer mon projet » (étape Meubles de `QuoteModal`) avec plan 3D isométrique et import de plan. Catalogue volontairement simple : pas d'électroménager, rien qui demande perçage ou travaux, couleurs courantes en seconde main.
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
- Retouches réservées au téléphone : utiliser les variantes `max-sm:` / `sm:` de Tailwind pour ne pas changer l'affichage ordinateur, et comparer des captures avant/après (Playwright, 375×667, 430×932, 768, 1440).
- Tests Playwright : bloquer `facebook|formspree|supabase|_vercel|vercel-insights|vercel-scripts` et ne jamais envoyer le formulaire de devis (pas de faux leads ni de faux événements Pixel). Serveur de test sur un autre port (ex. 3100).
- Dans le cloud, formspree.io, vercel.com et les aperçus `*.vercel.app` ne sont pas joignables : vérifier les déploiements avec les outils Vercel ou `gh api …/statuses`. Les journaux d'exécution Vercel ne remontent qu'à 1 h (offre Hobby).
- Nom de branche long : Vercel raccourcit l'adresse d'aperçu (ex. `…-git-feat-brouillon-et-p-63955a-…`). Toujours donner l'alias exact lu avec `get_deployment` (champ `alias`), et préférer des noms de branche courts.
- Le rond noir sur les aperçus est la barre d'outils Vercel (absente en production). On peut la masquer pour une branche avec la variable `VERCEL_PREVIEW_FEEDBACK_ENABLED=0` (Preview, branche ciblée).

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

## État du projet (mis à jour le 15 décembre 2026)

### Fonctionnement de « Estimer mon projet » (`components/QuoteModal.tsx`)

1. **Logement** : type de bien (Studio, T1 à T4, « T5 et plus ») et surface (15 à 200 m²) **indépendants** ; ambiance, équipements déjà en place. Sur téléphone, le bouton « Choisir mes meubles » reste fixé en bas, avec un conseil d'utiliser un ordinateur.
2. **Meubles** (`ComposerProjet`) : plan 3D isométrique (plan type selon le type de bien, ou plan importé), catalogue avec vignettes, glisser-déposer, déplacement entre pièces, Ctrl+Z / Ctrl+Maj+Z, liste minimale du décret, jusqu'à 3 photos d'inspiration par meuble, partage par lien avec versions. Version téléphone : barre d'icônes, menu « … », zoom vertical, aide refermable (`mm_aide_plan_vue`), onglets collants.
3. **Coordonnées** : envoi direct du navigateur vers 2 formulaires Formspree (`xwlpkbqg` → r.ortega@, `mwlpkbwj` → m.aucourt@). L'e-mail commence par le lien court de la **fiche projet** (`/fiche/<id>`), puis la liste en texte.

- **Brouillon** : tout le projet est gardé dans le navigateur (`mm_projet_meubles`, `mm_plan_importe`, `mm_versions_projet`, `mm_brouillon_devis` : surface, type, ambiance, équipements, étape ; jamais les coordonnées). L'enregistrement ne démarre qu'après relecture du brouillon (`projetCharge`), sinon il l'écrase. Bouton « Recommencer » à l'étape 1.
- **« Partager »** crée une fiche projet (lien court) ; repli sur le lien long `/#projet=…` si le stockage échoue.
- **Stockage Vercel Blob** `meubles-et-moi-inspirations` (`store_4SunVLVPtgOJn6YF`, Paris) : `inspirations/…` (photos) et `fiches/projet-<id>.txt` (projet compressé), suppression auto après 365 jours.

### Fait pendant la session du 13 au 15 décembre 2026 (PR #11 à #14, toutes fusionnées)

- **#11 Composer mon projet** : plan 3D, catalogue et vignettes, import de plan (3 par visiteur), glisser-déposer, Ctrl+Z, changement de pièce, photos d'inspiration (Vercel Blob), partage par lien et versions, version téléphone de l'étape Meubles, bouton fixe à l'étape 1 sur téléphone.
- **#12 Fiche projet** : page `/fiche/<id>` (tableau + photos + lien 3D) et lien court en tête de l'e-mail de devis.
- **#13 SEO de l'accueil** : title, meta description, Hero (H1 sur 3 lignes sur ordinateur), piliers, étape 01, FAQ LMNP, réalisation de Lyon en premier, espace réduit avant « Comment ça marche ». Textes fournis par les fondateurs.
- **#14** : brouillon complet, « Partager » vers la fiche projet, type de bien et surface indépendants.
- Politique de confidentialité mise à jour (photos d'inspiration, fiche projet, brouillon).

### Reste à faire / à vérifier

- **`PLANS_CODE_ILLIMITE`** n'existe qu'en Preview : la propriétaire doit l'ajouter en Production dans Vercel (valeur masquée, Claude ne peut pas la copier), puis redéployer. Accès : `https://www.meubles-et-moi.fr/?acces-plans=<code>`, une fois par navigateur.
- **À vérifier sur le site en ligne** : création réelle d'une fiche via « Partager » et via une demande de devis (testée seulement en local avec réponse simulée) ; envoi réel d'une photo.
- **Textes SEO à préciser** (signalé aux fondateurs, non corrigé) : « inventaire conforme au décret n° 2015-981 » est approximatif (le décret fixe le mobilier minimum, l'inventaire vient de la loi de 1989) ; meta description d'environ 220 caractères (Google coupe vers 155) ; pilier 01 garde « Moins cher que l'équivalent neuf » et l'icône tirelire.
- **E-mails de devis** : Formspree n'envoie que du texte. Pour un vrai e-mail HTML (tableau et photos dans l'e-mail), proposer Resend (DNS de meubles-et-moi.fr à configurer).
- **Branche `feat/realisations-simulation-vide`** (curseur « pièce vidée » sur les réalisations) : jamais validée, en attente de la décision des fondateurs. Ne pas fusionner sans aperçu et validation.
- **Branche `chore/workflow-claude-md`** : ancienne version de ce fichier, dépassée. Ne pas la fusionner (elle effacerait des consignes) ; elle peut être supprimée.
