// « Importer mon plan » : lit le plan d'appartement envoyé par le client (image ou PDF) avec l'API Claude
// et renvoie les pièces sous forme de rectangles (voir lib/planImporte.ts).
// Accès au modèle : sur Vercel, par Vercel AI Gateway avec le jeton OIDC du projet (facturé sur le compte
// Vercel, aucune clé à gérer). Claude en priorité ; si le compte n'y a pas accès (crédit gratuit), un modèle
// Google ou OpenAI accessible. Si ANTHROPIC_API_KEY est renseignée, appel direct à l'API Anthropic à la place.
// Hors Vercel et sans clé, la route répond 503 et le bouton n'est pas affiché.
// Le fichier n'est ni stocké ni joint à la demande de devis.
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getVercelOidcToken } from '@vercel/oidc';
import { SCHEMA_PLAN, PlanLu } from '@/lib/planImporte';

export const runtime = 'nodejs';
export const maxDuration = 300; // maximum du forfait Hobby (Fluid compute) ; une lecture prend en général moins d'une minute

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type TypeImage = (typeof TYPES_IMAGE)[number];
const TAILLE_MAX = 3_200_000; // octets décodés (limite de corps des fonctions Vercel : 4,5 Mo en base64)

// Limite simple par adresse IP (par instance) pour éviter qu'on abuse de la route
const appels = new Map<string, number[]>();
const FENETRE_MS = 10 * 60 * 1000;
const APPELS_MAX = 6;

function tropDAppels(ip: string): boolean {
  const maintenant = Date.now();
  const recents = (appels.get(ip) ?? []).filter((t) => maintenant - t < FENETRE_MS);
  recents.push(maintenant);
  appels.set(ip, recents);
  if (appels.size > 5000) appels.clear();
  return recents.length > APPELS_MAX;
}

const CONSIGNES = `Tu lis des plans d'appartements pour Meubles&moi, qui meuble des logements loués meublés.
On te donne un plan (photo, scan, capture ou PDF). Il faut le reproduire fidèlement, sans oublier aucune pièce ni aucun coin fonctionnel.

Méthode, dans l'ordre :
1. Relevé (champ releve) : parcours tout le plan et note chaque texte écrit (noms de pièces, surfaces en m², cotes) et chaque équipement dessiné (évier, plaques de cuisson, plan de travail, réfrigérateur, baignoire, douche, lavabo, WC, placards), avec sa position dans le logement. Note aussi l'échelle : cotes écrites, surfaces indiquées, ou à défaut une porte standard (≈ 0,80 m).
2. Découpe en pièces : chaque pièce est un rectangle aligné sur les axes de l'image, en mètres, origine au coin haut gauche du logement, x vers la droite, y vers le bas. Les rectangles se touchent comme sur le plan et ne se chevauchent pas. Une pièce en L devient deux rectangles portant le même nom. Les surfaces indiquées sur le plan doivent être respectées (largeur × profondeur ≈ surface écrite).
3. Vérification : chaque nom de pièce écrit sur le plan et chaque zone équipée du relevé correspond à un rectangle.

Types :
- cuisine : toute zone de cuisine, y compris une cuisine ouverte, un coin cuisine ou une kitchenette dans le séjour d'un studio. Dès que le plan écrit « Cuisine », « Kitchenette », « Coin cuisine », ou dessine un évier, des plaques ou un plan de travail, crée un rectangle cuisine séparé qui couvre cette zone (le plan de travail et l'espace devant, en général 1,5 à 3 m sur 1,8 à 3 m). Le séjour occupe le reste de la pièce.
- sejour : séjour, salon, pièce de vie, pièce principale d'un studio (hors coin cuisine).
- chambre ; sdb (salle de bains ou salle d'eau : baignoire, douche ou lavabo dessinés) ; wc (WC séparés) ; entree ; couloir (dégagement) ; bureau ; autre (dressing, cellier, buanderie, placard…).
- Ignore balcons, terrasses, loggias, jardins, caves et parkings.
- indices : pour chaque pièce, le texte et les équipements qui justifient son type.
- Fenêtres et portes-fenêtres : mur (haut, bas, gauche, droite de la pièce), position du centre en mètres depuis le début du mur (depuis la gauche pour haut et bas, depuis le haut pour gauche et droite), largeur en mètres.
- Noms courts en français, comme sur le plan (« Séjour », « Cuisine », « Chambre 1 », « Salle d'eau »…).
- Si l'image n'est pas un plan de logement lisible, mets lisible à false, pieces vide, et explique pourquoi dans message.
- message : une phrase courte pour le client, par exemple ce que tu as dû estimer. Pas de chiffres inventés présentés comme sûrs.`;

