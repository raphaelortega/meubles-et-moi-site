// Plan 3D de l'appartement : pièces selon le type de logement, puis placement automatique
// des meubles choisis dans le configurateur (components/composer/).
// L'aménagement est une illustration : il ne montre pas les meubles réels qui seront chinés.
import { Prim, box, cyl, vitre, arc, poser, Rotation, proj, Vue3D, desintersecter } from './iso3d';
import { modele, Modele } from './modeles3d';
import { MEUBLE_PAR_ID, ZoneId, teinte } from '@/data/catalogue';

/** Position choisie à la main pour un exemplaire d'un meuble : coin haut gauche dans la pièce, en mètres */
export interface PoseManuelle { x: number; y: number; rot: Rotation }

export interface ArticleProjet {
  uid: string;
  meubleId: string;
  /** Pièce du plan (null : linge et objets non représentés) */
  piece: string | null;
  options: Record<string, string>;
  quantite: number;
  precisions: string;
  /** Positions déplacées à la main, par exemplaire (sinon placement automatique) */
  poses?: (PoseManuelle | null)[];
  /** Photos d'inspiration envoyées par le client (adresses du stockage du site) */
  photos?: string[];
}

/** exterieur : balcon, terrasse ou loggia (sol extérieur, garde-corps, pas de murs) ; escalier : trémie, rien n'y est posé */
export type TypePiece = 'sejour' | 'studio' | 'cuisine' | 'chambre' | 'sdb' | 'entree' | 'exterieur' | 'escalier' | 'autre';
interface Fenetre { mur: 'nord' | 'ouest'; centre: number; largeur: number }
export type Cote = 'nord' | 'sud' | 'est' | 'ouest';
/**
 * Ouverture dans un mur de la pièce : porte (le battant s'ouvre dans cette pièce), passage sans porte,
 * ou porte d'entrée du logement. centre : distance depuis le début du mur (ouest pour nord et sud, nord pour ouest et est).
 */
export interface Ouverture { mur: Cote; centre: number; largeur: number; type: 'porte' | 'passage' | 'entree' }
export interface Piece3D {
  id: string; type: TypePiece; nom: string; x: number; y: number; w: number; d: number; fenetres: Fenetre[];
  /** Couloir (lieu de passage) : jamais de cloison avec l'entrée, l'escalier ou un autre couloir */
  circulation?: boolean;
  ouvertures?: Ouverture[];
  /** Logement sur plusieurs niveaux : numéro du niveau (0 = le plus bas), son nom, et l'abscisse de son coin
   *  haut gauche (les niveaux sont dessinés côte à côte, chacun avec ses murs) */
  niveau?: number; nomNiveau?: string; ox?: number;
}

// ---------------------------------------------------------------------------
// Plans types
// ---------------------------------------------------------------------------

const P = (id: string, type: TypePiece, nom: string, x: number, y: number, w: number, d: number, fenetres: Fenetre[] = []): Piece3D => ({ id, type, nom, x, y, w, d, fenetres });

const porte = (mur: Cote, centre: number, largeur = 0.83): Ouverture => ({ mur, centre, largeur, type: 'porte' });
const passage = (mur: Cote, centre: number, largeur: number): Ouverture => ({ mur, centre, largeur, type: 'passage' });
const entree = (mur: Cote, centre: number): Ouverture => ({ mur, centre, largeur: 0.9, type: 'entree' });
const avec = (p: Piece3D, ...ouvertures: Ouverture[]): Piece3D => ({ ...p, ouvertures });

/** Types de bien du formulaire (Studio, T1…T5) vers les plans types ci-dessous ; les anciens libellés restent acceptés */
const PLAN_DU_TYPE: Record<string, string> = { T1: 'Studio / T1', T3: 'T3 / T3 bis', T5: 'T4 bis / T5' };

export function planLogement(type: string): Piece3D[] {
  const typeLogement = PLAN_DU_TYPE[type] ?? type;
  if (typeLogement === 'Studio' || typeLogement === 'Studio / T1') {
    return [
      P('piece-principale', 'studio', 'Pièce principale', 0, 0, 6.2, 5, [{ mur: 'nord', centre: 2.45, largeur: 1.2 }, { mur: 'ouest', centre: 3.6, largeur: 1.2 }]),
      avec(P('sdb', 'sdb', 'Salle de bains', 6.2, 0, 2.4, 2.6), porte('sud', 1.2, 0.73)),
      avec(P('entree', 'entree', 'Entrée', 6.2, 2.6, 2.4, 2.4), passage('ouest', 1.3, 1.4), entree('sud', 1.2)),
    ];
  }
  if (typeLogement === 'T1 bis / petit T2' || typeLogement === 'T2') {
    return [
      P('sejour', 'sejour', 'Séjour', 0, 0, 6, 4.6, [{ mur: 'nord', centre: 4.4, largeur: 1.4 }]),
      avec(P('cuisine', 'cuisine', 'Cuisine', 0, 4.6, 3.2, 2.6, [{ mur: 'ouest', centre: 1.5, largeur: 1.0 }]), passage('nord', 1.6, 1.6)),
      avec(P('entree', 'entree', 'Entrée', 3.2, 4.6, 2.8, 2.6), passage('nord', 1.4, 1.2), entree('sud', 1.4)),
      avec(P('chambre-1', 'chambre', 'Chambre', 6, 0, 3.8, 4, [{ mur: 'nord', centre: 2.4, largeur: 1.2 }]), porte('ouest', 3.3)),
      avec(P('sdb', 'sdb', 'Salle de bains', 6, 4, 3.8, 3.2), porte('ouest', 1.6, 0.73)),
    ];
  }
  if (typeLogement === 'T2 bis / T3' || typeLogement === 'T3 / T3 bis') {
    return [
      P('sejour', 'sejour', 'Séjour', 0, 0, 6, 4.6, [{ mur: 'nord', centre: 4.4, largeur: 1.4 }]),
      avec(P('cuisine', 'cuisine', 'Cuisine', 0, 4.6, 3.2, 2.8, [{ mur: 'ouest', centre: 1.5, largeur: 1.0 }]), passage('nord', 1.6, 1.6)),
      avec(P('entree', 'entree', 'Entrée', 3.2, 4.6, 2.8, 2.8), passage('nord', 1.4, 1.2), entree('sud', 1.4)),
      avec(P('chambre-1', 'chambre', 'Chambre 1', 6, 0, 3.8, 3.8, [{ mur: 'nord', centre: 2.4, largeur: 1.2 }]), porte('ouest', 3.2)),
      avec(P('chambre-2', 'chambre', 'Chambre 2', 6, 3.8, 3.8, 3.6), porte('ouest', 1.6)),
      avec(P('sdb', 'sdb', 'Salle de bains', 9.8, 0, 2.6, 3.2), porte('ouest', 2.6, 0.73)),
    ];
  }
  const t4 = [
    P('sejour', 'sejour', 'Séjour', 0, 0, 6.4, 4.8, [{ mur: 'nord', centre: 4.6, largeur: 1.5 }]),
    avec(P('cuisine', 'cuisine', 'Cuisine', 0, 4.8, 3.2, 2.8, [{ mur: 'ouest', centre: 1.5, largeur: 1.0 }]), passage('nord', 1.6, 1.6)),
    avec(P('entree', 'entree', 'Entrée', 3.2, 4.8, 3.2, 2.8), passage('nord', 1.6, 1.2), entree('sud', 1.6)),
    avec(P('chambre-1', 'chambre', 'Chambre 1', 6.4, 0, 3.6, 3.8, [{ mur: 'nord', centre: 2.3, largeur: 1.1 }]), porte('ouest', 3.2)),
    avec(P('chambre-2', 'chambre', 'Chambre 2', 6.4, 3.8, 3.6, 3.8), porte('ouest', 1.4)),
    avec(P('chambre-3', 'chambre', 'Chambre 3', 10, 0, 3.4, 3.8, [{ mur: 'nord', centre: 2.2, largeur: 1.1 }]), porte('sud', 0.6)),
    avec(P('sdb', 'sdb', 'Salle de bains', 10, 3.8, 3.4, 2.6), porte('ouest', 1.0, 0.73)),
  ];
  if (typeLogement === 'T4 bis / T5') t4.push(avec(P('chambre-4', 'chambre', 'Chambre 4', 6.4, 7.6, 3.6, 3.2), porte('nord', 0.6)));
  return t4;
}

