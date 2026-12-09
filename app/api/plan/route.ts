// « Importer mon plan » : lit le plan d'appartement envoyé par le client (image ou PDF) avec l'API Claude
// et renvoie les pièces sous forme de rectangles (voir lib/planImporte.ts).
// Accès au modèle : sur Vercel, par Vercel AI Gateway avec le jeton OIDC du projet (facturé sur le compte
// Vercel, aucune clé à gérer). Si ANTHROPIC_API_KEY est renseignée, appel direct à l'API Anthropic à la place.
// Hors Vercel et sans clé, la route répond 503 et le bouton n'est pas affiché.
// Le fichier n'est ni stocké ni joint à la demande de devis.
import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getVercelOidcToken } from '@vercel/oidc';
import { SCHEMA_PLAN, PlanLu } from '@/lib/planImporte';

export const runtime = 'nodejs';
export const maxDuration = 60;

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
On te donne un plan (photo, scan, capture ou PDF). Décris chaque pièce comme un rectangle aligné sur les axes de l'image :
- Repère : origine au coin haut gauche du logement, x vers la droite, y vers le bas, en mètres.
- Utilise les cotes et surfaces écrites sur le plan quand il y en a. Sinon, estime l'échelle avec une porte standard (≈ 0,80 m) ou une surface indiquée.
- Les rectangles se touchent comme sur le plan et ne se chevauchent pas. Une pièce en L devient deux rectangles portant le même nom.
- Types : sejour (séjour, salon, pièce de vie, cuisine ouverte comprise si elle n'est pas séparable), cuisine (cuisine séparée ou coin cuisine nettement délimité), chambre, sdb (salle de bains ou salle d'eau), wc, entree, couloir (dégagement), bureau, autre (dressing, cellier, buanderie, placard…).
- Ignore balcons, terrasses, loggias, jardins, caves et parkings.
- Fenêtres et portes-fenêtres : mur (haut, bas, gauche, droite de la pièce), position du centre en mètres depuis le début du mur (depuis la gauche pour haut et bas, depuis le haut pour gauche et droite), largeur en mètres.
- Noms courts en français, comme sur le plan (« Séjour », « Chambre 1 », « Salle d'eau »…).
- Si l'image n'est pas un plan de logement lisible, mets lisible à false, pieces vide, et explique pourquoi dans message.
- message : une phrase courte pour le client, par exemple ce que tu as dû estimer. Pas de chiffres inventés présentés comme sûrs.`;

const lectureActive = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.VERCEL);

/**
 * Client Claude : API Anthropic si une clé est fournie, sinon Vercel AI Gateway (jeton OIDC du projet).
 * Sur la Gateway, les modèles sont essayés dans l'ordre : le crédit gratuit de Vercel ne donne pas accès
 * à tous les modèles (erreur 403), on passe alors au suivant.
 */
async function clientClaude(): Promise<{ client: Anthropic; modeles: string[] }> {
  if (process.env.ANTHROPIC_API_KEY) return { client: new Anthropic(), modeles: ['claude-opus-5-5'] };
  const client = new Anthropic({ apiKey: await getVercelOidcToken(), baseURL: 'https://ai-gateway.vercel.sh' });
  return { client, modeles: ['anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5'] };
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

  try {
    const { client, modeles } = await clientClaude();
    let reponse: Anthropic.Message | null = null;
    for (let i = 0; i < modeles.length; i++) {
      const modele = modeles[i];
      try {
        reponse = await client.messages.create({
          model: modele,
          max_tokens: 16000,
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA_PLAN as unknown as Record<string, unknown> } },
          system: CONSIGNES,
          messages: [{ role: 'user', content: [fichier, { type: 'text', text: 'Voici le plan du logement. Décris ses pièces.' }] }],
        });
        break;
      } catch (e) {
        // Modèle non accessible avec ce compte : on essaie le suivant
        if (e instanceof Anthropic.PermissionDeniedError && i < modeles.length - 1) {
          console.warn('Lecture du plan : modèle refusé', modele, e.message);
          continue;
        }
        throw e;
      }
    }
    if (!reponse) throw new Error('Aucun modèle disponible');

    if (reponse.stop_reason === 'refusal' || reponse.stop_reason === 'max_tokens') {
      return NextResponse.json({ erreur: "Nous n'avons pas pu lire ce plan." }, { status: 422 });
    }
    const texte = reponse.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text ?? '';
    const plan = JSON.parse(texte) as PlanLu;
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