// Désactivé tant que NEXT_PUBLIC_IMPORT_PLAN ne vaut pas « oui » (lecture pas assez fiable, voir ComposerProjet)
const lectureActive = () => process.env.NEXT_PUBLIC_IMPORT_PLAN === 'oui' && Boolean(process.env.ANTHROPIC_API_KEY || process.env.VERCEL);

const GATEWAY = 'https://ai-gateway.vercel.sh';

/**
 * Modèles préférés pour lire un plan, dans l'ordre. Claude d'abord (crédit payant nécessaire),
 * puis les modèles du crédit gratuit Vercel qui lisent bien les images et les PDF.
 */
const PREFERES = [
  'anthropic/claude-opus-5.5',
  'anthropic/claude-sonnet-5.5',
  'anthropic/claude-haiku-5.5',
  'google/gemini-2.5-flash',
  'openai/gpt-5.2',
  'openai/gpt-5',
];
// Seuls ces fournisseurs sont cités dans la politique de confidentialité : ne pas en ajouter sans la mettre à jour
const FOURNISSEURS = ['anthropic', 'google', 'openai'];

type ModeleCatalogue = {
  id: string;
  type?: string;
  tags?: string[];
  modalities?: { input?: string[] };
  model_eligibility?: { status?: string };
};

let cacheEligibles: { quand: number; ids: ModeleCatalogue[] } | null = null;

/**
 * Modèles que le compte Vercel a le droit d'utiliser (le crédit gratuit n'ouvre pas tous les modèles).
 * Renvoie null si la liste n'a pas pu être lue.
 */
async function modelesEligibles(jeton: string): Promise<ModeleCatalogue[] | null> {
  if (cacheEligibles && Date.now() - cacheEligibles.quand < 10 * 60 * 1000) return cacheEligibles.ids;
  try {
    const r = await fetch(`${GATEWAY}/v1/models?include_availability`, {
      headers: { Authorization: `Bearer ${jeton}` },
      cache: 'no-store',
    });
    if (!r.ok) {
      console.warn('Lecture du plan : catalogue illisible', r.status);
      return null;
    }
    const corps = (await r.json()) as { data?: ModeleCatalogue[] };
    const ids = (corps.data ?? []).filter((m) => m.type === 'language' && m.model_eligibility?.status === 'eligible');
    cacheEligibles = { quand: Date.now(), ids };
    return ids;
  } catch (e) {
    console.warn('Lecture du plan : catalogue illisible', e);
    return null;
  }
}

/** Ordre d'essai des modèles : les préférés s'ils sont accessibles, puis les autres modèles capables de lire le fichier */
function ordreModeles(eligibles: ModeleCatalogue[] | null, estPdf: boolean): string[] {
  if (!eligibles) return PREFERES;
  const litLeFichier = (m: ModeleCatalogue) => {
    const entrees = m.modalities?.input ?? [];
    const tags = m.tags ?? [];
    const image = entrees.includes('image') || tags.includes('vision');
    return estPdf ? image && (entrees.includes('pdf') || tags.includes('file-input')) : image;
  };
  const ok = eligibles.filter((m) => litLeFichier(m) && FOURNISSEURS.includes(m.id.split('/')[0]) && !/batch|fast|image|gemma|codex|thinking|o1|o3|pro/i.test(m.id));
  const rang = (id: string) => {
    const p = PREFERES.indexOf(id);
    if (p >= 0) return p;
    const f = FOURNISSEURS.indexOf(id.split('/')[0]);
    // Petites versions (lite, mini, nano) en dernier recours pour chaque fournisseur
    return 10 + f + (/-(lite|mini|nano)\b/i.test(id) ? 0.5 : 0);
  };
  const ids = ok.map((m) => m.id).sort((a, b) => rang(a) - rang(b) || b.localeCompare(a));
  console.info('Lecture du plan : modèles accessibles', ids.slice(0, 12).join(', ') || 'aucun');
  return ids.length ? ids.slice(0, 3) : PREFERES;
}

/** Extrait l'objet JSON d'une réponse texte (au cas où le modèle ajoute du texte autour) */
function lireJson(texte: string): PlanLu {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  return JSON.parse(debut >= 0 && fin > debut ? texte.slice(debut, fin + 1) : texte) as PlanLu;
}