/** Pièce proposée par défaut pour un meuble selon sa zone du catalogue */
export function pieceParDefaut(zone: ZoneId, pieces: Piece3D[]): string | null {
  const existe = (id: string) => pieces.some((p) => p.id === id);
  const principale = existe('sejour') ? 'sejour' : 'piece-principale';
  switch (zone) {
    case 'salon':
    case 'repas':
    case 'bureau':
      return principale;
    case 'cuisine':
      return existe('cuisine') ? 'cuisine' : principale;
    case 'chambre':
      return existe('chambre-1') ? 'chambre-1' : principale;
    case 'sdb':
      return 'sdb';
    case 'entree':
      return existe('entree') ? 'entree' : principale;
    case 'exterieur':
      // sans balcon sur le plan, le mobilier d'extérieur est dessiné dans la pièce principale
      return pieces.find((p) => p.type === 'exterieur')?.id ?? principale;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Placement dans une pièce
// ---------------------------------------------------------------------------

const M = 0.06; // espace laissé le long des murs
export const MARGE_MUR = M;
const MUR = '#EFEAE2';
const CLOISON = '#E6DFD4';
const PARQUET = '#DDC29C';
const CARRELAGE = '#E5E2DC';
const BOIS_PLAN = '#BFA27E';
const ELEMENT_CUISINE = '#F4F2EC';
const HAUTEUR_MUR = 2.6;

/** Emprise au sol. cle : exemplaire de meuble qui l'occupe ; souple : zone de dégagement (autour d'une table) */
interface Rect { x0: number; y0: number; x1: number; y1: number; h: number; cle?: string; souple?: boolean; repas?: Repas }
/** Une chaise peut se glisser un peu sous une table */
type Repas = 'table' | 'chaise';
const TABLES = ['table-manger', 'table-jardin'];
const CHAISES = ['chaise', 'chaise-jardin'];
const repasDe = (meubleId: string): Repas | undefined => (TABLES.includes(meubleId) ? 'table' : CHAISES.includes(meubleId) ? 'chaise' : undefined);
interface OptionsLibre { souple?: boolean; ignorer?: string; repas?: Repas }
interface Place { article: ArticleProjet; m: Modele; rot: Rotation; x: number; y: number; z: number; fw: number; fd: number; occupes: number }
interface Pose { rot: Rotation; x: number; y: number }
/** Un exemplaire de meuble. article.uid vaut « uid#k » (k : numéro d'exemplaire) */
interface Instance { article: ArticleProjet; m: Modele; pose?: PoseManuelle | null }

const emprise = (m: Modele, rot: Rotation) => (rot === 90 || rot === 270 ? { fw: m.d, fd: m.w } : { fw: m.w, fd: m.d });

class Salle {
  occ: Rect[] = [];
  muraux: { mur: 'nord' | 'ouest'; a0: number; a1: number; z0: number; z1: number }[] = [];
  places: Place[] = [];
  prims: Prim[] = [];
  nonDessines: string[] = [];

  constructor(public p: Piece3D) {
    for (const f of p.fenetres) this.muraux.push({ mur: f.mur, a0: f.centre - f.largeur / 2 - 0.05, a1: f.centre + f.largeur / 2 + 0.05, z0: 0.88, z1: 2.25 });
  }

  get murNord() { return this.p.y === 0; }
  get murOuest() { return this.p.x === (this.p.ox ?? 0); }

  libre(r: Rect, opts: OptionsLibre = {}): boolean {
    const { w, d } = this.p;
    if (r.x0 < M - 0.001 || r.y0 < M - 0.001 || r.x1 > w - M + 0.001 || r.y1 > d - M + 0.001) return false;
    for (const o of this.occ) {
      if ((opts.souple && o.souple) || (opts.ignorer && o.cle === opts.ignorer)) continue;
      if (r.x0 < o.x1 - 0.001 && r.x1 > o.x0 + 0.001 && r.y0 < o.y1 - 0.001 && r.y1 > o.y0 + 0.001) {
        // chaise contre une table : elle peut se glisser dessous de 25 cm au plus
        if (opts.repas && o.repas && opts.repas !== o.repas) {
          const recouvre = Math.min(Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0), Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0));
          if (recouvre <= 0.25) continue;
        }
        return false;
      }
    }
    if (r.h > 0.88) {
      // un meuble haut ne se met pas devant une fenêtre
      for (const f of this.p.fenetres) {
        const a0 = f.centre - f.largeur / 2;
        const a1 = f.centre + f.largeur / 2;
        if (f.mur === 'nord' && r.y0 < 0.5 && r.x0 < a1 && r.x1 > a0) return false;
        if (f.mur === 'ouest' && r.x0 < 0.5 && r.y0 < a1 && r.y1 > a0) return false;
      }
    }
    return true;
  }

  rect(m: Modele, pose: Pose): Rect {
    const { fw, fd } = emprise(m, pose.rot);
    return { x0: pose.x, y0: pose.y, x1: pose.x + fw, y1: pose.y + fd, h: m.h };
  }

  placer(a: ArticleProjet, m: Modele, pose: Pose, z = 0, occuper = true): Place {
    const { fw, fd } = emprise(m, pose.rot);
    this.prims.push(...poser(m.prims, m.w, m.d, pose.rot, pose.x, pose.y, z, a.uid));
    if (occuper) this.occ.push({ x0: pose.x, y0: pose.y, x1: pose.x + fw, y1: pose.y + fd, h: z + m.h, cle: a.uid, repas: repasDe(a.meubleId) });
    const pl: Place = { article: a, m, rot: pose.rot, x: pose.x, y: pose.y, z, fw, fd, occupes: 0 };
    this.places.push(pl);
    return pl;
  }

  essayer(a: ArticleProjet, m: Modele, poses: Pose[]): Place | null {
    for (const pose of poses) if (this.libre(this.rect(m, pose))) return this.placer(a, m, pose);
    return null;
  }

  // --- positions types ---
  nord(m: Modele, cx: number): Pose { const { fw } = emprise(m, 0); return { rot: 0, x: cx - fw / 2, y: M }; }
  ouest(m: Modele, cy: number): Pose { const { fd } = emprise(m, 90); return { rot: 90, x: M, y: cy - fd / 2 }; }
  est(m: Modele, cy: number): Pose { const { fw, fd } = emprise(m, 270); return { rot: 270, x: this.p.w - fw - M, y: cy - fd / 2 }; }
  sud(m: Modele, cx: number): Pose { const { fw, fd } = emprise(m, 180); return { rot: 180, x: cx - fw / 2, y: this.p.d - fd - M }; }
  centre(m: Modele, cx: number, cy: number, rot: Rotation): Pose { const { fw, fd } = emprise(m, rot); return { rot, x: cx - fw / 2, y: cy - fd / 2 }; }

  /** Le long des murs : nord, ouest, est, puis sud */
  contreUnMur(a: ArticleProjet, m: Modele): Place | null {
    const { w, d } = this.p;
    const poses: Pose[] = [];
    for (let t = 0; t <= w; t += 0.1) poses.push({ ...this.nord(m, 0), x: M + t });
    for (let t = 0; t <= d; t += 0.1) poses.push({ ...this.ouest(m, 0), y: M + t });
    for (let t = 0; t <= d; t += 0.1) poses.push({ ...this.est(m, 0), y: M + t });
    for (let t = 0; t <= w; t += 0.1) poses.push({ ...this.sud(m, 0), x: M + t });
    return this.essayer(a, m, poses);
  }

  auSol(a: ArticleProjet, m: Modele): Place | null {
    const { w, d } = this.p;
    const coins: Pose[] = [
      { rot: 0, x: M, y: M },
      { rot: 270, x: w - emprise(m, 270).fw - M, y: M },
      { rot: 90, x: M, y: d - emprise(m, 90).fd - M },
      { rot: 180, x: w - m.w - M, y: d - m.d - M },
    ];
    const p = this.essayer(a, m, coins) ?? this.contreUnMur(a, m);
    if (p) return p;
    const grille: Pose[] = [];
    for (let y = M; y < d; y += 0.2) for (let x = M; x < w; x += 0.2) grille.push({ rot: 0, x, y });
    return this.essayer(a, m, grille);
  }

  /** Objet fixé au mur, en hauteur : seulement sur les murs extérieurs (les cloisons du plan sont basses) */
  auMur(a: ArticleProjet, m: Modele): Place | null {
    const z = m.z ?? 1.2;
    const murs: ('nord' | 'ouest')[] = [];
    if (this.murNord) murs.push('nord');
    if (this.murOuest) murs.push('ouest');
    for (const mur of murs) {
      const L = mur === 'nord' ? this.p.w : this.p.d;
      const positions: number[] = [];
      for (let k = 0; k <= L * 10; k++) {
        const t = L / 2 + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.1 - m.w / 2;
        if (t >= M && t + m.w <= L - M) positions.push(t);
      }
      for (const a0 of positions) {
        const a1 = a0 + m.w;
        const z1 = z + m.h;
        if (this.muraux.some((o) => o.mur === mur && a0 < o.a1 && a1 > o.a0 && z < o.z1 && z1 > o.z0)) continue;
        // pas derrière un meuble plus haut que la fixation
        const gene = this.occ.some((o) =>
          mur === 'nord' ? o.y0 < 0.7 && a0 < o.x1 && a1 > o.x0 && o.h > z - 0.05 : o.x0 < 0.7 && a0 < o.y1 && a1 > o.y0 && o.h > z - 0.05,
        );
        if (gene) continue;
        this.muraux.push({ mur, a0, a1, z0: z, z1 });
        const pose: Pose = mur === 'nord' ? { rot: 0, x: a0, y: 0.005 } : { rot: 90, x: 0.005, y: a0 };
        return this.placer(a, m, pose, z, false);
      }
    }
    return null;
  }

  /** Objet posé sur un autre meuble (lampe sur un chevet, télévision sur le meuble TV…) */
  surUnMeuble(a: ArticleProjet, m: Modele, hotes: string[]): boolean {
    const candidats = this.places
      .filter((h) => h.m.dessus !== undefined && (hotes.length === 0 || hotes.includes(h.article.meubleId)))
      .sort((h1, h2) => (hotes.length ? hotes.indexOf(h1.article.meubleId) - hotes.indexOf(h2.article.meubleId) : 0));
    for (const h of candidats) {
      const pas = m.w + 0.06;
      const places = Math.floor((h.m.w - 0.04) / pas);
      if (places < 1 || h.occupes >= places || m.d > h.m.d + 0.06) continue;
      const lx = places === 1 ? (h.m.w - m.w) / 2 : 0.05 + h.occupes * pas;
      const ly = Math.max(0, (h.m.d - m.d) / 2);
      h.occupes++;
      const local = poser(m.prims, m.w, m.d, 0, lx, ly, h.m.dessus ?? 0);
      this.prims.push(...poser(local, h.m.w, h.m.d, h.rot, h.x, h.y, h.z, a.uid));
      return true;
    }
    return false;
  }

  auPlafond(a: ArticleProjet, m: Modele, cx: number, cy: number) {
    this.prims.push(...poser(m.prims, m.w, m.d, 0, cx, cy, m.z ?? 1.8, a.uid));
  }

  trouver(id: string): Place | undefined {
    return this.places.find((p) => p.article.meubleId === id);
  }
}

