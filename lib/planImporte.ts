// « Importer mon plan » : le plan envoyé par le client est lu par l'API Claude (app/api/plan/route.ts),
// qui renvoie les pièces sous forme de rectangles. Ce fichier convertit cette lecture en pièces
// du plan 3D (lib/plan3d.ts). La reproduction est approximative : une illustration, pas un relevé.
import type { Piece3D, TypePiece } from './plan3d';

export const TYPES_LUS = ['sejour', 'cuisine', 'chambre', 'sdb', 'wc', 'entree', 'couloir', 'bureau', 'autre'] as const;
export type TypeLu = (typeof TYPES_LUS)[number];
export const MURS_LUS = ['haut', 'bas', 'gauche', 'droite'] as const;

export interface PieceLue {
  nom: string;
  /** Ce qui, sur le plan, permet de dire de quelle pièce il s'agit (texte écrit, équipements dessinés) */
  indices?: string;
  type: TypeLu;
  /** Coin haut gauche de la pièce, en mètres, depuis le coin haut gauche du logement */
  x: number;
  y: number;
  largeur: number;
  profondeur: number;
  fenetres: { mur: (typeof MURS_LUS)[number]; position: number; largeur: number }[];
}

export interface PlanLu {
  /** Relevé de tout ce qui est écrit et dessiné sur le plan, fait avant de découper les pièces */
  releve?: string;
  lisible: boolean;
  message: string;
  pieces: PieceLue[];
}

/** Schéma JSON imposé à la réponse du modèle (sorties structurées) */
export const SCHEMA_PLAN = {
  type: 'object',
  additionalProperties: false,
  required: ['releve', 'lisible', 'message', 'pieces'],
  properties: {
    releve: {
      type: 'string',
      description:
        "À remplir en premier. Relevé complet du plan : chaque texte écrit (noms de pièces, surfaces en m², cotes), chaque équipement dessiné (évier, plaques, plan de travail, frigo, baignoire, douche, lavabo, WC, placards) avec sa position, les portes et fenêtres, et l'échelle déduite.",
    },
    lisible: { type: 'boolean', description: "false si l'image n'est pas un plan de logement exploitable" },
    message: { type: 'string', description: 'Une phrase courte en français pour le client (limites de la lecture, pièces ignorées…)' },
    pieces: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['nom', 'indices', 'type', 'x', 'y', 'largeur', 'profondeur', 'fenetres'],
        properties: {
          nom: { type: 'string' },
          indices: { type: 'string', description: 'Texte écrit et équipements dessinés qui justifient le type de la pièce' },
          type: { type: 'string', enum: [...TYPES_LUS] },
          x: { type: 'number' },
          y: { type: 'number' },
          largeur: { type: 'number' },
          profondeur: { type: 'number' },
          fenetres: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['mur', 'position', 'largeur'],
              properties: {
                mur: { type: 'string', enum: [...MURS_LUS] },
                position: { type: 'number', description: 'Distance en mètres du début du mur (gauche ou haut) au centre de la fenêtre' },
                largeur: { type: 'number' },
              },
            },
          },
        },
      },
    },
  },
} as const;

const arrondir = (v: number) => Math.round(v * 20) / 20; // au 5 cm
const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