/** Le site n'affiche « Importer mon plan » que si la lecture est activée (clé présente) */
export async function GET() {
  return NextResponse.json({ actif: lectureActive() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!lectureActive()) {
    return NextResponse.json({ erreur: "La lecture automatique des plans n'est pas encore activée." }, { status: 503 });
  }

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'inconnue';
  if (tropDAppels(ip)) {
    return NextResponse.json({ erreur: 'Trop de plans envoyés en peu de temps. Réessayez dans quelques minutes.' }, { status: 429 });
  }

  let type: string;
  let donnees: string;
  try {
    const corps = await request.json();
    type = String(corps?.type ?? '');
    donnees = String(corps?.donnees ?? '');
  } catch {
    return NextResponse.json({ erreur: 'Fichier illisible.' }, { status: 400 });
  }
  const estPdf = type === 'application/pdf';
  if (!estPdf && !(TYPES_IMAGE as readonly string[]).includes(type)) {
    return NextResponse.json({ erreur: 'Format non pris en charge. Envoyez une image (JPG, PNG) ou un PDF.' }, { status: 400 });
  }
  if (!donnees || !/^[A-Za-z0-9+/=]+$/.test(donnees) || (donnees.length * 3) / 4 > TAILLE_MAX) {
    return NextResponse.json({ erreur: 'Fichier trop lourd (3 Mo maximum).' }, { status: 400 });
  }

  const fichier: Anthropic.ContentBlockParam = estPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: donnees } }
    : { type: 'image', source: { type: 'base64', media_type: type as TypeImage, data: donnees } };

  const contenu: Anthropic.ContentBlockParam[] = [fichier, { type: 'text', text: 'Voici le plan du logement. Décris ses pièces.' }];
  const format = { type: 'json_schema' as const, schema: SCHEMA_PLAN as unknown as Record<string, unknown> };

  try {
    let client: Anthropic;
    let modeles: string[];
    if (process.env.ANTHROPIC_API_KEY) {
      client = new Anthropic();
      modeles = ['claude-opus-5-5'];
    } else {
      const jeton = await getVercelOidcToken();
      client = new Anthropic({ apiKey: jeton, baseURL: GATEWAY });
      modeles = ordreModeles(await modelesEligibles(jeton), estPdf);
    }

    // Chaque essai a sa propre limite de temps, pour qu'un modèle lent ne bloque pas les suivants
    const finMax = Date.now() + (maxDuration - 15) * 1000;
    const delai = () => Math.max(5_000, Math.min(150_000, finMax - Date.now()));
    const consigneJson = `${CONSIGNES}\n\nRéponds uniquement avec un objet JSON conforme à ce schéma, sans texte autour :\n${JSON.stringify(SCHEMA_PLAN)}`;

    /** Une demande à un modèle : renvoie le plan lu, ou null si la réponse est inutilisable */
    const demander = async (modele: string, params: Partial<Anthropic.MessageCreateParamsNonStreaming>): Promise<PlanLu | null> => {
      const reponse = await client.messages.create(
        { model: modele, max_tokens: 16000, system: CONSIGNES, messages: [{ role: 'user', content: contenu }], ...params },
        { timeout: delai(), maxRetries: 0 },
      );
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
      const claude = modele.startsWith('anthropic/') || modele.startsWith('claude-');
      const dernier = i === modeles.length - 1;
      try {
        if (claude) {
          plan = await demander(modele, { output_config: { effort: 'medium', format } });
        } else {
          // Autres fournisseurs : réflexion limitée (sans limite la réponse peut être tronquée, sans réflexion
          // la lecture est trop superficielle), format structuré si possible
          try {
            plan = await demander(modele, { output_config: { format }, thinking: { type: 'enabled', budget_tokens: 6000 } });
          } catch (e) {
            if (!(e instanceof Anthropic.BadRequestError)) throw e;
            console.warn('Lecture du plan : paramètres refusés', modele, e.message);
            plan = await demander(modele, { system: consigneJson });
          }
        }
      } catch (e) {
        if (dernier || !(e instanceof Anthropic.APIError) || e instanceof Anthropic.RateLimitError) throw e;
        // APIConnectionTimeoutError hérite d'APIError : on passe aussi au modèle suivant
        console.warn('Lecture du plan : modèle refusé ou trop lent', modele, e.status, e.message);
      }
    }
    if (!plan) {
      return NextResponse.json({ erreur: "Nous n'avons pas pu lire ce plan." }, { status: 422 });
    }
    return NextResponse.json({ plan });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ erreur: 'Service très demandé. Réessayez dans une minute.' }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error('Lecture du plan : erreur API', e.status, e.message);
    } else {
      console.error('Lecture du plan : erreur', e);
    }
    return NextResponse.json({ erreur: "Nous n'avons pas pu lire ce plan pour le moment." }, { status: 502 });
  }
}