// ---------------------------------------------------------------------------
// Éléments fixes : cuisine, salle de bains
// ---------------------------------------------------------------------------

const CUISINE_PLAN = ['plaques', 'four', 'micro-ondes', 'hotte', 'lave-vaisselle', 'cafetiere', 'bouilloire', 'grille-pain', 'petit-electro'];

function construireCuisine(s: Salle, instances: Instance[], x0: number, longueur: number, murExterieur: boolean, fenetres: [number, number][] = []): Set<Instance> {
  const faits = new Set<Instance>();
  const prendre = (id: string, filtre: (i: Instance) => boolean = () => true) => {
    const i = instances.find((k) => k.article.meubleId === id && !faits.has(k) && filtre(k));
    if (i) faits.add(i);
    return i;
  };
  const sousPlan = (i: Instance) => i.article.options.type === 'Table top (sous plan)' || i.article.options.type === 'Table top (tiroirs)';
  let x = x0;
  // réfrigérateur en colonne au début du plan
  const frigo = prendre('refrigerateur', (i) => !sousPlan(i));
  if (frigo) {
    s.placer(frigo.article, frigo.m, { rot: 0, x, y: M });
    x += frigo.m.w + 0.03;
  }
  const xs = x;
  const nCases = Math.max(2, Math.floor((x0 + longueur - xs) / 0.6));
  const fin = xs + nCases * 0.6;
  const casesSous: (Instance | undefined)[] = new Array(nCases).fill(undefined);
  const plaques = prendre('plaques');
  casesSous[0] = prendre('four', (i) => i.article.options.type === 'Encastrable');
  const lv = prendre('lave-vaisselle', (i) => i.article.options.taille !== 'Posable (mini)');
  if (lv && nCases > 2) casesSous[2] = lv;
  else if (lv) faits.delete(lv);
  for (const sp of [prendre('refrigerateur', sousPlan), prendre('congelateur', sousPlan)]) {
    if (!sp) continue;
    const k = casesSous.findIndex((c, n) => !c && n > 1);
    if (k >= 0) casesSous[k] = sp;
    else faits.delete(sp);
  }
  for (let k = 0; k < nCases; k++) {
    const cx = xs + k * 0.6;
    const sous = casesSous[k];
    if (sous && (sous.article.meubleId === 'refrigerateur' || sous.article.meubleId === 'congelateur')) {
      s.prims.push(...poser(sous.m.prims, sous.m.w, sous.m.d, 0, cx + 0.02, M + 0.01, 0, sous.article.uid));
      continue;
    }
    s.prims.push(box(cx, M, 0, 0.6, 0.6, 0.86, ELEMENT_CUISINE));
    if (sous) s.prims.push(...poser(sous.m.prims, sous.m.w, sous.m.d, 0, cx + 0.02, M + 0.6, 0.04, sous.article.uid));
    else s.prims.push(box(cx + 0.295, M + 0.6, 0.08, 0.01, 0.003, 0.74, '#D9D5CD'));
  }
  s.prims.push(box(xs, M, 0.86, nCases * 0.6, 0.62, 0.04, BOIS_PLAN));
  s.occ.push({ x0: xs, y0: 0, x1: fin, y1: M + 0.68, h: 0.9 });
  // évier (2e case)
  s.prims.push(box(xs + 0.68, M + 0.1, 0.9, 0.44, 0.38, 0.012, '#C7CACD'), box(xs + 0.88, M + 0.02, 0.9, 0.04, 0.06, 0.22, '#9EA2A6'));
  if (plaques) s.prims.push(...poser(plaques.m.prims, plaques.m.w, plaques.m.d, 0, xs + 0.02, M + 0.06, 0.9, plaques.article.uid));
  // hotte au-dessus des plaques
  const hotte = prendre('hotte');
  // pas de hotte devant une fenêtre : elle est signalée comme non dessinée
  if (hotte && murExterieur && fenetres.some(([f0, f1]) => xs < f1 && xs + hotte.m.w > f0)) s.nonDessines.push(hotte.article.uid);
  else if (hotte) s.prims.push(...poser(hotte.m.prims, hotte.m.w, hotte.m.d, 0, xs, 0.005, hotte.m.z ?? 1.6, hotte.article.uid));
  if (murExterieur) {
    for (let k = 1; k < nCases; k++) {
      const a0 = xs + k * 0.6;
      if (fenetres.some(([f0, f1]) => a0 < f1 && a0 + 0.6 > f0)) continue;
      s.prims.push(box(a0 + 0.01, 0.005, 1.5, 0.58, 0.33, 0.7, ELEMENT_CUISINE));
    }
    s.muraux.push({ mur: 'nord', a0: xs, a1: fin, z0: 1.4, z1: 2.3 });
  }
  // petits appareils sur le plan de travail, à partir de la 3e case
  let px = xs + 1.25;
  for (const i of instances) {
    if (faits.has(i) || i.m.placement !== 'plan' || !CUISINE_PLAN.includes(i.article.meubleId)) continue;
    if (px + i.m.w > fin - 0.02) continue;
    s.prims.push(...poser(i.m.prims, i.m.w, i.m.d, 0, px, M + 0.08, 0.9, i.article.uid));
    px += i.m.w + 0.06;
    faits.add(i);
  }
  return faits;
}

/** Cuisine contre le mur ouest : construite face au nord dans une pièce tournée, puis remise en place */
function cuisineContreOuest(s: Salle, instances: Instance[]): Set<Instance> {
  const W = s.p.d;
  const local = new Salle({ ...s.p, w: s.p.d, d: s.p.w, fenetres: [] });
  const fenetres = s.p.fenetres.filter((f) => f.mur === 'ouest').map((f): [number, number] => [W - f.centre - f.largeur / 2, W - f.centre + f.largeur / 2]);
  const faits = construireCuisine(local, instances, M, W - 2 * M, true, fenetres);
  s.prims.push(...poser(local.prims, local.p.w, local.p.d, 90, 0, 0));
  for (const o of local.occ) s.occ.push({ x0: o.y0, y0: W - o.x1, x1: o.y1, y1: W - o.x0, h: o.h });
  return faits;
}

