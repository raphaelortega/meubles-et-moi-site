// « Importer mon plan » : lit le plan d'appartement envoyé par le client (image ou PDF) avec l'API Claude
// et renvoie les pièces sous forme de rectangles (voir lib/planImporte.ts).
// Accès au modèle : sur Vercel, par Vercel AI Gateway avec le jeton OIDC du projet (facturé sur le crédit
// AI Gateway du compte Vercel, aucune clé à gérer). Claude Opus, puis Claude Sonnet en secours.
// Si ANTHROPIC_API_KEY est renseignée, appel direct à l'API Anthropic à la place.
// Hors Vercel et sans clé, la route répond 503 et le bouton n'est pas affiché.
// Le fichier n'est ni stocké ni joint à la demande de devis.
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getVercelOidcToken } from '@vercel/oidc';
import { createHash, timingSafeEqual } from 'crypto';
import { SCHEMA_PLAN, PlanLu } from '@/lib/planImporte';

export const runtime = 'nodejs';
export const maxDuration = 300; // maximum du forfait Hobby (Fluid compute) ; une lecture prend en général moins d'une minute

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type TypeImage = (typeof TYPES_IMAGE)[number];
const TAILLE_MAX = 3_200_000; // octets décodés (limite de corps des fonctions Vercel : 4,5 Mo en base64)
const FICHIERS_MAX = 2; // un plan par niveau (duplex)

// Garde-fous de coût (en plus du crédit prépayé AI Gateway, sans recharge automatique) :
// - 3 lectures par visiteur, comptées dans un cookie ;
// - 3 lectures par adresse IP sur 24 h (par instance de fonction).
const PLANS_MAX = 3; // même valeur que PLANS_MAX dans lib/planImporte.ts
const PLANS_ILLIMITE = 999; // « restants » renvoyé avec l'accès sans limite
const COOKIE = 'mm_plans';
const FENETRE_MS = 24 * 60 * 60 * 1000;
const appels = new Map<string, number[]>();

/**
 * Accès sans limite réservé aux fondateurs : code secret choisi par eux dans la variable PLANS_CODE_ILLIMITE
 * (Vercel, 12 caractères au moins), envoyé par le navigateur dans l'en-tête x-mm-acces.
 * Les lectures restent payées (crédit AI Gateway ou Anthropic) : seul le compteur est levé.
 */
function accesIllimite(request: Request): boolean {
  const attendu = process.env.PLANS_CODE_ILLIMITE ?? '';
  const recu = request.headers.get('x-mm-acces') ?? '';
  if (attendu.length < 12 || !recu) return false;
  const h = (t: string) => createHash('sha256').update(t).digest();
  return timingSafeEqual(h(attendu), h(recu));
}

function appelsRecents(ip: string): number[] {
  const maintenant = Date.now();
  const recents = (appels.get(ip) ?? []).filter((t) => maintenant - t < FENETRE_MS);
  appels.set(ip, recents);
  if (appels.size > 5000) appels.clear();
  return recents;
}

function lireCompteur(request: Request): number {
  const m = (request.headers.get('cookie') ?? '').match(/(?:^|;\s*)mm_plans=(\d+)/);
  return m ? Math.min(99, Number(m[1])) : 0;
}

const cookieCompteur = (n: number) => `${COOKIE}=${n}; Path=/api/plan; Max-Age=${60 * 60 * 24 * 365}; HttpOnly; SameSite=Lax; Secure`;

