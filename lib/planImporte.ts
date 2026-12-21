// « Importer mon plan » : le plan envoyé par le client est lu par l'API Claude (app/api/plan/route.ts),
// qui renvoie les pièces sous forme de rectangles. Ce fichier convertit cette lecture en pièces
// du plan 3D (lib/plan3d.ts). La reproduction est approximative : une illustration, pas un relevé.
import type { Cote, Ouverture, Piece3D, TypePiece } from './plan3d';

export const TYPES_LUS = ['sejour', 'cuisine', 'chambre', 'sdb', 'wc', 'entree', 'couloir', 'bureau', 'exterieur', 'escalier', 'autre'] as const;
export type TypeLu = (typeof TYPES_LUS)[number];
export const MURS_LUS = ['haut', 'bas', 'gauche', 'droite'] as const;
/** porte : porte battante (dans la pièce où elle s'ouvre) ; passage : ouverture sans porte ;
 *  ouvert : tout le côté est ouvert, sans mur ; entree : porte d'entrée du logement */
export const OUVERTURES_LUES = ['porte', 'passage', 'ouvert', 'entree'] as const;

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
  /** Logement sur plusieurs niveaux : 0 = niveau le plus bas (coordonnées propres à chaque niveau) */
  niveau?: number;
  fenetres: { mur: (typeof MURS_LUS)[number]; position: number; largeur: number }[];
  ouvertures?: { mur: (typeof MURS_LUS)[number]; type: (typeof OUVERTURES_LUES)[number]; position: number; largeur: number }[];
}

export interface PlanLu {
  /** Relevé de tout ce qui est écrit et dessiné sur le plan, fait avant de découper les pièces */
  releve?: string;
  lisible: boolean;
  message: string;
  /** Noms des niveaux (« Rez-de-chaussée », « Étage », « Mezzanine »…), si le logement en a plusieurs */
  niveaux?: { numero: number; nom: string }[];
  pieces: PieceLue[];
}