function construireSdb(s: Salle, instances: Instance[]): Set<Instance> {
  const faits = new Set<Instance>();
  const { w, d } = s.p;
  /** Poses possibles d'un équipement W × D (dos au mur) le long d'un mur, de la position préférée vers les autres */
  const leLong = (W: number, D: number, mur: 'nord' | 'sud' | 'ouest' | 'est', pref = M): Pose[] => {
    const long = mur === 'nord' || mur === 'sud' ? w : d;
    const pas: number[] = [];
    for (let t = M; t <= long - M - W + 0.001; t += 0.1) pas.push(Math.round(t * 100) / 100);
    pas.sort((u, v) => Math.abs(u - pref) - Math.abs(v - pref));
    return pas.map((t): Pose => {
      if (mur === 'nord') return { rot: 0, x: t, y: M };
      if (mur === 'sud') return { rot: 180, x: t, y: d - M - D };
      if (mur === 'ouest') return { rot: 90, x: M, y: t };
      return { rot: 270, x: w - M - D, y: t };
    });
  };
  const empriseDe = (W: number, D: number, p: Pose): Rect => {
    const tourne = p.rot === 90 || p.rot === 270;
    return { x0: p.x, y0: p.y, x1: p.x + (tourne ? D : W), y1: p.y + (tourne ? W : D), h: 0 };
  };
  /** Première pose qui ne gêne ni une porte ni un autre équipement (sinon la première proposée) */
  const choisir = (W: number, D: number, poses: Pose[]): Pose => poses.find((p) => s.libre(empriseDe(W, D, p))) ?? poses[0];
  const poserFixe = (prims: Prim[], W: number, D: number, p: Pose, h: number) => {
    s.prims.push(...poser(prims, W, D, p.rot, p.x, p.y));
    s.occ.push({ ...empriseDe(W, D, p), h });
  };

  // douche à l'italienne dans un coin (vitre côté pièce)
  const douche = [box(0, 0, 0, 0.9, 0.9, 0.04, '#FFFFFF'), vitre(0, 0.9, 0.04, 0.9, 0.012, 1.9, '#CFE3EA'), box(0.4, 0, 1.95, 0.1, 0.25, 0.03, '#C7CACD')];
  const coins: Pose[] = [
    { rot: 0, x: M, y: M },
    { rot: 0, x: w - M - 0.9, y: M },
    { rot: 180, x: M, y: d - M - 0.92 },
    { rot: 180, x: w - M - 0.9, y: d - M - 0.92 },
  ];
  poserFixe(douche, 0.9, 0.92, choisir(0.9, 0.92, coins), 2);

  // vasque contre un mur, de préférence celui du fond
  const vasque = instances.find((i) => i.article.meubleId === 'meuble-vasque');
  const vx = Math.min(1.15, w - 0.9);
  if (vasque) {
    const { w: W, d: D } = vasque.m;
    const poses = (['nord', 'ouest', 'est', 'sud'] as const).flatMap((m) => leLong(W, D, m, m === 'nord' ? vx : M));
    s.placer(vasque.article, vasque.m, choisir(W, D, poses.length ? poses : [{ rot: 0, x: vx, y: M }]));
    faits.add(vasque);
  } else {
    const prims = [cyl(0.3, 0.22, 0, 0.08, 0.78, '#FFFFFF'), box(0, 0, 0.78, 0.6, 0.45, 0.12, '#FFFFFF'), box(0.28, 0, 0.9, 0.04, 0.06, 0.12, '#C7CACD')];
    const poses = (['nord', 'ouest', 'est', 'sud'] as const).flatMap((m) => leLong(0.6, 0.5, m, m === 'nord' ? vx : M));
    poserFixe(prims, 0.6, 0.5, choisir(0.6, 0.5, poses.length ? poses : [{ rot: 0, x: vx, y: M }]), 0.95);
  }

  // WC dos au mur, de préférence à l'ouest
  if (d >= 2.2 || w >= 2.2) {
    const prims = [box(0, 0, 0, 0.42, 0.18, 0.85, '#FFFFFF'), box(0.04, 0.18, 0, 0.34, 0.5, 0.4, '#FFFFFF')];
    const poses = (['ouest', 'est', 'nord', 'sud'] as const).flatMap((m) => leLong(0.42, 0.7, m, m === 'ouest' ? M + 1.15 : M));
    if (poses.length) poserFixe(prims, 0.42, 0.7, choisir(0.42, 0.7, poses), 0.85);
  }
  return faits;
}

// ---------------------------------------------------------------------------
// Compositions par type de pièce
// ---------------------------------------------------------------------------

const HOTES: Record<string, string[]> = {
  television: ['meuble-tv', 'buffet', 'commode', 'console', 'bibliotheque', 'bureau'],
  'lampe-chevet': ['chevet', 'commode', 'bureau', 'console'],
  'lampe-bureau': ['bureau', 'console', 'commode', 'caisson'],
  'lampe-poser': ['console', 'buffet', 'table-appoint', 'meuble-tv', 'commode', 'chevet', 'bureau', 'bibliotheque', 'meuble-chaussures'],
  'vide-poche': ['console', 'meuble-chaussures', 'buffet', 'commode'],
};

function chaisesAutour(t: Place, n: number): Pose[] {
  const cw = 0.44;
  const cd = 0.46;
  const rentre = 0.16;
  const poses: Pose[] = [];
  const cx = t.x + t.fw / 2;
  const cy = t.y + t.fd / 2;
  if (t.article.options.forme === 'Ronde') {
    const R = t.fw / 2 + cd / 2 - rentre;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / Math.max(n, 2) + (n === 2 ? Math.PI / 2 : 0);
      const px = cx + R * Math.sin(a);
      const py = cy - R * Math.cos(a);
      const deg = ((Math.round((a * 180) / Math.PI / 90) * 90) % 360 + 360) % 360;
      // face vers la table : au nord → 0 ; à l'est → 270 ; au sud → 180 ; à l'ouest → 90
      const rot = ({ 0: 0, 90: 270, 180: 180, 270: 90 } as Record<number, Rotation>)[deg];
      const large = rot === 90 || rot === 270;
      poses.push({ rot, x: px - (large ? cd : cw) / 2, y: py - (large ? cw : cd) / 2 });
    }
    return poses;
  }
  const parCote = Math.max(1, Math.floor((t.fw - 0.1) / 0.55));
  const nord: Pose[] = [];
  const sud: Pose[] = [];
  for (let i = 0; i < parCote; i++) {
    const x = t.x + (t.fw * (i + 0.5)) / parCote - cw / 2;
    nord.push({ rot: 0, x, y: t.y - cd + rentre });
    sud.push({ rot: 180, x, y: t.y + t.fd - rentre });
  }
  const ordre: Pose[] = [];
  for (let i = 0; i < parCote; i++) ordre.push(nord[i], sud[i]);
  ordre.push({ rot: 90, x: t.x - cd + rentre, y: cy - cw / 2 }, { rot: 270, x: t.x + t.fw - rentre, y: cy - cw / 2 });
  return ordre.slice(0, n);
}

/** Meubles posés au sol, que l'on peut déplacer à la main (pas les objets muraux, suspendus ou posés sur un meuble) */
export const estDeplacable = (m: Modele) => m.placement === 'sol' || m.placement === 'mur' || m.placement === 'tapis';

const dansLaPiece = (p: Piece3D, r: Rect) => r.x0 >= M - 0.001 && r.y0 >= M - 0.001 && r.x1 <= p.w - M + 0.001 && r.y1 <= p.d - M + 0.001;