const CONSIGNES = `Tu lis des plans d'appartements pour Meubles&moi, qui meuble des logements loués meublés.
On te donne un plan (photo, scan, capture ou PDF). Il faut le reproduire fidèlement, sans oublier aucune pièce ni aucun coin fonctionnel.

Méthode, dans l'ordre :
1. Relevé (champ releve) : parcours tout le plan et note chaque texte écrit (noms de pièces, surfaces en m², cotes) et chaque équipement dessiné (évier, plaques de cuisson, plan de travail, réfrigérateur, baignoire, douche, lavabo, WC, placards), avec sa position dans le logement. Note aussi l'échelle : cotes écrites, surfaces indiquées, ou à défaut une porte standard (≈ 0,80 m).
2. Découpe en pièces : chaque pièce est un rectangle aligné sur les axes de l'image, en mètres, origine au coin haut gauche du logement, x vers la droite, y vers le bas. Les rectangles se touchent comme sur le plan et ne se chevauchent pas : deux pièces voisines partagent exactement la même coordonnée de bord, sans espace pour l'épaisseur des murs. Une pièce en L devient deux rectangles portant le même nom. Les surfaces indiquées sur le plan doivent être respectées (largeur × profondeur ≈ surface écrite).
3. Vérification : chaque nom de pièce écrit sur le plan et chaque zone équipée du relevé correspond à un rectangle.

Types :
- cuisine : toute zone de cuisine, y compris une cuisine ouverte, un coin cuisine ou une kitchenette dans le séjour d'un studio. Dès que le plan écrit « Cuisine », « Kitchenette », « Coin cuisine », ou dessine un évier, des plaques ou un plan de travail, crée un rectangle cuisine séparé qui couvre cette zone (le plan de travail et l'espace devant, en général 1,5 à 3 m sur 1,8 à 3 m). Le séjour occupe le reste de la pièce.
- sejour : séjour, salon, pièce de vie, pièce principale d'un studio (hors coin cuisine).
- chambre ; sdb (salle de bains ou salle d'eau : baignoire, douche ou lavabo dessinés) ; wc (WC séparés) ; entree ; couloir (dégagement) ; bureau ; autre (dressing, cellier, buanderie, placard…).
- Logement sur plusieurs niveaux (duplex, triplex, mezzanine), qu'ils soient dans plusieurs fichiers, plusieurs pages ou plusieurs dessins côte à côte : niveau 0 pour le plus bas, 1 au-dessus, etc., et un nom par niveau dans niveaux (« Rez-de-chaussée », « Étage », « Mezzanine »…, comme sur le plan). Chaque niveau a ses propres coordonnées : origine au coin haut gauche de ce niveau. Ne mélange jamais les pièces de deux niveaux dans un même repère. Logement de plain-pied : un seul niveau, numéro 0.
- escalier : la trémie de l'escalier, sur chaque niveau où il est dessiné (rectangle de sa taille, souvent 0,9 à 1 m sur 2,5 à 3 m).
- exterieur : balcon, terrasse, loggia. Dessine-le comme une pièce, collé au logement du côté où il est sur le plan, avec ses dimensions (souvent 1 à 2 m de profondeur). Nom court : « Balcon », « Terrasse » ou « Loggia ».
- Ignore jardins, caves, parkings et parties communes.
- indices : pour chaque pièce, le texte et les équipements qui justifient son type.
- Fenêtres et portes-fenêtres : mur (haut, bas, gauche, droite de la pièce), position du centre en mètres depuis le début du mur (depuis la gauche pour haut et bas, depuis le haut pour gauche et droite), largeur en mètres.
- Ouvertures (portes et passages), pour chaque pièce : regarde où les murs s'arrêtent vraiment sur le plan. porte : porte battante (arc de cercle dessiné), notée une seule fois, dans la pièce où le battant s'ouvre. passage : ouverture sans porte dans un mur. ouvert : il n'y a pas de mur du tout sur ce côté (couloir ou entrée ouverts sur le séjour, cuisine ouverte) ; à noter dans l'une des deux pièces. entree : la porte d'entrée du logement, sur un mur extérieur ou palier. mur, position du centre et largeur comme pour les fenêtres. Un côté sans ouverture est un mur plein. Vérifie en particulier l'entrée et les couloirs : quand ils donnent sans porte sur le séjour, la cuisine ou un autre dégagement, note ouvert (ou passage si le mur n'est ouvert qu'en partie). N'invente jamais un mur qui n'est pas dessiné sur le plan.
- Noms courts en français, comme sur le plan (« Séjour », « Cuisine », « Chambre 1 », « Salle d'eau »…).
- Si l'image n'est pas un plan de logement lisible, mets lisible à false, pieces vide, et explique pourquoi dans message.
- message : une phrase courte pour le client, par exemple ce que tu as dû estimer. Pas de chiffres inventés présentés comme sûrs.`;

// Coupure d'urgence : NEXT_PUBLIC_IMPORT_PLAN=non sur Vercel masque le bouton et ferme la route
const lectureActive = () => process.env.NEXT_PUBLIC_IMPORT_PLAN !== 'non' && Boolean(process.env.ANTHROPIC_API_KEY || process.env.VERCEL);

const GATEWAY = 'https://ai-gateway.vercel.sh';