/** Schéma JSON imposé à la réponse du modèle (sorties structurées) */
export const SCHEMA_PLAN = {
  type: 'object',
  additionalProperties: false,
  required: ['releve', 'lisible', 'message', 'niveaux', 'pieces'],
  properties: {
    releve: {
      type: 'string',
      description:
        "À remplir en premier. Relevé complet du plan : chaque texte écrit (noms de pièces, surfaces en m², cotes), chaque équipement dessiné (évier, plaques, plan de travail, frigo, baignoire, douche, lavabo, WC, placards) avec sa position, les portes et fenêtres, et l'échelle déduite.",
    },
    lisible: { type: 'boolean', description: "false si l'image n'est pas un plan de logement exploitable" },
    message: { type: 'string', description: 'Une phrase courte en français pour le client (limites de la lecture, pièces ignorées…)' },
    niveaux: {
      type: 'array',
      description: 'Un élément par niveau du logement (un seul pour un appartement de plain-pied)',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['numero', 'nom'],
        properties: {
          numero: { type: 'integer', description: '0 pour le niveau le plus bas, puis 1, 2' },
          nom: { type: 'string', description: 'Nom court : « Rez-de-chaussée », « Étage », « Mezzanine », « Niveau bas »…' },
        },
      },
    },
    pieces: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['nom', 'indices', 'type', 'niveau', 'x', 'y', 'largeur', 'profondeur', 'fenetres', 'ouvertures'],
        properties: {
          nom: { type: 'string' },
          indices: { type: 'string', description: 'Texte écrit et équipements dessinés qui justifient le type de la pièce' },
          type: { type: 'string', enum: [...TYPES_LUS] },
          niveau: { type: 'integer', description: 'Numéro du niveau de la pièce (0 si le logement est de plain-pied)' },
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
          ouvertures: {
            type: 'array',
            description: "Portes et passages de cette pièce. Une porte intérieure est notée une seule fois, dans la pièce où son battant s'ouvre. Un passage ou un côté ouvert entre deux pièces est noté dans l'une des deux.",
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['mur', 'type', 'position', 'largeur'],
              properties: {
                mur: { type: 'string', enum: [...MURS_LUS] },
                type: { type: 'string', enum: [...OUVERTURES_LUES] },
                position: { type: 'number', description: "Distance en mètres du début du mur (gauche ou haut) au centre de l'ouverture (ignorée pour ouvert)" },
                largeur: { type: 'number', description: 'Largeur du passage en mètres (≈ 0,8 pour une porte ; ignorée pour ouvert)' },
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

type Rectangle = { x: number; y: number; w: number; d: number };

/**
 * Supprime les chevauchements entre pièces, de la plus grande à la plus petite.
 * Une petite pièce qui déborde sur une plus grande est rognée du côté où le recouvrement est le plus faible.
 * Une petite pièce entièrement dans une grande (coin cuisine dans un séjour) découpe la grande si elle
 * occupe tout un côté ; sinon elle est retirée.
 */
function separer<T extends Rectangle & { cle: number }>(pieces: T[], liaisons: [number, number][] = []): T[] {
  const tri = [...pieces].sort((a, b) => b.w * b.d - a.w * a.d);
  const gardees: T[] = [];
  const MIN = 0.8;
  for (const brute of tri) {
    let p: T | null = { ...brute };
    // grandes pièces dans lesquelles celle-ci était dessinée : pas de mur entre elles
    const dans: T[] = [];
    for (const g of gardees) {
      if (!p) break;
      const ox = Math.min(p.x + p.w, g.x + g.w) - Math.max(p.x, g.x);
      const oy = Math.min(p.y + p.d, g.y + g.d) - Math.max(p.y, g.y);
      if (ox <= 0.1 || oy <= 0.1) continue;
      const dedans = p.x >= g.x - 0.1 && p.y >= g.y - 0.1 && p.x + p.w <= g.x + g.w + 0.1 && p.y + p.d <= g.y + g.d + 0.1;
      if (dedans) {
        // la petite pièce occupe toute une bande de la grande : on retire cette bande de la grande
        const pleineLargeur = p.w >= g.w * 0.7;
        const pleineHauteur = p.d >= g.d * 0.7;
        if (pleineHauteur && Math.abs(p.x - g.x) < 0.3 && g.w - p.w >= MIN) { p = { ...p, y: g.y, d: g.d }; g.x = arrondir(p.x + p.w); g.w = arrondir(g.w - p.w); dans.push(g); continue; }
        if (pleineHauteur && Math.abs(p.x + p.w - g.x - g.w) < 0.3 && g.w - p.w >= MIN) { p = { ...p, y: g.y, d: g.d }; g.w = arrondir(p.x - g.x); dans.push(g); continue; }
        if (pleineLargeur && Math.abs(p.y - g.y) < 0.3 && g.d - p.d >= MIN) { p = { ...p, x: g.x, w: g.w }; g.y = arrondir(p.y + p.d); g.d = arrondir(g.d - p.d); dans.push(g); continue; }
        if (pleineLargeur && Math.abs(p.y + p.d - g.y - g.d) < 0.3 && g.d - p.d >= MIN) { p = { ...p, x: g.x, w: g.w }; g.d = arrondir(p.y - g.y); dans.push(g); continue; }
        p = null;
        break;
      }
      if (ox <= oy) {
        // rogner en largeur, du côté opposé au centre de la grande pièce
        if (p.x + p.w / 2 < g.x + g.w / 2) p = { ...p, w: arrondir(g.x - p.x) };
        else p = { ...p, x: arrondir(g.x + g.w), w: arrondir(p.x + p.w - g.x - g.w) };
      } else if (p.y + p.d / 2 < g.y + g.d / 2) p = { ...p, d: arrondir(g.y - p.y) };
      else p = { ...p, y: arrondir(g.y + g.d), d: arrondir(p.y + p.d - g.y - g.d) };
      if (p.w < MIN || p.d < MIN) p = null;
    }
    if (p) {
      gardees.push(p);
      for (const g of dans) liaisons.push([p.cle, g.cle]);
    }
  }
  // les rognages successifs peuvent recréer un léger recouvrement : on ne garde que des pièces encore valides
  return gardees.filter((p) => p.w >= MIN && p.d >= MIN);
}

/**
 * Referme les petits espaces entre deux pièces voisines (souvent l'épaisseur d'un mur laissée par la lecture) :
 * sinon chaque pièce aurait son propre mur extérieur au milieu du logement, même sur un côté ouvert.
 * La pièce du bas (ou de droite) est prolongée jusqu'à sa voisine, si l'espace ainsi comblé est libre.
 */
function recoller<T extends Rectangle>(pieces: T[]): T[] {
  const ECART_MAX = 0.4;
  const libre = (r: Rectangle, sauf: T[]) =>
    pieces.every((q) => sauf.includes(q) || Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x) <= 0.02 || Math.min(r.y + r.d, q.y + q.d) - Math.max(r.y, q.y) <= 0.02);
  for (const p of pieces) {
    for (const q of pieces) {
      if (p === q) continue;
      // q sous p
      const ecartY = arrondir(q.y - (p.y + p.d));
      const communX = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
      if (ecartY > 0.01 && ecartY <= ECART_MAX && communX >= 0.3) {
        const bande = { x: Math.max(p.x, q.x), y: p.y + p.d, w: communX, d: ecartY };
        if (libre(bande, [p, q])) { q.y = arrondir(p.y + p.d); q.d = arrondir(q.d + ecartY); }
      }
      // q à droite de p
      const ecartX = arrondir(q.x - (p.x + p.w));
      const communY = Math.min(p.y + p.d, q.y + q.d) - Math.max(p.y, q.y);
      if (ecartX > 0.01 && ecartX <= ECART_MAX && communY >= 0.3) {
        const bande = { x: p.x + p.w, y: Math.max(p.y, q.y), w: ecartX, d: communY };
        if (libre(bande, [p, q])) { q.x = arrondir(p.x + p.w); q.w = arrondir(q.w + ecartX); }
      }
    }
  }
  return pieces;
}

/** Côté commun de deux pièces qui se touchent, vu depuis a : côté, début et largeur le long du mur */
function cotesCommuns(a: Piece3D, b: Piece3D): { mur: Cote; centre: number; largeur: number } | null {
  const pres = (u: number, v: number) => Math.abs(u - v) < 0.06;
  const communX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const communY = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
  const surX = { centre: Math.max(a.x, b.x) + communX / 2 - a.x, largeur: communX };
  const surY = { centre: Math.max(a.y, b.y) + communY / 2 - a.y, largeur: communY };
  if (communX > 0.2 && pres(a.y + a.d, b.y)) return { mur: 'sud', ...surX };
  if (communX > 0.2 && pres(a.y, b.y + b.d)) return { mur: 'nord', ...surX };
  if (communY > 0.2 && pres(a.x + a.w, b.x)) return { mur: 'est', ...surY };
  if (communY > 0.2 && pres(a.x, b.x + b.w)) return { mur: 'ouest', ...surY };
  return null;
}

/** Origine au coin haut gauche (d'un niveau) ; les bords proches de 0 deviennent des murs extérieurs */
function recaler<T extends { x: number; y: number; largeur: number; profondeur: number }>(brutes: T[]) {
  if (brutes.length === 0) return [];
  const x0 = Math.min(...brutes.map((p) => p.x));
  const y0 = Math.min(...brutes.map((p) => p.y));
  return brutes.map((p) => {
    let x = arrondir(p.x - x0);
    let y = arrondir(p.y - y0);
    if (x < 0.2) x = 0;
    if (y < 0.2) y = 0;
    return { ...p, x, y, w: arrondir(borner(p.largeur, 0.8, 15)), d: arrondir(borner(p.profondeur, 0.8, 15)) };
  });
}

/** Convertit la lecture du modèle en pièces du plan 3D. Renvoie [] si rien d'exploitable. */
export function convertirPlan(lu: PlanLu): Piece3D[] {
  const brutes = (Array.isArray(lu.pieces) ? lu.pieces : [])
    .map((p) => ({ ...p, x: nombre(p.x), y: nombre(p.y), largeur: nombre(p.largeur), profondeur: nombre(p.profondeur) }))
    .filter((p) => [p.x, p.y, p.largeur, p.profondeur].every((v) => !Number.isNaN(v)) && p.largeur >= 0.6 && p.profondeur >= 0.6)
    .slice(0, 24)
    .map((p, cle) => ({ ...p, cle }));
  if (brutes.length === 0) return [];

  // niveaux (duplex, mezzanine…) : chacun a ses coordonnées, ils sont dessinés côte à côte
  const niveauDe = (p: PieceLue) => borner(Math.round(nombre(p.niveau) || 0), 0, 3);
  const numeros = Array.from(new Set(brutes.map(niveauDe))).sort((a, b) => a - b);
  const plusieurs = numeros.length > 1;
  const ECART = 1.6; // m entre deux niveaux dessinés
  type Brute = (typeof brutes)[number];
  const recalees: (Brute & { w: number; d: number; ox: number; niveau: number; nomNiveau?: string })[] = [];
  let ox = 0;
  const liaisons: [number, number][] = [];
  numeros.forEach((n, rang) => {
    const pieces = recoller(separer(recaler(brutes.filter((p) => niveauDe(p) === n)), liaisons));
    if (pieces.length === 0) return;
    const lu1 = Array.isArray(lu.niveaux) ? lu.niveaux.find((v) => v && nombre(v.numero) === n)?.nom : undefined;
    const nomNiveau = plusieurs ? (typeof lu1 === 'string' && lu1.trim() ? lu1.trim().slice(0, 24) : `Niveau ${rang + 1}`) : undefined;
    recalees.push(...pieces.map((p) => ({ ...p, ox, niveau: rang, nomNiveau })));
    ox = arrondir(ox + Math.max(...pieces.map((p) => p.x + p.w)) + ECART);
  });
  if (recalees.length === 0) return [];

  // pièce principale : un séjour, sinon la plus grande pièce sèche
  const surface = (p: { w: number; d: number }) => p.w * p.d;
  const aSejour = recalees.some((p) => p.type === 'sejour');
  const aCuisine = recalees.some((p) => p.type === 'cuisine');
  let principale = recalees.find((p) => p.type === 'sejour');
  if (!principale) {
    principale = recalees.filter((p) => p.type !== 'sdb' && p.type !== 'wc' && p.type !== 'cuisine' && p.type !== 'exterieur' && p.type !== 'escalier').sort((a, b) => surface(b) - surface(a))[0];
  }

  const compteurs: Record<string, number> = {};
  const nouvelId = (base: string, numeroter = false) => {
    compteurs[base] = (compteurs[base] ?? 0) + 1;
    const n = compteurs[base];
    return numeroter ? `${base}-${n}` : n === 1 ? base : `${base}-${n}`;
  };

  const resultat = recalees.map((p) => {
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
    } else if (p.type === 'exterieur') {
      type = 'exterieur';
      id = nouvelId('exterieur');
    } else if (p.type === 'escalier') {
      type = 'escalier';
      id = nouvelId('escalier');
    } else if (p.type === 'entree') {
      type = 'entree';
      id = nouvelId('entree');
    } else {
      type = 'autre';
      id = nouvelId('autre', true);
    }
    // un couloir est un lieu de passage : ouvert sur l'entrée, l'escalier et les autres couloirs
    const circulation = p.type === 'couloir' || undefined;
    // seules les fenêtres des murs du fond (haut et gauche) sont visibles sur la vue 3D
    const fenetres = (Array.isArray(p.fenetres) ? p.fenetres : [])
      .filter((f) => f && p.type !== 'exterieur' && p.type !== 'escalier' && (f.mur === 'haut' || f.mur === 'gauche'))
      .map((f) => {
        const long = f.mur === 'haut' ? p.w : p.d;
        const largeur = arrondir(borner(nombre(f.largeur) || 1, 0.5, Math.max(0.5, long - 0.3)));
        const centre = arrondir(borner(nombre(f.position) || long / 2, largeur / 2 + 0.1, long - largeur / 2 - 0.1));
        return { mur: f.mur === 'haut' ? ('nord' as const) : ('ouest' as const), centre, largeur };
      })
      .slice(0, 3);
    const COTE: Record<string, Cote> = { haut: 'nord', bas: 'sud', gauche: 'ouest', droite: 'est' };
    const ouvertures: Ouverture[] = (Array.isArray(p.ouvertures) ? p.ouvertures : [])
      .filter((o) => o && COTE[o.mur] && (OUVERTURES_LUES as readonly string[]).includes(o.type))
      .map((o) => {
        const mur = COTE[o.mur];
        const long = mur === 'nord' || mur === 'sud' ? p.w : p.d;
        if (o.type === 'ouvert') return { mur, centre: arrondir(long / 2), largeur: long, type: 'passage' as const };
        const largeur = arrondir(borner(nombre(o.largeur) || 0.8, 0.5, long));
        const centre = arrondir(borner(nombre(o.position) || long / 2, largeur / 2, long - largeur / 2));
        return { mur, centre, largeur, type: o.type };
      })
      .slice(0, 8);
    const nom = (typeof p.nom === 'string' && p.nom.trim() ? p.nom.trim() : 'Pièce').slice(0, 30);
    const piece: Piece3D = { id, type, nom, x: arrondir(p.x + p.ox), y: p.y, w: p.w, d: p.d, fenetres };
    if (ouvertures.length) piece.ouvertures = ouvertures;
    if (circulation) piece.circulation = true;
    if (p.nomNiveau) Object.assign(piece, { niveau: p.niveau, nomNiveau: p.nomNiveau, ox: p.ox });
    return piece;
  });

  // pas de mur entre deux morceaux d'une même pièce (pièce en L), ni autour d'un coin dessiné dans une pièce
  // (coin cuisine dans le séjour) : le côté commun devient ouvert
  const lies = (i: number, j: number) => liaisons.some(([a, b]) => (a === recalees[i].cle && b === recalees[j].cle) || (a === recalees[j].cle && b === recalees[i].cle));
  resultat.forEach((a, i) => {
    resultat.forEach((b, j) => {
      if (j <= i || (a.ox ?? 0) !== (b.ox ?? 0) || a.type === 'exterieur' || b.type === 'exterieur') return;
      const memePiece = a.nom === b.nom && a.type === b.type;
      if (!memePiece && !lies(i, j)) return;
      const commun = cotesCommuns(a, b);
      if (!commun) return;
      a.ouvertures = [...(a.ouvertures ?? []), { ...commun, centre: arrondir(commun.centre), largeur: arrondir(commun.largeur), type: 'passage' }];
    });
  });
  return resultat;
}

const m = (v: number) => v.toFixed(2).replace(/0$/, '').replace('.', ',');

/** Texte pour la demande de devis : « Séjour 5,2 × 4,1 m ; Chambre 3,6 × 3 m… » */
export function decrirePlan(pieces: Piece3D[]): string {
  const decrire = (ps: Piece3D[]) => ps.map((p) => `${p.nom} ≈ ${m(p.w)} × ${m(p.d)} m`).join(' ; ');
  const noms = Array.from(new Set(pieces.map((p) => p.nomNiveau).filter((n): n is string => Boolean(n))));
  if (noms.length < 2) return decrire(pieces);
  return noms.map((n) => `${n} : ${decrire(pieces.filter((p) => p.nomNiveau === n))}`).join(' | ');
}

/** Relit un plan enregistré dans le navigateur (format inconnu ou abîmé : ignoré) */
export function relirePlan(brut: unknown): Piece3D[] | null {
  if (!Array.isArray(brut) || brut.length === 0) return null;
  const ok = brut.every(
    (p) => p && typeof p.id === 'string' && typeof p.nom === 'string' && typeof p.type === 'string' && [p.x, p.y, p.w, p.d].every((v) => typeof v === 'number') && Array.isArray(p.fenetres),
  );
  return ok ? (brut as Piece3D[]) : null;
}

/** Nombre de plans qu'un visiteur peut faire lire (même valeur dans app/api/plan/route.ts) */
export const PLANS_MAX = 3;