function composer(s: Salle, instances: Instance[]) {
  const reste = new Set<Instance>(instances);
  const prendre = (id: string) => {
    const i = instances.find((k) => k.article.meubleId === id && reste.has(k));
    if (i) reste.delete(i);
    return i;
  };
  const { type, w, d } = s.p;
  // escalier : aucun meuble
  if (type === 'escalier') s.occ.push({ x0: 0, y0: 0, x1: w, y1: d, h: 3 });

  /** Table posée (ou déjà déplacée à la main) et chaises autour, sur les places libres */
  const tableEtChaises = (tableId: string, chaiseId: string, positions: (m: Modele) => Pose[]) => {
    const table = prendre(tableId);
    // table déplacée à la main : les chaises sans place se mettent quand même autour
    const tableManuelle = table ? undefined : s.places.find((k) => k.article.meubleId === tableId);
    if (!table && !tableManuelle) return;
    const pl = tableManuelle ?? (table && s.essayer(table.article, table.m, positions(table.m)));
    if (!pl) {
      if (table) reste.add(table);
      return;
    }
    const chaises = instances.filter((i) => i.article.meubleId === chaiseId && reste.has(i));
    const poses = chaisesAutour(pl, chaises.length);
    const prises = new Set<number>();
    chaises.forEach((c) => {
      // première place libre autour de la table (pas sur un meuble déplacé à la main)
      const k = poses.findIndex((p, j) => !prises.has(j) && s.libre({ ...s.rect(c.m, p), h: 0 }, { souple: true, ignorer: pl.article.uid, repas: 'chaise' }));
      if (k < 0) return;
      prises.add(k);
      s.placer(c.article, c.m, poses[k], 0, false);
      s.occ.push({ ...s.rect(c.m, poses[k]), cle: c.article.uid, souple: true, repas: 'chaise' });
      reste.delete(c);
    });
    if (!tableManuelle) s.occ.push({ x0: pl.x - 0.35, y0: pl.y - 0.35, x1: pl.x + pl.fw + 0.35, y1: pl.y + pl.fd + 0.35, h: 0.9, souple: true });
  };

  // cuisine et salle de bains : éléments fixes
  if (type === 'cuisine') (s.murOuest && !s.murNord ? cuisineContreOuest(s, instances) : construireCuisine(s, instances, M, w - 2 * M, s.murNord, s.p.fenetres.filter((f) => f.mur === 'nord').map((f): [number, number] => [f.centre - f.largeur / 2 - 0.05, f.centre + f.largeur / 2 + 0.05]))).forEach((i) => reste.delete(i));
  if (type === 'studio') construireCuisine(s, instances, w - 3.15, 3.05, true).forEach((i) => reste.delete(i));
  if (type === 'sdb') construireSdb(s, instances).forEach((i) => reste.delete(i));

  // meubles déplacés à la main : posés avant le placement automatique (s'ils tiennent encore)
  for (const i of instances) {
    if (!i.pose || !reste.has(i) || !estDeplacable(i.m)) continue;
    const pose: Pose = { rot: i.pose.rot, x: i.pose.x, y: i.pose.y };
    const r = s.rect(i.m, pose);
    if (i.m.placement === 'tapis' ? !dansLaPiece(s.p, r) : !s.libre(r, { repas: repasDe(i.article.meubleId) })) {
      // une chaise qui ne tient plus revient autour de la table plutôt que contre un mur
      if (CHAISES.includes(i.article.meubleId)) i.pose = null;
      continue;
    }
    s.placer(i.article, i.m, pose, 0, i.m.placement !== 'tapis');
    reste.delete(i);
    if (i.article.meubleId === 'lit') instances.filter((k) => (k.article.meubleId === 'matelas' || k.article.meubleId === 'sommier') && reste.has(k)).forEach((k) => reste.delete(k));
  }

  // coin nuit : studio, ou séjour qui reçoit le lit quand le logement n'a pas de chambre (plan importé)
  const coinNuit = type === 'studio' || (type === 'sejour' && instances.some((i) => i.article.meubleId === 'lit'));

  // chambre (ou coin nuit)
  if (type === 'chambre' || coinNuit) {
    const lit = prendre('lit');
    if (lit) {
      const cy = coinNuit ? 1.3 : d / 2;
      const pl = lit.article.options.type === 'Lit escamotable' ? s.contreUnMur(lit.article, lit.m) : s.essayer(lit.article, lit.m, [s.ouest(lit.m, cy), s.nord(lit.m, w / 2)]);
      if (!pl) s.nonDessines.push(lit.article.uid);
      if (pl) {
        instances.filter((i) => (i.article.meubleId === 'matelas' || i.article.meubleId === 'sommier') && reste.has(i)).forEach((i) => reste.delete(i));
        const tapisC = prendre('tapis-chambre');
        if (tapisC) s.placer(tapisC.article, tapisC.m, s.centre(tapisC.m, pl.x + pl.fw * 0.62, pl.y + pl.fd / 2, 90), 0, false);
        for (const cote of [-1, 1]) {
          const ch = prendre('chevet');
          if (!ch) break;
          const { fw, fd } = emprise(ch.m, pl.rot);
          const pose: Pose = pl.rot === 90 ? { rot: 90, x: M, y: cote < 0 ? pl.y - fd - 0.04 : pl.y + pl.fd + 0.04 } : { rot: 0, x: cote < 0 ? pl.x - fw - 0.04 : pl.x + pl.fw + 0.04, y: M };
          if (ch.m.placement === 'mural') {
            s.placer(ch.article, ch.m, pose, ch.m.z ?? 0.42);
          } else if (!s.essayer(ch.article, ch.m, [pose])) reste.add(ch);
        }
      }
    }
  }

  // salon et coin repas
  if (type === 'sejour' || type === 'studio') {
    const cySalon = type === 'studio' ? 3.65 : coinNuit ? Math.min(d - 1.1, Math.max(3.1, d / 2 + 0.8)) : Math.min(1.75, d / 2 - 0.4);
    const canape = prendre('canape');
    let xSalon = M + 0.95;
    if (canape) {
      const pl = s.essayer(canape.article, canape.m, [s.ouest(canape.m, cySalon)]);
      if (pl) xSalon = pl.x + pl.fw;
      else reste.add(canape);
    }
    const tapisS = prendre('tapis-salon');
    if (tapisS) s.placer(tapisS.article, tapisS.m, s.centre(tapisS.m, xSalon + 0.55, cySalon, 90), 0, false);
    let xTv = xSalon + 1.3;
    const tb = prendre('table-basse');
    if (tb) {
      const { fw } = emprise(tb.m, 90);
      const pl = s.essayer(tb.article, tb.m, [s.centre(tb.m, xSalon + 0.4 + fw / 2, cySalon, 90)]);
      if (pl) xTv = pl.x + pl.fw + 0.75;
      else reste.add(tb);
      const f = prendre('fauteuil');
      if (f && pl) {
        const ok = s.essayer(f.article, f.m, [s.centre(f.m, pl.x + pl.fw / 2, pl.y - f.m.d / 2 - 0.12, 0), s.centre(f.m, pl.x + pl.fw / 2, pl.y + pl.fd + f.m.d / 2 + 0.12, 180)]);
        if (!ok) reste.add(f);
      } else if (f) reste.add(f);
    }
    const mtv = prendre('meuble-tv');
    if (mtv) {
      const { fw } = emprise(mtv.m, 270);
      if (!s.essayer(mtv.article, mtv.m, [s.centre(mtv.m, xTv + fw / 2, cySalon, 270), s.nord(mtv.m, xSalon + 0.6)])) reste.add(mtv);
    }
    const cx = type === 'studio' ? 4.55 : (xTv + 0.6 + w) / 2;
    const cy = type === 'studio' ? 2.45 : d / 2 + 0.35;
    tableEtChaises('table-manger', 'chaise', (m) => [s.centre(m, cx, cy, 0), s.centre(m, cx, cy + 0.4, 0), s.centre(m, cx - 0.4, cy, 0)]);
  }

  // balcon, terrasse : table de jardin au centre, chaises de jardin autour
  if (type === 'exterieur') {
    tableEtChaises('table-jardin', 'chaise-jardin', (m) => [s.centre(m, w / 2, d / 2, 0), s.centre(m, w / 2, d / 2, 90)]);
  }

  // bureau : chaise devant le bureau
  const bureau = prendre('bureau');
  if (bureau) {
    const pl = s.contreUnMur(bureau.article, bureau.m);
    if (pl) {
      const cb = prendre('chaise-bureau') ?? (type !== 'sejour' && type !== 'studio' ? prendre('chaise') : undefined);
      if (cb) {
        const dx = pl.rot === 90 ? 1 : pl.rot === 270 ? -1 : 0;
        const dy = pl.rot === 0 ? 1 : pl.rot === 180 ? -1 : 0;
        const rot = ({ 0: 180, 90: 270, 180: 0, 270: 90 } as Record<number, Rotation>)[pl.rot];
        const cx = pl.x + pl.fw / 2 + dx * (pl.fw / 2 + 0.12);
        const cy = pl.y + pl.fd / 2 + dy * (pl.fd / 2 + 0.12);
        s.placer(cb.article, cb.m, s.centre(cb.m, cx, cy, rot), 0, false);
        s.occ.push({ ...s.rect(cb.m, s.centre(cb.m, cx, cy, rot)), cle: cb.article.uid });
      }
    } else s.nonDessines.push(bureau.article.uid);
  }

  // le reste, du plus encombrant au plus petit
  const ordre = Array.from(reste).sort((a, b) => b.m.w * b.m.d - a.m.w * a.m.d);
  const differes: Instance[] = [];
  for (const i of ordre) {
    const pl = i.m.placement;
    if (pl === 'surface' || pl === 'plan' || pl === 'plafond' || pl === 'mural') {
      differes.push(i);
      continue;
    }
    let ok: Place | null = null;
    if (pl === 'tapis') ok = s.placer(i.article, i.m, s.centre(i.m, w / 2, d / 2, 0), 0, false);
    else if (pl === 'mur') ok = s.contreUnMur(i.article, i.m);
    else ok = s.auSol(i.article, i.m);
    if (!ok) s.nonDessines.push(i.article.uid);
  }

  // objets fixés au mur, posés sur un meuble, puis suspensions
  let nbSuspensions = 0;
  for (const i of differes) {
    const id = i.article.meubleId;
    const pl = i.m.placement;
    let ok = false;
    if (pl === 'mural') {
      ok = Boolean(s.auMur(i.article, i.m));
      if (!ok && id === 'television') ok = s.surUnMeuble(i.article, modele(id, { ...i.article.options, support: 'Posée sur un meuble' }) ?? i.m, HOTES.television);
    } else if (pl === 'surface' || pl === 'plan') {
      ok = s.surUnMeuble(i.article, i.m, HOTES[id] ?? []);
      if (!ok && id === 'plante') ok = Boolean(s.auSol(i.article, i.m));
    } else if (pl === 'plafond') {
      const cible = id === 'suspension-repas' ? s.trouver('table-manger') : (s.trouver('table-basse') ?? (id === 'suspension-salon' ? undefined : s.trouver('table-manger')));
      const cx = cible ? cible.x + cible.fw / 2 : w / 2;
      const cy = cible ? cible.y + cible.fd / 2 : d / 2;
      const decal = cible?.article.meubleId === 'table-manger' && cible.fw > 1.5 ? (nbSuspensions % 2 === 0 ? -0.4 : 0.4) : nbSuspensions * 0.5;
      s.auPlafond(i.article, i.m, cx + decal, cy);
      nbSuspensions++;
      ok = true;
    }
    if (!ok) s.nonDessines.push(i.article.uid);
  }
}

// ---------------------------------------------------------------------------
// Scène complète
// ---------------------------------------------------------------------------

/** Un exemplaire de meuble posé au sol, que l'on peut déplacer (coordonnées dans sa pièce) */
export interface MeubleScene {
  /** « uid#k » : article et numéro d'exemplaire */
  cle: string;
  uid: string;
  k: number;
  meubleId: string;
  options: Record<string, string>;
  piece: string;
  x: number;
  y: number;
  rot: Rotation;
  /** Dimensions du meuble non tourné, et hauteur */
  w: number;
  d: number;
  h: number;
  tapis: boolean;
}

/** Emprise occupée dans une pièce (cle : exemplaire de meuble ; sans cle : élément fixe de cuisine ou de salle de bains) */
export interface Obstacle { x0: number; y0: number; x1: number; y1: number; h: number; cle?: string; repas?: Repas }