/** Convertit la lecture du modèle en pièces du plan 3D. Renvoie [] si rien d'exploitable. */
export function convertirPlan(lu: PlanLu): Piece3D[] {
  const brutes = (Array.isArray(lu.pieces) ? lu.pieces : [])
    .map((p) => ({ ...p, x: nombre(p.x), y: nombre(p.y), largeur: nombre(p.largeur), profondeur: nombre(p.profondeur) }))
    .filter((p) => [p.x, p.y, p.largeur, p.profondeur].every((v) => !Number.isNaN(v)) && p.largeur >= 0.6 && p.profondeur >= 0.6)
    .slice(0, 16);
  if (brutes.length === 0) return [];

  // origine au coin haut gauche du logement ; les bords proches de 0 deviennent des murs extérieurs
  const x0 = Math.min(...brutes.map((p) => p.x));
  const y0 = Math.min(...brutes.map((p) => p.y));
  const recalees = brutes.map((p) => {
    let x = arrondir(p.x - x0);
    let y = arrondir(p.y - y0);
    if (x < 0.2) x = 0;
    if (y < 0.2) y = 0;
    return { ...p, x, y, w: arrondir(borner(p.largeur, 0.8, 15)), d: arrondir(borner(p.profondeur, 0.8, 15)) };
  });

  // pièce principale : un séjour, sinon la plus grande pièce sèche
  const surface = (p: { w: number; d: number }) => p.w * p.d;
  const aSejour = recalees.some((p) => p.type === 'sejour');
  const aCuisine = recalees.some((p) => p.type === 'cuisine');
  let principale = recalees.find((p) => p.type === 'sejour');
  if (!principale) {
    principale = recalees.filter((p) => p.type !== 'sdb' && p.type !== 'wc' && p.type !== 'cuisine').sort((a, b) => surface(b) - surface(a))[0];
  }

  const compteurs: Record<string, number> = {};
  const nouvelId = (base: string, numeroter = false) => {
    compteurs[base] = (compteurs[base] ?? 0) + 1;
    const n = compteurs[base];
    return numeroter ? `${base}-${n}` : n === 1 ? base : `${base}-${n}`;
  };

  return recalees.map((p) => {
    let type: TypePiece;
    let id: string;
    if (p === principale && !aSejour) {
      // studio : la cuisine est dessinée dans la pièce principale si elle n'est pas à part
      const studio = !aCuisine && p.w >= 4.2 && p.d >= 3.6;
      type = studio ? 'studio' : 'sejour';
      id = studio ? 'piece-principale' : nouvelId('sejour');
    } else if (p.type === 'sejour') {
      type = 'sejour';
      id = nouvelId('sejour');
    } else if (p.type === 'cuisine') {
      type = 'cuisine';
      id = nouvelId('cuisine');
    } else if (p.type === 'chambre') {
      type = 'chambre';
      id = nouvelId('chambre', true);
    } else if (p.type === 'sdb') {
      type = 'sdb';
      id = nouvelId('sdb');
    } else if (p.type === 'entree') {
      type = 'entree';
      id = nouvelId('entree');
    } else {
      type = 'autre';
      id = nouvelId('autre', true);
    }
    // seules les fenêtres des murs du fond (haut et gauche) sont visibles sur la vue 3D
    const fenetres = (Array.isArray(p.fenetres) ? p.fenetres : [])
      .filter((f) => f && (f.mur === 'haut' || f.mur === 'gauche'))
      .map((f) => {
        const long = f.mur === 'haut' ? p.w : p.d;
        const largeur = arrondir(borner(nombre(f.largeur) || 1, 0.5, Math.max(0.5, long - 0.3)));
        const centre = arrondir(borner(nombre(f.position) || long / 2, largeur / 2 + 0.1, long - largeur / 2 - 0.1));
        return { mur: f.mur === 'haut' ? ('nord' as const) : ('ouest' as const), centre, largeur };
      })
      .filter((f) => (f.mur === 'nord' ? p.y === 0 : p.x === 0)) // fenêtres seulement sur les murs extérieurs dessinés
      .slice(0, 3);
    const nom = (typeof p.nom === 'string' && p.nom.trim() ? p.nom.trim() : 'Pièce').slice(0, 30);
    return { id, type, nom, x: p.x, y: p.y, w: p.w, d: p.d, fenetres };
  });
}

const m = (v: number) => v.toFixed(2).replace(/0$/, '').replace('.', ',');

/** Texte pour la demande de devis : « Séjour 5,2 × 4,1 m ; Chambre 3,6 × 3 m… » */
export function decrirePlan(pieces: Piece3D[]): string {
  return pieces.map((p) => `${p.nom} ≈ ${m(p.w)} × ${m(p.d)} m`).join(' ; ');
}

/** Relit un plan enregistré dans le navigateur (format inconnu ou abîmé : ignoré) */
export function relirePlan(brut: unknown): Piece3D[] | null {
  if (!Array.isArray(brut) || brut.length === 0) return null;
  const ok = brut.every(
    (p) => p && typeof p.id === 'string' && typeof p.nom === 'string' && typeof p.type === 'string' && [p.x, p.y, p.w, p.d].every((v) => typeof v === 'number') && Array.isArray(p.fenetres),
  );
  return ok ? (brut as Piece3D[]) : null;
}