/**
 * Claude Opus lit le plan ; Claude Sonnet prend le relais s'il refuse ou ne répond pas à temps.
 * Seul Anthropic est cité dans la politique de confidentialité : ne pas ajouter d'autre fournisseur sans la mettre à jour.
 */
const MODELES_GATEWAY = ['anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-5.5'];
const MODELES_DIRECTS = ['claude-opus-5-5', 'claude-sonnet-5-5'];

/** Extrait l'objet JSON d'une réponse texte (au cas où le modèle ajoute du texte autour) */
function lireJson(texte: string): PlanLu {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  return JSON.parse(debut >= 0 && fin > debut ? texte.slice(debut, fin + 1) : texte) as PlanLu;
}

/** Le site n'affiche « Importer mon plan » que si la lecture est activée (clé présente) */
export async function GET(request: Request) {
  const illimite = accesIllimite(request);
  const restants = illimite ? PLANS_ILLIMITE : Math.max(0, PLANS_MAX - lireCompteur(request));
  return NextResponse.json({ actif: lectureActive(), restants, illimite }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!lectureActive()) {
    return NextResponse.json({ erreur: "La lecture automatique des plans n'est pas encore activée." }, { status: 503 });
  }

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'inconnue';
  const illimite = accesIllimite(request);
  const deja = illimite ? 0 : lireCompteur(request);
  const recents = illimite ? [] : appelsRecents(ip);
  if (deja >= PLANS_MAX || recents.length >= PLANS_MAX) {
    return NextResponse.json(
      { erreur: `Vous avez déjà importé ${PLANS_MAX} plans. Pour un autre logement, choisissez le type de logement ou appelez-nous.`, restants: 0 },
      { status: 429 },
    );
  }

  // un ou deux fichiers (logement sur deux niveaux : un plan par étage)
  let fichiers: { type: string; donnees: string }[];
  try {
    const corps = await request.json();
    const liste = Array.isArray(corps?.fichiers) ? corps.fichiers : [corps];
    fichiers = liste.slice(0, FICHIERS_MAX + 1).map((f: { type?: unknown; donnees?: unknown }) => ({ type: String(f?.type ?? ''), donnees: String(f?.donnees ?? '') }));
  } catch {
    return NextResponse.json({ erreur: 'Fichier illisible.' }, { status: 400 });
  }
  if (fichiers.length === 0 || fichiers.length > FICHIERS_MAX) {
    return NextResponse.json({ erreur: `Envoyez un ou ${FICHIERS_MAX} fichiers.` }, { status: 400 });
  }
  for (const f of fichiers) {
    if (f.type !== 'application/pdf' && !(TYPES_IMAGE as readonly string[]).includes(f.type)) {
      return NextResponse.json({ erreur: 'Format non pris en charge. Envoyez une image (JPG, PNG) ou un PDF.' }, { status: 400 });
    }
    if (!f.donnees || !/^[A-Za-z0-9+/=]+$/.test(f.donnees)) return NextResponse.json({ erreur: 'Fichier illisible.' }, { status: 400 });
  }
  if (fichiers.reduce((t, f) => t + (f.donnees.length * 3) / 4, 0) > TAILLE_MAX) {
    return NextResponse.json({ erreur: 'Fichiers trop lourds (3 Mo maximum au total).' }, { status: 400 });
  }

  const contenu: Anthropic.ContentBlockParam[] = [];
  fichiers.forEach((f, i) => {
    if (fichiers.length > 1) contenu.push({ type: 'text', text: `Fichier ${i + 1} sur ${fichiers.length} :` });
    contenu.push(
      f.type === 'application/pdf'
        ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.donnees } }
        : { type: 'image', source: { type: 'base64', media_type: f.type as TypeImage, data: f.donnees } },
    );
  });
  contenu.push({
    type: 'text',
    text: fichiers.length > 1
      ? "Voici le plan du logement en plusieurs fichiers (en général un par niveau). Décris ses pièces, niveau par niveau."
      : 'Voici le plan du logement. Décris ses pièces.',
  });
  const format = { type: 'json_schema' as const, schema: SCHEMA_PLAN as unknown as Record<string, unknown> };

  // la tentative est comptée dès maintenant : une lecture coûte, même si elle échoue
  if (!illimite) recents.push(Date.now());
  const restants = illimite ? PLANS_ILLIMITE : Math.max(0, PLANS_MAX - deja - 1);
  type Resultat = { corps: Record<string, unknown>; status: number };
  const repondre = (corps: Record<string, unknown>, status = 200): Resultat => ({ corps, status });

  const lire = async (): Promise<Resultat> => {
  try {
    let client: Anthropic;
    let modeles: string[];
    if (process.env.ANTHROPIC_API_KEY) {
      client = new Anthropic();
      modeles = MODELES_DIRECTS;
    } else {
      client = new Anthropic({ apiKey: await getVercelOidcToken(), baseURL: GATEWAY });
      modeles = MODELES_GATEWAY;
    }

    // Chaque essai a sa propre limite de temps, pour qu'un modèle lent ne bloque pas les suivants
    const finMax = Date.now() + (maxDuration - 15) * 1000;
    const delai = () => Math.max(5_000, Math.min(210_000, finMax - Date.now()));

    /** Une demande à un modèle : renvoie le plan lu, ou null si la réponse est inutilisable */
    const demander = async (modele: string): Promise<PlanLu | null> => {
      // effort élevé : la lecture d'un plan demande de bien raisonner sur l'espace ; streaming pour la longue réflexion
      const reponse = await client.messages
        .stream(
          { model: modele, max_tokens: 32000, system: CONSIGNES, messages: [{ role: 'user', content: contenu }], output_config: { effort: 'high', format } },
          { timeout: delai(), maxRetries: 0 },
        )
        .finalMessage();
      const texte = reponse.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text ?? '';
      console.info('Lecture du plan :', reponse.model, reponse.stop_reason, reponse.usage.input_tokens, reponse.usage.output_tokens,
        reponse.content.map((b) => b.type).join('+'), texte.length);
      if (reponse.stop_reason === 'refusal' || reponse.stop_reason === 'max_tokens') return null;
      try {
        return lireJson(texte);
      } catch {
        console.warn('Lecture du plan : JSON illisible', reponse.model);
        return null;
      }
    };

    let plan: PlanLu | null = null;
    for (let i = 0; i < modeles.length && !plan && Date.now() < finMax - 10_000; i++) {
      const modele = modeles[i];
      const dernier = i === modeles.length - 1;
      try {
        plan = await demander(modele);
      } catch (e) {
        if (dernier || !(e instanceof Anthropic.APIError) || e instanceof Anthropic.RateLimitError) throw e;
        // APIConnectionTimeoutError hérite d'APIError : on passe aussi au modèle suivant
        console.warn('Lecture du plan : modèle refusé ou trop lent', modele, e.status, e.message);
      }
    }
    if (!plan) return repondre({ erreur: "Nous n'avons pas pu lire ce plan." }, 422);
    return repondre({ plan });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return repondre({ erreur: 'Service très demandé. Réessayez dans une minute.' }, 429);
    }
    if (e instanceof Anthropic.APIError) {
      console.error('Lecture du plan : erreur API', e.status, e.message);
    } else {
      console.error('Lecture du plan : erreur', e);
    }
    return repondre({ erreur: "Nous n'avons pas pu lire ce plan pour le moment." }, 502);
  }
  };

  // La lecture prend une à trois minutes. On répond tout de suite et on envoie un espace toutes les
  // 5 s : sans cela, certains navigateurs (Safari, mobiles) coupent la connexion restée muette et la
  // page affiche « Failed to fetch » alors que la lecture a réussi. Le JSON final arrive à la fin
  // (les espaces en tête ne gênent pas JSON.parse) ; le vrai statut est dans le champ `statut`.
  const encodeur = new TextEncoder();
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      const battement = setInterval(() => {
        try { controleur.enqueue(encodeur.encode(' ')); } catch { /* connexion fermée */ }
      }, 5_000);
      let r: Resultat;
      try {
        r = await lire();
      } catch (e) {
        console.error('Lecture du plan : erreur', e);
        r = repondre({ erreur: "Nous n'avons pas pu lire ce plan pour le moment." }, 502);
      }
      clearInterval(battement);
      try {
        controleur.enqueue(encodeur.encode(JSON.stringify({ ...r.corps, restants, statut: r.status })));
        controleur.close();
      } catch { /* le visiteur a quitté la page */ }
    },
  });
  return new Response(flux, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
      ...(illimite ? {} : { 'Set-Cookie': cookieCompteur(deja + 1) }),
    },
  });
}