export interface Scene {
  prims: Prim[];
  /** titre : nom d'un niveau (logement sur plusieurs niveaux) */
  etiquettes: { nom: string; x0: number; y0: number; x1: number; y1: number; titre?: boolean }[];
  /** Articles du projet qui n'ont pas trouvé de place sur le plan (ou sans dessin) */
  nonDessines: string[];
  /** Meubles déplaçables, et obstacles de chaque pièce */
  meubles: MeubleScene[];
  obstacles: Record<string, Obstacle[]>;
}

/** Sépare « uid#k » en uid et numéro d'exemplaire */
export const lireCle = (cle: string): { uid: string; k: number } => {
  const i = cle.lastIndexOf('#');
  return i < 0 ? { uid: cle, k: 0 } : { uid: cle.slice(0, i), k: Number(cle.slice(i + 1)) || 0 };
};

const DALLE = '#CFC7B8';
const JOINT = '#BDB4A4';
const GARDE_CORPS = '#55595C';

/**
 * Balcon ou terrasse : sol en dalles, sans murs. Côté logement, une façade basse comme les cloisons ;
 * sur les côtés qui donnent dehors, un garde-corps fin (montants et main courante).
 */
/** Escalier : marches montantes dans la trémie, la pièce reste vide (aucun meuble n'y est placé) */
function dessinerEscalier(p: Piece3D, prims: Prim[]) {
  prims.push(box(p.x, p.y, -0.12, p.w, p.d, 0.12, PARQUET));
  const long = Math.max(p.w, p.d);
  const n = Math.max(3, Math.min(14, Math.round(long / 0.25)));
  const pas = (long - 0.1) / n;
  for (let k = 0; k < n; k++) {
    const h = 0.18 * (k + 1);
    const c = k % 2 ? '#C9AD86' : '#D4B994';
    // marches dans la longueur de la trémie, de la plus basse (devant) à la plus haute (fond)
    if (p.w >= p.d) prims.push(box(p.x + 0.05 + (n - 1 - k) * pas, p.y + 0.08, 0, pas, p.d - 0.16, h, c));
    else prims.push(box(p.x + 0.08, p.y + 0.05 + (n - 1 - k) * pas, 0, p.w - 0.16, pas, h, c));
  }
}

function dessinerExterieur(p: Piece3D, pieces: Piece3D[], prims: Prim[]) {
  prims.push(box(p.x, p.y, -0.12, p.w, p.d, 0.12, DALLE));
  for (let x = 0.6; x < p.w - 0.05; x += 0.6) prims.push(box(p.x + x - 0.005, p.y, 0, 0.01, p.d, 0.002, JOINT));
  for (let y = 0.6; y < p.d - 0.05; y += 0.6) prims.push(box(p.x, p.y + y - 0.005, 0, p.w, 0.01, 0.002, JOINT));
  // longueur d'un côté partagée avec une autre pièce
  const touche = (cote: 'nord' | 'sud' | 'ouest' | 'est') =>
    pieces.some((q) => {
      if (q === p || q.type === 'exterieur') return false;
      const recouvreX = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 0.3;
      const recouvreY = Math.min(p.y + p.d, q.y + q.d) - Math.max(p.y, q.y) > 0.3;
      if (cote === 'nord') return recouvreX && Math.abs(q.y + q.d - p.y) < 0.15;
      if (cote === 'sud') return recouvreX && Math.abs(q.y - (p.y + p.d)) < 0.15;
      if (cote === 'ouest') return recouvreY && Math.abs(q.x + q.w - p.x) < 0.15;
      return recouvreY && Math.abs(q.x - (p.x + p.w)) < 0.15;
    });
  const H = 1.0;
  const rambarde = (x0: number, y0: number, long: number, horizontal: boolean) => {
    const n = Math.max(1, Math.round(long / 0.9));
    for (let k = 0; k <= n; k++) {
      const t = (long * k) / n - (k === n ? 0.04 : 0);
      prims.push(horizontal ? box(x0 + t, y0, 0, 0.04, 0.04, H - 0.04, GARDE_CORPS) : box(x0, y0 + t, 0, 0.04, 0.04, H - 0.04, GARDE_CORPS));
    }
    prims.push(horizontal ? box(x0, y0, H - 0.04, long, 0.04, 0.04, GARDE_CORPS) : box(x0, y0, H - 0.04, 0.04, long, 0.04, GARDE_CORPS));
  };
  // garde-corps sur les côtés qui donnent dehors ; le long du logement, c'est la pièce voisine qui dessine son mur
  if (!touche('nord')) rambarde(p.x, p.y, p.w, true);
  if (!touche('ouest')) rambarde(p.x, p.y + 0.04, p.d - 0.04, false);
  if (!touche('sud')) rambarde(p.x, p.y + p.d - 0.04, p.w, true);
  if (!touche('est')) rambarde(p.x + p.w - 0.04, p.y + 0.04, p.d - 0.08, false);
}

// ---------------------------------------------------------------------------
// Murs, cloisons, portes et passages
// ---------------------------------------------------------------------------

const BAS = 0.4; // hauteur des cloisons, et des murs coupés au premier plan
const HAUT_PORTE = 2.1;
const BATTANT = '#D2B48C';
const PORTE_ENTREE = '#8A6A4A';
const SEUIL = '#B89C78';
const ARC_PORTE = '#8A6A4A';
const LETTRE: Record<Cote, 'N' | 'S' | 'E' | 'O'> = { nord: 'N', sud: 'S', est: 'E', ouest: 'O' };
const OPPOSE: Record<Cote, Cote> = { nord: 'sud', sud: 'nord', est: 'ouest', ouest: 'est' };
const COTES: Cote[] = ['nord', 'ouest', 'sud', 'est'];

interface Seg { a0: number; a1: number }
interface OuvertureAbs extends Seg { type: Ouverture['type']; dans: Piece3D }

/** Bord d'une pièce : coordonnée du mur, étendue le long du mur, et sens vers l'extérieur de la pièce */
function bord(p: Piece3D, cote: Cote) {
  if (cote === 'nord') return { c: p.y, a0: p.x, a1: p.x + p.w, horiz: true, dehors: -1 };
  if (cote === 'sud') return { c: p.y + p.d, a0: p.x, a1: p.x + p.w, horiz: true, dehors: 1 };
  if (cote === 'ouest') return { c: p.x, a0: p.y, a1: p.y + p.d, horiz: false, dehors: -1 };
  return { c: p.x + p.w, a0: p.y, a1: p.y + p.d, horiz: false, dehors: 1 };
}

function soustraire(segs: Seg[], trous: Seg[]): Seg[] {
  let out = segs;
  for (const t of trous) {
    const suite: Seg[] = [];
    for (const s of out) {
      if (t.a1 <= s.a0 || t.a0 >= s.a1) { suite.push(s); continue; }
      if (t.a0 > s.a0) suite.push({ a0: s.a0, a1: t.a0 });
      if (t.a1 < s.a1) suite.push({ a0: t.a1, a1: s.a1 });
    }
    out = suite;
  }
  return out.filter((s) => s.a1 - s.a0 > 0.02);
}

/** Ouvertures d'une pièce sur un de ses côtés, en coordonnées du logement */
const estCirculation = (p: Piece3D) => p.type === 'entree' || p.type === 'escalier' || Boolean(p.circulation);

function ouverturesDe(p: Piece3D, cote: Cote): OuvertureAbs[] {
  const b = bord(p, cote);
  return (p.ouvertures ?? [])
    .filter((o) => o.mur === cote && o.largeur > 0.2)
    .map((o) => {
      const largeur = Math.min(o.largeur, b.a1 - b.a0);
      const a0 = Math.min(Math.max(b.a0 + o.centre - largeur / 2, b.a0), b.a1 - largeur);
      return { a0, a1: a0 + largeur, type: o.type, dans: p };
    });
}

/**
 * Murs d'un logement : les murs extérieurs suivent le contour réel des pièces (en entier au fond de la vue,
 * coupés bas au premier plan), les cloisons séparent les pièces voisines, et les portes et passages les ouvrent.
 * Renvoie aussi, pour chaque pièce, les zones à laisser libres devant les portes et les passages.
 */
function calculerMurs(pieces: Piece3D[], fond: Array<'N' | 'S' | 'E' | 'O'>) {
  const prims: Prim[] = [];
  const degagements: Record<string, Rect[]> = {};
  const exterieurs: { p: Piece3D; cote: Cote; segs: Seg[] }[] = [];
  const parNiveau = new Map<number, Piece3D[]>();
  for (const p of pieces) if (p.type !== 'exterieur') parNiveau.set(p.ox ?? 0, [...(parNiveau.get(p.ox ?? 0) ?? []), p]);

  const pave = (horiz: boolean, a0: number, a1: number, c0: number, ep: number, z: number, h: number, couleur: string) =>
    prims.push(horiz ? box(a0, c0, z, a1 - a0, ep, h, couleur) : box(c0, a0, z, ep, a1 - a0, h, couleur));

  const degager = (r: Piece3D, horiz: boolean, c: number, a0: number, a1: number, prof: number) => {
    const p = Math.min(prof, (horiz ? r.d : r.w) - 0.1);
    const versSud = horiz ? r.y + r.d / 2 > c : r.x + r.w / 2 > c;
    const rect: Rect = horiz
      ? { x0: a0 - r.x, x1: a1 - r.x, y0: versSud ? 0 : r.d - p, y1: versSud ? p : r.d, h: 0 }
      : { y0: a0 - r.y, y1: a1 - r.y, x0: versSud ? 0 : r.w - p, x1: versSud ? p : r.w, h: 0 };
    (degagements[r.id] ??= []).push(rect);
  };

  /**
   * Porte fermée, avec au sol l'arc qui montre de quel côté elle s'ouvre (charnière au début de l'ouverture,
   * battant vers la pièce où il s'ouvre) ; renvoie la longueur du battant
   */
  const sensOuverture = (o: OuvertureAbs, horiz: boolean, c: number) => {
    const r = o.dans;
    const L = Math.max(0.3, Math.min(o.a1 - o.a0 - 0.04, (horiz ? r.d : r.w) - 0.15));
    const versSud = horiz ? r.y + r.d / 2 > c : r.x + r.w / 2 > c;
    const sens = versSud ? 1 : -1;
    prims.push(horiz ? arc(o.a0 + 0.02, c, 0.011, L, [1, 0], [0, sens], ARC_PORTE) : arc(c, o.a0 + 0.02, 0.011, L, [0, 1], [sens, 0], ARC_PORTE));
    return L;
  };

  parNiveau.forEach((salles) => {
    for (const p of salles) {
      for (const cote of COTES) {
        const b = bord(p, cote);
        const voisines = salles
          .filter((q) => q !== p && Math.abs(bord(q, OPPOSE[cote]).c - b.c) < 0.06)
          .map((q) => {
            const bq = bord(q, OPPOSE[cote]);
            return { q, a0: Math.max(b.a0, bq.a0), a1: Math.min(b.a1, bq.a1) };
          })
          .filter((v) => v.a1 - v.a0 > 0.02);
        const propres = ouverturesDe(p, cote);

        // --- murs extérieurs ---
        const ext = soustraire([{ a0: b.a0, a1: b.a1 }], voisines);
        if (ext.length) exterieurs.push({ p, cote, segs: ext });
        const haut = fond.includes(LETTRE[cote]);
        const c0 = b.dehors < 0 ? b.c - 0.12 : b.c;
        // pièces du même niveau situées derrière ce côté (vues à travers lui)
        const caches: Seg[] = pieces
          .filter((q) => q !== p && (q.ox ?? 0) === (p.ox ?? 0))
          .filter((q) => {
            const bq = bord(q, OPPOSE[cote]);
            return b.dehors < 0 ? bq.c <= b.c + 0.01 : bq.c >= b.c - 0.01;
          })
          .map((q) => ({ a0: bord(q, OPPOSE[cote]).a0, a1: bord(q, OPPOSE[cote]).a1 }))
          .filter((t) => t.a1 - t.a0 > 0.05);
        for (const seg of ext) {
          // sur un mur extérieur, seules les portes comptent (un « côté ouvert » ne concerne que les pièces voisines)
          const ouv = propres.filter((o) => o.type !== 'passage' && o.a0 < seg.a1 - 0.01 && o.a1 > seg.a0 + 0.01).map((o) => ({ ...o, a0: Math.max(o.a0, seg.a0), a1: Math.min(o.a1, seg.a1) }));
          // prolongé de l'épaisseur du mur aux angles de la pièce, pour fermer les coins
          const a0 = Math.abs(seg.a0 - b.a0) < 0.01 ? seg.a0 - 0.12 : seg.a0;
          const a1 = Math.abs(seg.a1 - b.a1) < 0.01 ? seg.a1 + 0.12 : seg.a1;
          // en entier seulement là où le mur ne cache aucune pièce située derrière lui
          for (const plein of soustraire([{ a0, a1 }], ouv)) {
            const hauts = haut ? soustraire([plein], caches) : [];
            for (const h of hauts) pave(b.horiz, h.a0, h.a1, c0, 0.12, 0, HAUTEUR_MUR, MUR);
            for (const l of soustraire([plein], hauts)) pave(b.horiz, l.a0, l.a1, c0, 0.12, 0, BAS, MUR);
          }
          // socle sous le mur, à la hauteur de la dalle (dessiné avec les sols)
          pave(b.horiz, a0, a1, c0, 0.12, -0.12, 0.12, MUR);
          for (const o of ouv) {
            if (haut && !caches.some((t) => t.a0 < o.a1 - 0.01 && t.a1 > o.a0 + 0.01)) {
              // linteau au-dessus de l'ouverture, porte fermée dessinée dans le mur
              pave(b.horiz, o.a0, o.a1, c0, 0.12, HAUT_PORTE, HAUTEUR_MUR - HAUT_PORTE, MUR);
              pave(b.horiz, o.a0 + 0.04, o.a1 - 0.04, c0 + 0.035, 0.05, 0, HAUT_PORTE - 0.02, o.type === 'entree' ? PORTE_ENTREE : BATTANT);
            } else {
              // mur coupé au premier plan : porte fermée à la même hauteur que le mur
              pave(b.horiz, o.a0, o.a1, c0, 0.12, 0, 0.012, SEUIL);
              pave(b.horiz, o.a0 + 0.02, o.a1 - 0.02, c0 + 0.035, 0.05, 0, BAS, o.type === 'entree' ? PORTE_ENTREE : BATTANT);
            }
            const L = sensOuverture(o, b.horiz, b.c);
            degager(p, b.horiz, b.c, o.a0, o.a1, Math.max(0.6, L));
          }
        }

        // --- cloisons entre pièces (dessinées une fois, depuis le côté nord ou ouest) ---
        if (cote !== 'nord' && cote !== 'ouest') continue;
        for (const v of voisines) {
          // entre deux lieux de passage (entrée, couloir, escalier), pas de cloison
          const passage = estCirculation(p) && estCirculation(v.q) ? [{ a0: v.a0, a1: v.a1, type: 'passage' as const, dans: p }] : [];
          const ouv = [...propres, ...ouverturesDe(v.q, OPPOSE[cote]), ...passage]
            .filter((o) => o.a0 < v.a1 - 0.01 && o.a1 > v.a0 + 0.01)
            .map((o) => ({ ...o, a0: Math.max(o.a0, v.a0), a1: Math.min(o.a1, v.a1) }));
          for (const plein of soustraire([{ a0: v.a0, a1: v.a1 }], ouv)) pave(b.horiz, plein.a0, plein.a1, b.c - 0.04, 0.08, 0, BAS, CLOISON);
          for (const o of ouv) {
            let L = 0.6;
            if (o.type !== 'passage') {
              pave(b.horiz, o.a0, o.a1, b.c - 0.04, 0.08, 0, 0.012, SEUIL);
              pave(b.horiz, o.a0 + 0.02, o.a1 - 0.02, b.c - 0.02, 0.04, 0, BAS, o.type === 'entree' ? PORTE_ENTREE : BATTANT);
              L = sensOuverture(o, b.horiz, b.c);
            }
            // devant l'ouverture, des deux côtés
            degager(p, b.horiz, b.c, o.a0, o.a1, o.dans === p ? Math.max(0.6, L) : 0.6);
            degager(v.q, b.horiz, b.c, o.a0, o.a1, o.dans === v.q ? Math.max(0.6, L) : 0.6);
          }
        }
      }
    }
  });

  /** Le morceau [a0, a1] de ce côté de la pièce est-il un mur extérieur ? */
  const surMurExterieur = (p: Piece3D, cote: Cote, a0: number, a1: number) =>
    exterieurs.some((e) => e.p === p && e.cote === cote && e.segs.some((s) => a0 >= s.a0 - 0.01 && a1 <= s.a1 + 0.01));
  return { prims, degagements, surMurExterieur };
}

/** Côtés du logement au fond de la vue (murs dessinés en entier), selon l'angle de vue phi (degrés) */
export function fondPour(phi: number): Array<'N' | 'S' | 'E' | 'O'> {
  const r = (phi * Math.PI) / 180;
  return [Math.sin(r) >= 0 ? 'N' : 'S', Math.cos(r) >= 0 ? 'O' : 'E'];
}

/** Centre de l'emprise du logement : la vue tourne autour */
export function centreLogement(pieces: Piece3D[]): { ox: number; oy: number } {
  if (!pieces.length) return { ox: 0, oy: 0 };
  const x0 = Math.min(...pieces.map((p) => p.x)), x1 = Math.max(...pieces.map((p) => p.x + p.w));
  const y0 = Math.min(...pieces.map((p) => p.y)), y1 = Math.max(...pieces.map((p) => p.y + p.d));
  return { ox: (x0 + x1) / 2, oy: (y0 + y1) / 2 };
}

/** Étiquette d'une pièce (au bord avant, côté observateur) ou titre d'un niveau (au-dessus du bord du fond) */
export function placerEtiquette(e: Scene['etiquettes'][number], v: Vue3D): [number, number] {
  const r = (v.phi * Math.PI) / 180;
  const c = Math.cos(r), sn = Math.sin(r);
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  const demi = (Math.abs(c) * (e.x1 - e.x0) + Math.abs(sn) * (e.y1 - e.y0)) / 2;
  if (e.titre) return proj(cx - c * (demi + 0.12), cy - sn * (demi + 0.12), HAUTEUR_MUR + 0.9, v);
  const t = Math.max(0, demi - 0.25);
  return proj(cx + c * t, cy + sn * t, 0, v);
}

export function construireScene(pieces: Piece3D[], articles: ArticleProjet[], phi = 45): Scene {
  const prims: Prim[] = [];
  const etiquettes: Scene['etiquettes'] = [];
  const nonDessines: string[] = [];
  const meubles: MeubleScene[] = [];
  const obstacles: Scene['obstacles'] = {};
  const fond = fondPour(phi);
  // emprise de chaque niveau (les niveaux sont posés côte à côte)
  const niveaux = new Map<number, Piece3D[]>();
  for (const p of pieces) niveaux.set(p.ox ?? 0, [...(niveaux.get(p.ox ?? 0) ?? []), p]);
  const finX = (ox: number) => Math.max(...(niveaux.get(ox) ?? []).map((q) => q.x + q.w));
  const finY = (ox: number) => Math.max(...(niveaux.get(ox) ?? []).map((q) => q.y + q.d));
  const etiquette = (p: Piece3D) => etiquettes.push({ nom: p.nom, x0: p.x, y0: p.y, x1: p.x + p.w, y1: p.y + p.d });
  const murs = calculerMurs(pieces, fond);
  prims.push(...murs.prims);
  /** Une fenêtre n'est dessinée que sur un mur extérieur du fond de la vue */
  const murVisible = (p: Piece3D, mur: 'nord' | 'ouest', f?: { centre: number; largeur: number }) => {
    if (!fond.includes(mur === 'nord' ? 'N' : 'O')) return false;
    const debut = mur === 'nord' ? p.x : p.y;
    return f ? murs.surMurExterieur(p, mur, debut + f.centre - f.largeur / 2, debut + f.centre + f.largeur / 2) : true;
  };

  for (const p of pieces) {
    if (p.type === 'escalier') {
      dessinerEscalier(p, prims);
      etiquette(p);
      continue;
    }
    if (p.type === 'exterieur') {
      dessinerExterieur(p, pieces, prims);
      etiquette(p);
      continue;
    }
    const sol = p.type === 'cuisine' || p.type === 'sdb' ? CARRELAGE : PARQUET;
    prims.push(box(p.x, p.y, -0.12, p.w, p.d, 0.12, sol));
    for (const f of p.fenetres) {
      if (!murVisible(p, f.mur, f)) continue;
      const a0 = f.centre - f.largeur / 2;
      if (f.mur === 'nord') {
        prims.push(box(p.x + a0, p.y, 0.9, f.largeur, 0.012, 1.3, '#FFFFFF'), box(p.x + a0 + 0.06, p.y + 0.012, 0.96, f.largeur - 0.12, 0.003, 1.18, '#BCD6E2'), box(p.x + f.centre - 0.02, p.y + 0.015, 0.96, 0.04, 0.004, 1.18, '#FFFFFF'));
      } else {
        prims.push(box(p.x, p.y + a0, 0.9, 0.012, f.largeur, 1.3, '#FFFFFF'), box(p.x + 0.012, p.y + a0 + 0.06, 0.96, 0.003, f.largeur - 0.12, 1.18, '#BCD6E2'), box(p.x + 0.015, p.y + f.centre - 0.02, 0.96, 0.004, 0.04, 1.18, '#FFFFFF'));
      }
    }
    etiquette(p);
  }

  // aucun mur ni sol ne doit en traverser un autre, sinon l'ordre de dessin devient ambigu
  prims.splice(0, prims.length, ...desintersecter(prims));

  for (const p of pieces) {
    const ici = articles.filter((a) => a.piece === p.id);
    const linge = ici.find((a) => a.meubleId === 'linge-lit')?.options.couleur;
    const instances: Instance[] = [];
    for (const a of ici) {
      const options = a.meubleId === 'lit' && linge ? { ...a.options, _linge: linge } : a.options;
      const m = modele(a.meubleId, options);
      if (!m) continue;
      for (let k = 0; k < Math.max(1, Math.min(a.quantite, 12)); k++) {
        // un objet par exemplaire, pour pouvoir les déplacer un par un
        instances.push({ article: { ...a, uid: `${a.uid}#${k}` }, m, pose: a.poses?.[k] ?? null });
      }
    }
    const s = new Salle(p);
    // rien devant les portes et les passages
    s.occ.push(...(murs.degagements[p.id] ?? []));
    composer(s, instances);
    // rideaux aux fenêtres
    for (const r of ici.filter((a) => a.meubleId === 'rideaux' || a.meubleId === 'rideaux-occultants')) {
      const c = teinte(r.options.couleur, '#D8CBB3');
      for (const f of p.fenetres) {
        if (!murVisible(p, f.mur, f)) continue;
        const a0 = f.centre - f.largeur / 2 - 0.3;
        const a1 = f.centre + f.largeur / 2 + 0.02;
        for (const a of [a0, a1]) {
          s.prims.push(f.mur === 'nord' ? { ...box(a, 0.02, 0.02, 0.28, 0.07, 2.35, c), uid: r.uid } : { ...box(0.02, a, 0.02, 0.07, 0.28, 2.35, c), uid: r.uid });
        }
      }
    }
    prims.push(...poser(s.prims, p.w, p.d, 0, p.x, p.y));
    nonDessines.push(...s.nonDessines.map((c) => lireCle(c).uid));

    for (const pl of s.places) {
      if (pl.z !== 0 || !estDeplacable(pl.m)) continue;
      const { uid, k } = lireCle(pl.article.uid);
      meubles.push({ cle: pl.article.uid, uid, k, meubleId: pl.article.meubleId, options: pl.article.options, piece: p.id, x: pl.x, y: pl.y, rot: pl.rot, w: pl.m.w, d: pl.m.d, h: pl.m.h, tapis: pl.m.placement === 'tapis' });
    }
    obstacles[p.id] = s.occ.filter((o) => !o.souple || o.cle).map(({ x0, y0, x1, y1, h, cle, repas }) => ({ x0, y0, x1, y1, h, cle, repas }));
  }
  // titre de chaque niveau
  niveaux.forEach((ps, ox) => {
    const nomNiveau = ps.find((p) => p.nomNiveau)?.nomNiveau;
    if (niveaux.size > 1 && nomNiveau) etiquettes.push({ nom: nomNiveau, x0: ox, y0: 0, x1: finX(ox), y1: finY(ox), titre: true });
  });
  return { prims, etiquettes, nonDessines: Array.from(new Set(nonDessines)), meubles, obstacles };
}

/** La pose d'un meuble dans une pièce est-elle libre (dans la pièce, sans chevaucher les autres, pas devant une fenêtre si haut) ? */
export function poseLibre(p: Piece3D, obstacles: Obstacle[], cle: string, m: { w: number; d: number; h: number; tapis: boolean; meubleId?: string }, pose: PoseManuelle): boolean {
  const s = new Salle(p);
  const { fw, fd } = pose.rot === 90 || pose.rot === 270 ? { fw: m.d, fd: m.w } : { fw: m.w, fd: m.d };
  const r: Rect = { x0: pose.x, y0: pose.y, x1: pose.x + fw, y1: pose.y + fd, h: m.h };
  if (m.tapis) return dansLaPiece(p, r);
  s.occ = obstacles.filter((o) => o.cle !== cle);
  return s.libre(r, { repas: m.meubleId ? repasDe(m.meubleId) : undefined });
}

/** Pose libre la plus proche (le meuble est décalé au lieu de chevaucher), ou null */
export function poseProche(p: Piece3D, obstacles: Obstacle[], cle: string, m: { w: number; d: number; h: number; tapis: boolean; meubleId?: string }, pose: PoseManuelle): PoseManuelle | null {
  const { fw, fd } = pose.rot === 90 || pose.rot === 270 ? { fw: m.d, fd: m.w } : { fw: m.w, fd: m.d };
  const borne = (v: number, max: number) => Math.min(Math.max(v, M), Math.max(M, max - M));
  const base = { ...pose, x: borne(pose.x, p.w - fw), y: borne(pose.y, p.d - fd) };
  if (poseLibre(p, obstacles, cle, m, base)) return base;
  const pas = 0.05;
  const maxR = Math.ceil(Math.max(p.w, p.d) / pas);
  for (let r = 1; r <= maxR; r++) {
    let meilleure: PoseManuelle | null = null;
    let dist = Infinity;
    for (let i = -r; i <= r; i++) {
      for (const [dx, dy] of [[i, -r], [i, r], [-r, i], [r, i]]) {
        const c = { ...pose, x: Math.round((base.x + dx * pas) * 100) / 100, y: Math.round((base.y + dy * pas) * 100) / 100 };
        const dd = (c.x - pose.x) ** 2 + (c.y - pose.y) ** 2;
        if (dd < dist && poseLibre(p, obstacles, cle, m, c)) {
          meilleure = c;
          dist = dd;
        }
      }
    }
    if (meilleure) return meilleure;
  }
  return null;
}

/** Pièce principale où l'on range un meuble, ou rien pour le linge et les petits objets */
export function aUneZoneSurLePlan(meubleId: string): boolean {
  return MEUBLE_PAR_ID[meubleId]?.zone !== 'maison';
}
