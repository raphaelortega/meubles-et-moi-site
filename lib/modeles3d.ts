// Dessins 3D des meubles du catalogue (data/catalogue.ts), dans leur repère local :
// emprise w (x) × d (y), face avant tournée vers +y, posés en z = 0.
// Les volumes d'un même meuble ne doivent pas se chevaucher (sinon l'ordre de dessin se trompe).
import { box, cyl, sph, vitre, eclaircir, assombrir, Prim } from './iso3d';
import { teinte } from '@/data/catalogue';

/**
 * Où se pose le meuble : contre un mur, libre au sol, fixé au mur en hauteur,
 * suspendu au plafond, posé sur un autre meuble, sur le plan de travail, ou au sol à plat (tapis).
 */
export type Placement = 'mur' | 'sol' | 'mural' | 'plafond' | 'surface' | 'plan' | 'tapis';

export interface Modele {
  w: number;
  d: number;
  h: number;
  prims: Prim[];
  placement: Placement;
  /** Hauteur du dessus, si l'on peut y poser une lampe ou un objet */
  dessus?: number;
  /** Hauteur de fixation (objets muraux ou suspendus) */
  z?: number;
}

type Opts = Record<string, string>;
const PIED_BOIS = '#B88A5A';
const NOIR = '#2A2A2C';
const BLANC = '#F2EFE8';

// --- briques communes ---------------------------------------------------------

function pieds(w: number, d: number, h: number, c: string, e = 0.05, retrait = 0.04): Prim[] {
  return [
    box(retrait, retrait, 0, e, e, h, c),
    box(w - retrait - e, retrait, 0, e, e, h, c),
    box(retrait, d - retrait - e, 0, e, e, h, c),
    box(w - retrait - e, d - retrait - e, 0, e, e, h, c),
  ];
}

/** Caisson (buffet, commode…) sur pieds courts, avec façades dessinées */
function caisson(w: number, d: number, h: number, c: string, facades: number, opts: { pieds?: number; tiroirs?: boolean } = {}): Prim[] {
  const hp = opts.pieds ?? 0.12;
  const p: Prim[] = hp > 0 ? pieds(w, d, hp, assombrir(c, 0.25), 0.04, 0.05) : [];
  p.push(box(0, 0, hp, w, d, h - hp, c));
  const joint = assombrir(c, 0.3);
  if (opts.tiroirs) {
    for (let i = 1; i < facades; i++) p.push(box(0.03, d, hp + ((h - hp) * i) / facades, w - 0.06, 0.004, 0.008, joint));
  } else {
    for (let i = 1; i < facades; i++) p.push(box((w * i) / facades - 0.004, d, hp + 0.04, 0.008, 0.004, h - hp - 0.08, joint));
  }
  return p;
}

const tailleLit = (t: string | undefined) => (t?.startsWith('90') ? 0.95 : t?.startsWith('160') ? 1.65 : t?.startsWith('180') ? 1.85 : 1.45);

// --- meubles -------------------------------------------------------------------

type Fabrique = (o: Opts) => Modele | null;

const canape: Fabrique = (o) => {
  const places = parseInt(o.places) || 3;
  const L = places === 2 ? 1.6 : places === 4 ? 2.5 : 2.1;
  const D = 0.92;
  const c = teinte(o.couleur, o.matiere === 'Cuir' ? '#9A5A2C' : '#C8C6C1');
  const pc = teinte(o.pieds, PIED_BOIS);
  const angle = o.forme?.startsWith("D'angle") || o.forme === 'Méridienne';
  // « D'angle » (anciens projets) et « D'angle droit » : méridienne à droite vu de face (côté x = L)
  const aGauche = o.forme === "D'angle gauche";
  const p: Prim[] = [];
  // pieds
  p.push(box(0.05, 0.05, 0, 0.05, 0.05, 0.1, pc), box(L - 0.1, 0.05, 0, 0.05, 0.05, 0.1, pc), box(0.05, D - 0.1, 0, 0.05, 0.05, 0.1, pc));
  if (!angle) p.push(box(L - 0.1, D - 0.1, 0, 0.05, 0.05, 0.1, pc));
  // dossier, accoudoirs, assise
  p.push(box(0, 0, 0.1, L, 0.24, 0.72, c));
  p.push(box(0, 0.24, 0.1, 0.2, D - 0.24, 0.48, c));
  const finAssise = angle ? L : L - 0.2;
  if (!angle) p.push(box(L - 0.2, 0.24, 0.1, 0.2, D - 0.24, 0.48, c));
  p.push(box(0.2, 0.24, 0.1, finAssise - 0.2, D - 0.24, 0.3, assombrir(c, 0.03)));
  // coussins
  const n = places;
  const lc = (finAssise - 0.2) / n;
  for (let i = 0; i < n; i++) p.push(box(0.2 + i * lc + 0.015, 0.26, 0.4, lc - 0.03, D - 0.3, 0.09, eclaircir(c, 0.05)));
  let d = D;
  if (angle) {
    // retour (méridienne) côté droit
    p.push(box(L - 0.85, D, 0.1, 0.85, 0.75, 0.3, assombrir(c, 0.03)));
    p.push(box(L - 0.83, D + 0.02, 0.4, 0.81, 0.7, 0.09, eclaircir(c, 0.05)));
    p.push(box(L - 0.8, D + 0.65, 0, 0.05, 0.05, 0.1, pc), box(L - 0.1, D + 0.65, 0, 0.05, 0.05, 0.1, pc));
    d = D + 0.75;
  }
  // angle gauche : même canapé en miroir
  const prims = aGauche ? p.map((q) => (q.k === 'box' ? { ...q, x: L - q.x - q.w } : q)) : p;
  return { w: L, d, h: 0.82, prims, placement: 'mur' };
};

const fauteuil: Fabrique = (o) => {
  const rotin = o.type === 'En rotin' || o.matiere === 'Rotin';
  const c = rotin ? teinte('Rotin', '#C9A46A') : teinte(o.couleur, '#D2A03B');
  const W = o.type === 'Club' || o.type === 'Relax / inclinable' ? 0.9 : 0.78;
  const D = 0.8;
  const p: Prim[] = [...pieds(W, D, 0.14, PIED_BOIS, 0.04, 0.06)];
  p.push(box(0, 0, 0.14, W, 0.2, 0.66, c));
  p.push(box(0, 0.2, 0.14, 0.14, D - 0.2, 0.42, c), box(W - 0.14, 0.2, 0.14, 0.14, D - 0.2, 0.42, c));
  p.push(box(0.14, 0.2, 0.14, W - 0.28, D - 0.2, 0.28, assombrir(c, 0.04)));
  p.push(box(0.15, 0.22, 0.42, W - 0.3, D - 0.25, 0.08, eclaircir(c, 0.06)));
  return { w: W, d: D, h: 0.8, prims: p, placement: 'sol' };
};

const pouf: Fabrique = (o) => {
  const c = teinte(o.couleur, '#D9C6A5');
  if (o.forme === 'Carré') return { w: 0.5, d: 0.5, h: 0.42, prims: [box(0, 0, 0, 0.5, 0.5, 0.42, c)], placement: 'sol' };
  return { w: 0.52, d: 0.52, h: 0.42, prims: [cyl(0.26, 0.26, 0, 0.26, 0.42, c)], placement: 'sol' };
};

const tableBasse: Fabrique = (o) => {
  const c = teinte(o.matiere, '#D9B98A');
  const pc = o.matiere === 'Verre' ? '#2E2E30' : assombrir(c, 0.15);
  if (o.forme === 'Ronde') {
    return { w: 0.9, d: 0.9, h: 0.42, dessus: 0.42, placement: 'sol', prims: [cyl(0.45, 0.45, 0, 0.12, 0.37, pc), cyl(0.45, 0.45, 0.37, 0.45, 0.05, c)] };
  }
  if (o.forme === 'Gigogne (2 tables)') {
    return {
      w: 1.0, d: 0.65, h: 0.45, dessus: 0.45, placement: 'sol',
      prims: [cyl(0.3, 0.3, 0, 0.06, 0.4, pc), cyl(0.3, 0.3, 0.4, 0.3, 0.04, c), cyl(0.75, 0.42, 0, 0.05, 0.32, pc), cyl(0.75, 0.42, 0.32, 0.23, 0.04, c)],
    };
  }
  const W = o.forme === 'Carrée' ? 0.8 : 1.1;
  const D = o.forme === 'Carrée' ? 0.8 : 0.6;
  const p = [...pieds(W, D, 0.37, pc, 0.05, 0.05), box(0, 0, 0.37, W, D, 0.05, c)];
  if (o.rangement === 'Avec plateau inférieur') p.push(box(0.1, 0.1, 0.12, W - 0.2, D - 0.2, 0.03, c));
  return { w: W, d: D, h: 0.42, dessus: 0.42, prims: p, placement: 'sol' };
};

const tableAppoint: Fabrique = (o) => {
  const c = teinte(o.matiere, '#C09462');
  if (o.forme === 'Carrée') return { w: 0.45, d: 0.45, h: 0.52, dessus: 0.52, placement: 'sol', prims: [...pieds(0.45, 0.45, 0.48, assombrir(c, 0.2), 0.03, 0.03), box(0, 0, 0.48, 0.45, 0.45, 0.04, c)] };
  return { w: 0.46, d: 0.46, h: 0.52, dessus: 0.52, placement: 'sol', prims: [cyl(0.23, 0.23, 0, 0.04, 0.48, assombrir(c, 0.2)), cyl(0.23, 0.23, 0.48, 0.23, 0.04, c)] };
};

const meubleTv: Fabrique = (o) => {
  const L = o.longueur === '≈ 1 m' ? 1.0 : o.longueur === '≈ 2 m' ? 2.0 : 1.5;
  const c = teinte(o.finition, '#D9B98A');
  const p = caisson(L, 0.4, 0.5, c, o.rangement === 'Tiroirs' ? 2 : 3, { pieds: 0.12, tiroirs: o.rangement === 'Tiroirs' });
  if (o.rangement === 'Niches ouvertes') p.push(box(0.06, 0.4, 0.17, L - 0.12, 0.004, 0.26, assombrir(c, 0.4)));
  return { w: L, d: 0.4, h: 0.5, dessus: 0.5, prims: p, placement: 'mur' };
};

const television: Fabrique = (o) => {
  const pouces = parseInt(o.taille) || 43;
  const W = { 32: 0.72, 43: 0.96, 50: 1.12, 55: 1.23, 65: 1.45 }[pouces] ?? 0.96;
  const H = W * 0.58;
  if (o.support === 'Fixée au mur') {
    return { w: W, d: 0.05, h: H, z: 1.05, placement: 'mural', prims: [box(0, 0, 0, W, 0.05, H, '#1C1E21'), box(0.02, 0.05, 0.02, W - 0.04, 0.003, H - 0.04, '#2B3440')] };
  }
  return {
    w: W, d: 0.24, h: H + 0.08, placement: 'surface',
    prims: [box(W / 2 - 0.16, 0.02, 0, 0.32, 0.2, 0.015, '#1C1E21'), box(W / 2 - 0.03, 0.08, 0.015, 0.06, 0.04, 0.07, '#1C1E21'), box(0, 0.12, 0.085, W, 0.04, H, '#1C1E21'), box(0.02, 0.16, 0.105, W - 0.04, 0.003, H - 0.04, '#2B3440')],
  };
};

function rayonnages(W: number, D: number, H: number, c: string, niveaux: number, livres = true): Prim[] {
  const p: Prim[] = [box(0, 0, 0, W, 0.02, H, assombrir(c, 0.08)), box(0, 0.02, 0, 0.03, D - 0.02, H, c), box(W - 0.03, 0.02, 0, 0.03, D - 0.02, H, c)];
  const pas = H / niveaux;
  const couleurs = ['#C55D45', '#22304F', '#D2A03B', '#A3B18A', '#EDE3CF', '#6E2433', '#4B4D50'];
  for (let i = 0; i <= niveaux; i++) {
    const z = Math.min(i * pas, H - 0.025);
    p.push(box(0.03, 0.02, z, W - 0.06, D - 0.02, 0.025, c));
    if (livres && i < niveaux) {
      let x = 0.06;
      let k = i * 3;
      const hl = Math.min(pas - 0.06, 0.26);
      while (x < W - 0.2 && (x < W * 0.62 || i % 2 === 0)) {
        const e = 0.035 + ((k * 7) % 4) * 0.01;
        p.push(box(x, 0.05, z + 0.025, e, D - 0.1, hl - ((k * 5) % 3) * 0.03, couleurs[k % couleurs.length]));
        x += e + 0.006;
        k++;
      }
    }
  }
  return p;
}

const bibliotheque: Fabrique = (o) => {
  const haute = o.hauteur?.startsWith('Haute') ?? true;
  const W = o.largeur?.startsWith('Large') ? 1.4 : 0.8;
  const H = haute ? 1.9 : 1.0;
  const c = teinte(o.finition, '#D9B98A');
  return { w: W, d: 0.34, h: H, dessus: haute ? undefined : H, prims: rayonnages(W, 0.34, H, c, haute ? 5 : 3), placement: 'mur' };
};

const etagereMurale: Fabrique = (o) => {
  const W = o.longueur === '≈ 60 cm' ? 0.6 : o.longueur === '≈ 1,2 m' ? 1.2 : 0.8;
  const c = teinte(o.finition, '#C09462');
  return {
    w: W, d: 0.22, h: 0.3, z: 1.45, placement: 'mural',
    prims: [box(0, 0, 0, W, 0.22, 0.03, c), cyl(0.15, 0.11, 0.03, 0.06, 0.14, '#E4D7C5'), box(W - 0.35, 0.05, 0.03, 0.04, 0.14, 0.2, '#22304F'), box(W - 0.3, 0.05, 0.03, 0.04, 0.14, 0.18, '#C55D45')],
  };
};

const buffet: Fabrique = (o) => {
  const L = o.longueur === '≈ 1,2 m' ? 1.2 : o.longueur === '≈ 2 m' ? 2.0 : 1.6;
  const c = teinte(o.finition, '#7A5134');
  return { w: L, d: 0.45, h: 0.8, dessus: 0.8, prims: caisson(L, 0.45, 0.8, c, L >= 1.6 ? 4 : 3, { pieds: 0.16 }), placement: 'mur' };
};

const consoleM: Fabrique = (o) => {
  const c = teinte(o.finition, '#C09462');
  return { w: 1.0, d: 0.35, h: 0.8, dessus: 0.8, prims: [...pieds(1.0, 0.35, 0.76, assombrir(c, 0.15), 0.035, 0.03), box(0, 0, 0.76, 1.0, 0.35, 0.04, c)], placement: 'mur' };
};

function tapis(W: number, D: number, rond: boolean, c: string): Modele {
  const bord = assombrir(c, 0.12);
  if (rond) return { w: W, d: W, h: 0.01, placement: 'tapis', prims: [cyl(W / 2, W / 2, 0, W / 2, 0.008, c)] };
  return { w: W, d: D, h: 0.01, placement: 'tapis', prims: [box(0, 0, 0, W, D, 0.006, bord), box(0.08, 0.08, 0.006, W - 0.16, D - 0.16, 0.004, c)] };
}

const tapisSalon: Fabrique = (o) => {
  const [W, D] = o.taille?.startsWith('Petit') ? [1.7, 1.2] : o.taille?.startsWith('Grand') ? [3.0, 2.0] : [2.3, 1.6];
  return tapis(W, D, o.forme === 'Rond', teinte(o.couleur, '#EDE3CF'));
};

const tapisChambre: Fabrique = (o) => {
  const [W, D] = o.taille?.startsWith('Descente') ? [1.1, 0.6] : o.taille?.startsWith('Grand') ? [3.0, 2.0] : [2.3, 1.6];
  return tapis(W, D, false, teinte(o.couleur, '#EDE3CF'));
};

const lampadaire: Fabrique = (o) => {
  const c = teinte(o.couleur, '#D8CBB3');
  const p: Prim[] = [cyl(0.22, 0.22, 0, 0.14, 0.03, NOIR)];
  if (o.type === 'Colonne en papier') return { w: 0.44, d: 0.44, h: 1.5, placement: 'sol', prims: [cyl(0.22, 0.22, 0, 0.18, 1.5, eclaircir(c, 0.3))] };
  p.push(box(0.205, 0.205, 0.03, 0.03, 0.03, 1.4, NOIR));
  p.push(cyl(0.22, 0.22, 1.43, o.type === 'Liseuse' ? 0.11 : 0.21, 0.28, c));
  return { w: 0.44, d: 0.44, h: 1.71, placement: 'sol', prims: p };
};

function lampe(c: string, pied = '#E4D7C5'): Modele {
  return { w: 0.3, d: 0.3, h: 0.46, placement: 'surface', prims: [cyl(0.15, 0.15, 0, 0.07, 0.24, pied), cyl(0.15, 0.15, 0.24, 0.14, 0.2, c)] };
}

const lampePoser: Fabrique = (o) => {
  const c = teinte(o.couleur, '#E4D7C5');
  if (o.type === 'Champignon') return { w: 0.3, d: 0.3, h: 0.4, placement: 'surface', prims: [cyl(0.15, 0.15, 0, 0.05, 0.25, c), sph(0.15, 0.15, 0.3, 0.14, eclaircir(c, 0.1))] };
  return lampe(o.type === 'Laiton' ? '#EEE8DC' : eclaircir(c, 0.35), o.type === 'Laiton' ? '#C9A54C' : c);
};

const suspension: Fabrique = (o) => {
  const c = teinte(o.couleur, '#C9A46A');
  const fil = box(-0.008, -0.008, 0.25, 0.016, 0.016, 0.45, NOIR);
  let abat: Prim;
  if (o.type === 'Globe en verre' || o.type === 'Papier') abat = sph(0, 0, 0.06, 0.17, o.type === 'Papier' ? '#F1ECE0' : '#EEF3F2');
  else if (o.type === 'Plafonnier') return { w: 0.4, d: 0.4, h: 0.1, z: 2.3, placement: 'plafond', prims: [cyl(0, 0, 0, 0.2, 0.08, eclaircir(c, 0.2))] };
  else if (o.type === 'Barre de spots') abat = box(-0.5, -0.04, 0.15, 1.0, 0.08, 0.08, NOIR);
  else abat = cyl(0, 0, 0, o.type === 'Lustre vintage' ? 0.3 : 0.22, 0.25, c);
  return { w: 0.44, d: 0.44, h: 0.7, z: 1.7, placement: 'plafond', prims: [fil, abat] };
};

const plante: Fabrique = (o) => {
  const pot = teinte(o.pot, '#C55D45');
  const vert = '#5E7F4E';
  if (o.taille === 'Petite') return { w: 0.26, d: 0.26, h: 0.4, placement: 'surface', prims: [cyl(0.13, 0.13, 0, 0.09, 0.14, pot), sph(0.13, 0.13, 0.27, 0.13, vert)] };
  if (o.taille === 'Grande') {
    return { w: 0.6, d: 0.6, h: 1.7, placement: 'sol', prims: [cyl(0.3, 0.3, 0, 0.2, 0.4, pot), box(0.28, 0.28, 0.4, 0.04, 0.04, 0.55, '#6B4A33'), sph(0.3, 0.3, 1.05, 0.3, vert), sph(0.3, 0.3, 1.45, 0.24, '#6E9160')] };
  }
  return { w: 0.44, d: 0.44, h: 0.95, placement: 'sol', prims: [cyl(0.22, 0.22, 0, 0.15, 0.32, pot), sph(0.22, 0.22, 0.62, 0.3, vert)] };
};

function miroirMural(o: Opts, defaut = 'Moyen (≈ 80 cm)'): Modele {
  const cadre = teinte(o.cadre, '#C9A54C');
  const t = o.taille ?? defaut;
  const s = t.startsWith('Petit') ? 0.5 : t.startsWith('Grand') ? 1.1 : 0.8;
  const H = o.forme === 'Rectangulaire' || o.forme === 'Arche' || o.forme === 'Pleine hauteur' ? s * 1.4 : s;
  return { w: s, d: 0.03, h: H, z: o.forme === 'Pleine hauteur' ? 0.3 : 1.05, placement: 'mural', prims: [box(0, 0, 0, s, 0.025, H, cadre), box(0.04, 0.025, 0.04, s - 0.08, 0.004, H - 0.08, '#D7E4E8')] };
}

const cadres: Fabrique = (o) => {
  const cadre = teinte(o.cadre, NOIR);
  const art = ['#C55D45', '#A3B18A', '#22304F', '#D2A03B', '#EDE3CF'][(o.theme?.length ?? 0) % 5];
  return { w: 0.5, d: 0.03, h: 0.65, z: 1.25, placement: 'mural', prims: [box(0, 0, 0, 0.5, 0.025, 0.65, cadre), box(0.05, 0.025, 0.05, 0.4, 0.004, 0.55, BLANC), box(0.1, 0.029, 0.12, 0.3, 0.003, 0.3, art)] };
};

const deco: Fabrique = () => ({ w: 0.3, d: 0.18, h: 0.28, placement: 'surface', prims: [cyl(0.08, 0.09, 0, 0.07, 0.26, '#E4D7C5'), cyl(0.22, 0.09, 0, 0.04, 0.12, '#C9A54C')] });

// --- repas ----------------------------------------------------------------------

export function dimensionsTable(o: Opts): { w: number; d: number; ronde: boolean } {
  const places = parseInt(o.places) || 4;
  if (o.forme === 'Ronde') {
    const dia = { 2: 0.75, 4: 1.05, 6: 1.3, 8: 1.55 }[places] ?? 1.05;
    return { w: dia, d: dia, ronde: true };
  }
  if (o.forme === 'Carrée') {
    const c = { 2: 0.75, 4: 0.95, 6: 1.3, 8: 1.5 }[places] ?? 0.95;
    return { w: c, d: c, ronde: false };
  }
  const [w, d] = ({ 2: [0.8, 0.75], 4: [1.3, 0.8], 6: [1.8, 0.9], 8: [2.2, 1.0] } as Record<number, number[]>)[places] ?? [1.3, 0.8];
  return { w, d, ronde: false };
}

const tableManger: Fabrique = (o) => {
  const { w, d, ronde } = dimensionsTable(o);
  const c = teinte(o.matiere, '#D3AE7C');
  const pc = o.matiere === 'Verre' || o.matiere === 'Marbre' ? NOIR : assombrir(c, 0.12);
  if (ronde) return { w, d, h: 0.76, dessus: 0.76, placement: 'sol', prims: [cyl(w / 2, d / 2, 0, 0.2, 0.03, pc), cyl(w / 2, d / 2, 0.03, 0.07, 0.69, pc), cyl(w / 2, d / 2, 0.72, w / 2, 0.04, c)] };
  return { w, d, h: 0.76, dessus: 0.76, placement: 'sol', prims: [...pieds(w, d, 0.72, pc, 0.06, 0.06), box(0, 0, 0.72, w, d, 0.04, c)] };
};

const chaise: Fabrique = (o) => {
  const c = teinte(o.matiere, '#D9B98A');
  const bois = o._matiere === 'Bois' || ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Cannage'].includes(o.matiere);
  const pc = o.type === 'Industrielle' || o.type === 'Bistrot' ? NOIR : bois ? assombrir(c, 0.1) : PIED_BOIS;
  const W = 0.44;
  const D = 0.46;
  const p: Prim[] = [...pieds(W, D, 0.44, pc, 0.03, 0.03)];
  p.push(box(0, 0.05, 0.44, W, D - 0.05, 0.04, c));
  p.push(box(0.01, 0, 0.44, W - 0.02, 0.05, o.type === 'Coque' ? 0.42 : 0.46, o.type === 'Cannée / paillée' ? '#CFAE73' : c));
  return { w: W, d: D, h: 0.9, prims: p, placement: 'sol' };
};

const tabouret: Fabrique = (o) => {
  const c = teinte(o.matiere, '#C09462');
  const h = o.hauteur?.startsWith('Plan') ? 0.63 : 0.73;
  const p = [...pieds(0.38, 0.38, h, NOIR, 0.025, 0.04), cyl(0.19, 0.19, h, 0.19, 0.05, c)];
  if (o.dossier === 'Avec dossier') p.push(box(0.04, 0.0, h + 0.05, 0.3, 0.03, 0.22, c));
  return { w: 0.38, d: 0.38, h: h + 0.05, prims: p, placement: 'sol' };
};

const banc: Fabrique = (o) => {
  const L = o.longueur === '≈ 1 m' ? 1.0 : o.longueur === '≈ 1,8 m' ? 1.8 : 1.4;
  const c = teinte(o.matiere, '#C09462');
  return { w: L, d: 0.36, h: 0.46, dessus: 0.46, prims: [...pieds(L, 0.36, 0.42, assombrir(c, 0.15), 0.05, 0.06), box(0, 0, 0.42, L, 0.36, 0.04, c)], placement: 'mur' };
};

const vaisselier: Fabrique = (o) => {
  const c = teinte(o.finition, '#C09462');
  const p = caisson(1.0, 0.45, 0.9, c, 2, { pieds: 0.12 });
  p.push(box(0, 0, 0.9, 1.0, 0.36, 0.95, c));
  p.push(box(0.05, 0.36, 0.95, 0.43, 0.004, 0.85, o.vitrine === 'Pleines' ? assombrir(c, 0.1) : '#CFE2E4'), box(0.52, 0.36, 0.95, 0.43, 0.004, 0.85, o.vitrine === 'Pleines' ? assombrir(c, 0.1) : '#CFE2E4'));
  return { w: 1.0, d: 0.45, h: 1.85, prims: p, placement: 'mur' };
};

// --- cuisine --------------------------------------------------------------------

const electro = (c: string | undefined, defaut = BLANC) => teinte(c, defaut);

const frigo: Fabrique = (o) => {
  const c = electro(o.couleur);
  const poignee = assombrir(c, 0.35);
  if (o.type === 'Table top (sous plan)') return { w: 0.56, d: 0.58, h: 0.85, prims: [box(0, 0, 0, 0.56, 0.58, 0.85, c), box(0.46, 0.58, 0.5, 0.03, 0.01, 0.25, poignee)], placement: 'mur' };
  const W = o.type === 'Américain' ? 0.9 : 0.6;
  const p: Prim[] = [box(0, 0, 0, W, 0.65, 1.85, c), box(0.02, 0.65, 0.62, W - 0.04, 0.003, 0.008, poignee)];
  if (W > 0.6) p.push(box(W / 2 - 0.002, 0.65, 0.05, 0.004, 0.003, 1.75, poignee));
  p.push(box(W / 2 - 0.06, 0.653, 0.9, 0.025, 0.01, 0.35, poignee));
  return { w: W, d: 0.65, h: 1.85, prims: p, placement: 'mur' };
};

const congelateur: Fabrique = (o) => {
  const c = electro(o.couleur);
  if (o.type === 'Coffre') return { w: 0.9, d: 0.6, h: 0.85, prims: [box(0, 0, 0, 0.9, 0.6, 0.85, c), box(0.35, 0.6, 0.7, 0.2, 0.01, 0.04, assombrir(c, 0.35))], placement: 'mur' };
  const H = o.type === 'Armoire' ? 1.6 : 0.85;
  return { w: 0.56, d: 0.6, h: H, prims: [box(0, 0, 0, 0.56, 0.6, H, c), box(0.04, 0.6, H - 0.2, 0.48, 0.01, 0.03, assombrir(c, 0.35))], placement: 'mur' };
};

const plaques: Fabrique = (o) => {
  const feux = parseInt(o.feux) || 4;
  const gaz = o.type === 'Gaz';
  const base = gaz ? '#9A9C9F' : '#1B1B1D';
  const p: Prim[] = [box(0, 0, 0, 0.56, 0.5, 0.012, base)];
  const pos = feux === 2 ? [[0.28, 0.14], [0.28, 0.36]] : feux === 3 ? [[0.15, 0.14], [0.41, 0.14], [0.28, 0.36]] : [[0.15, 0.14], [0.41, 0.14], [0.15, 0.36], [0.41, 0.36]];
  for (const [x, y] of pos) p.push(cyl(x, y, 0.012, 0.085, 0.003, gaz ? '#2A2A2C' : '#3A3B3E'));
  return { w: 0.56, d: 0.5, h: 0.02, prims: p, placement: 'plan' };
};

const four: Fabrique = (o) => {
  const c = electro(o.couleur, NOIR);
  if (o.type === 'Encastrable') return { w: 0.56, d: 0.01, h: 0.6, prims: [box(0, 0, 0, 0.56, 0.01, 0.6, '#2A2A2C'), box(0.06, 0.01, 0.1, 0.44, 0.003, 0.35, '#1A1C1F'), box(0.05, 0.01, 0.5, 0.46, 0.01, 0.02, '#9A9C9F')], placement: 'plan' };
  return { w: 0.5, d: 0.4, h: 0.32, prims: [box(0, 0, 0, 0.5, 0.4, 0.32, c), box(0.04, 0.4, 0.05, 0.32, 0.003, 0.22, '#1A1C1F')], placement: 'plan' };
};

const microOndes: Fabrique = (o) => {
  const c = electro(o.couleur);
  return { w: 0.48, d: 0.36, h: 0.28, prims: [box(0, 0, 0, 0.48, 0.36, 0.28, c), box(0.04, 0.36, 0.04, 0.3, 0.003, 0.2, '#2B3440')], placement: 'plan' };
};

const hotte: Fabrique = (o) => {
  const c = electro(o.couleur, '#B9BCBF');
  if (o.type === 'Intégrée') return { w: 0.6, d: 0.32, h: 0.3, z: 1.55, placement: 'mural', prims: [box(0, 0, 0, 0.6, 0.32, 0.3, '#F4F2EC')] };
  const p = [box(0, 0, 0, 0.6, 0.45, 0.1, c)];
  if (o.type === 'Décorative') p.push(box(0.18, 0, 0.1, 0.24, 0.22, 0.6, c));
  return { w: 0.6, d: 0.45, h: 0.7, z: 1.6, placement: 'mural', prims: p };
};

const laveVaisselle: Fabrique = (o) => {
  const W = o.taille === '45 cm (compact)' ? 0.45 : 0.6;
  if (o.taille === 'Posable (mini)') return { w: 0.55, d: 0.5, h: 0.44, prims: [box(0, 0, 0, 0.55, 0.5, 0.44, BLANC), box(0.05, 0.5, 0.33, 0.45, 0.004, 0.05, '#9A9C9F')], placement: 'plan' };
  return { w: W - 0.02, d: 0.01, h: 0.78, prims: [box(0, 0, 0, W - 0.02, 0.01, 0.78, '#E4E4E2'), box(0.03, 0.01, 0.68, W - 0.08, 0.004, 0.06, '#9A9C9F')], placement: 'plan' };
};

const petitObjet = (w: number, d: number, h: number, c: string, rond = false): Modele => ({
  w, d, h, placement: 'plan',
  prims: rond ? [cyl(w / 2, d / 2, 0, Math.min(w, d) / 2, h, c)] : [box(0, 0, 0, w, d, h, c)],
});

const poubelle: Fabrique = (o) => ({ w: 0.34, d: 0.34, h: 0.62, placement: 'sol', prims: [cyl(0.17, 0.17, 0, 0.17, 0.58, electro(o.couleur, '#B9BCBF')), cyl(0.17, 0.17, 0.58, 0.17, 0.04, '#2A2A2C')] });

const ilot: Fabrique = (o) => {
  const c = teinte(o.finition, '#D9B98A');
  if (o.type === 'Desserte à roulettes') return { w: 0.6, d: 0.4, h: 0.85, dessus: 0.85, placement: 'sol', prims: [...pieds(0.6, 0.4, 0.82, '#2E2E30', 0.025, 0.02), box(0, 0, 0.82, 0.6, 0.4, 0.03, c), box(0.03, 0.03, 0.42, 0.54, 0.34, 0.03, c), box(0.03, 0.03, 0.08, 0.54, 0.34, 0.03, c)] };
  if (o.type === 'Étagère de rangement') return { w: 0.8, d: 0.35, h: 1.6, placement: 'mur', prims: rayonnages(0.8, 0.35, 1.6, c, 4, false) };
  return { w: 1.2, d: 0.6, h: 0.9, dessus: 0.9, placement: 'sol', prims: [box(0, 0, 0, 1.2, 0.6, 0.86, assombrir(c, 0.05)), box(0, 0, 0.86, 1.2, 0.6, 0.04, '#BFA27E')] };
};

// --- chambre --------------------------------------------------------------------

const lit: Fabrique = (o) => {
  const W = tailleLit(o.taille);
  const L = 2.05;
  const c = teinte(o.finition, '#D9B98A');
  const linge = teinte(o._linge, '#F2EFE8');
  if (o.type === 'Lit escamotable') {
    return { w: W + 0.12, d: 0.45, h: 2.1, prims: [box(0, 0, 0, W + 0.12, 0.45, 2.1, c), box(0.06, 0.45, 0.08, W, 0.004, 1.94, assombrir(c, 0.08))], placement: 'mur' };
  }
  const zSommier = o.type === 'Mezzanine' ? 1.45 : 0;
  const p: Prim[] = [];
  if (zSommier > 0) {
    p.push(box(0, 0, 0, 0.06, 0.06, zSommier, c), box(W - 0.06, 0, 0, 0.06, 0.06, zSommier, c), box(0, L - 0.06, 0, 0.06, 0.06, zSommier, c), box(W - 0.06, L - 0.06, 0, 0.06, 0.06, zSommier, c));
  }
  const tete = o.tete === 'Sans' ? 0 : o.tete === 'Tissu' ? 1.05 : 0.95;
  const couleurTete = o.tete === 'Cannage' ? '#CFAE73' : o.tete === 'Métal' ? NOIR : c;
  p.push(box(0, 0, zSommier, W, 0.08, (tete || 0.4) + (zSommier ? 0.3 : 0), couleurTete));
  p.push(box(0, 0.08, zSommier, W, L - 0.08, o.type === 'Lit coffre (rangement)' ? 0.38 : 0.28, c));
  const zm = zSommier + (o.type === 'Lit coffre (rangement)' ? 0.38 : 0.28);
  p.push(box(0.03, 0.1, zm, W - 0.06, L - 0.12, 0.18, '#F7F5F0'));
  const nb = W > 1.2 ? 2 : 1;
  const lo = (W - 0.16 - (nb - 1) * 0.06) / nb;
  for (let i = 0; i < nb; i++) p.push(box(0.08 + i * (lo + 0.06), 0.14, zm + 0.18, lo, 0.38, 0.12, '#FFFFFF'));
  p.push(box(0.0, 0.7, zm + 0.18, W, L - 0.72, 0.07, linge));
  return { w: W, d: L, h: zm + 0.3, prims: p, placement: 'mur' };
};

const matelas: Fabrique = (o) => {
  const W = tailleLit(o.taille);
  return { w: W, d: 2.0, h: 0.22, placement: 'mur', prims: [box(0, 0, 0, W, 2.0, 0.2, '#F7F5F0'), box(0.06, 0.08, 0.2, W - 0.12, 0.35, 0.08, '#FFFFFF')] };
};

const sommier: Fabrique = (o) => {
  const W = tailleLit(o.taille);
  return { w: W, d: 2.0, h: 0.3, placement: 'mur', prims: [...pieds(W, 2.0, 0.12, PIED_BOIS, 0.05, 0.08), box(0, 0, 0.12, W, 2.0, 0.18, '#B8B3AA')] };
};

const chevet: Fabrique = (o) => {
  const c = teinte(o.finition, '#D9B98A');
  if (o.type === 'Suspendue') return { w: 0.4, d: 0.32, h: 0.16, z: 0.42, dessus: 0.16, placement: 'mural', prims: [box(0, 0, 0, 0.4, 0.32, 0.16, c)] };
  if (o.type === 'Tabouret') return { w: 0.36, d: 0.36, h: 0.46, dessus: 0.46, placement: 'sol', prims: [...pieds(0.36, 0.36, 0.43, assombrir(c, 0.15), 0.03, 0.04), cyl(0.18, 0.18, 0.43, 0.18, 0.03, c)] };
  if (o.type === 'En rotin') return { w: 0.42, d: 0.42, h: 0.52, dessus: 0.52, placement: 'sol', prims: [cyl(0.21, 0.21, 0, 0.2, 0.52, '#C9A46A')] };
  return { w: 0.45, d: 0.38, h: 0.52, dessus: 0.52, placement: 'sol', prims: caisson(0.45, 0.38, 0.52, c, o.type === 'Avec tiroir' ? 2 : 1, { pieds: 0.18, tiroirs: true }) };
};

const lampeChevet: Fabrique = (o) => {
  const c = teinte(o.couleur, '#C9A54C');
  if (o.type === 'Applique murale') return { w: 0.2, d: 0.2, h: 0.25, z: 1.1, placement: 'mural', prims: [box(0.08, 0, 0, 0.04, 0.12, 0.04, NOIR), cyl(0.1, 0.13, 0.02, 0.08, 0.16, eclaircir(c, 0.2))] };
  return lampe('#EEE8DC', c);
};

const armoire: Fabrique = (o) => {
  const c = teinte(o.finition, BLANC);
  if (o.taille === 'Dressing ouvert') {
    const p = [box(0, 0, 0, 1.4, 0.02, 2.0, assombrir(c, 0.06)), box(0, 0.02, 0, 0.03, 0.53, 2.0, c), box(1.37, 0.02, 0, 0.03, 0.53, 2.0, c), box(0.03, 0.02, 1.95, 1.34, 0.53, 0.05, c), box(0.03, 0.02, 0, 1.34, 0.53, 0.1, c)];
    const vetements = ['#22304F', '#EDE3CF', '#C55D45', '#9C9A96', '#A3B18A', '#2A2A2C', '#D9C6A5'];
    for (let i = 0; i < 7; i++) p.push(box(0.1 + i * 0.17, 0.12, 0.95, 0.1, 0.38, 0.8, vetements[i]));
    return { w: 1.4, d: 0.55, h: 2.0, prims: p, placement: 'mur' };
  }
  const W = o.taille?.startsWith('3') ? 1.5 : 1.0;
  const n = W > 1.2 ? 3 : 2;
  const p = caisson(W, 0.6, 2.05, c, n, { pieds: 0.08 });
  if (o.portes === 'Avec miroir') p.push(box(W / n + 0.04, 0.6, 0.3, W / n - 0.08, 0.004, 1.5, '#D7E4E8'));
  for (let i = 0; i < n; i++) p.push(box((W * (i + 1)) / n - 0.06, 0.604, 1.0, 0.02, 0.01, 0.18, assombrir(c, 0.4)));
  return { w: W, d: 0.6, h: 2.05, prims: p, placement: 'mur' };
};

const commode: Fabrique = (o) => {
  const c = teinte(o.finition, '#C09462');
  const n = parseInt(o.tiroirs) || 3;
  const [W, H] = n >= 6 ? [1.3, 0.8] : n === 4 ? [0.9, 1.0] : [0.9, 0.85];
  return { w: W, d: 0.46, h: H, dessus: H, prims: caisson(W, 0.46, H, c, n >= 6 ? 3 : n, { pieds: 0.12, tiroirs: true }), placement: 'mur' };
};

const portant: Fabrique = (o) => {
  const c = teinte(o.matiere, NOIR);
  const p = [box(0, 0.2, 0, 0.03, 0.03, 1.6, c), box(1.07, 0.2, 0, 0.03, 0.03, 1.6, c), box(0.03, 0.2, 1.57, 1.04, 0.03, 0.03, c), box(0, 0, 0, 0.03, 0.43, 0.03, c), box(1.07, 0, 0, 0.03, 0.43, 0.03, c)];
  const vetements = ['#EDE3CF', '#22304F', '#C55D45', '#9C9A96', '#2A2A2C'];
  for (let i = 0; i < 5; i++) p.push(box(0.1 + i * 0.19, 0.06, 0.75, 0.12, 0.32, 0.78, vetements[i]));
  return { w: 1.1, d: 0.43, h: 1.6, prims: p, placement: 'mur' };
};

const miroirPied: Fabrique = (o) => ({ w: 0.5, d: 0.08, h: 1.65, placement: 'mur', prims: [box(0, 0, 0, 0.5, 0.05, 1.65, teinte(o.cadre, '#D9B98A')), box(0.04, 0.05, 0.05, 0.42, 0.004, 1.55, '#D7E4E8')] });

const coiffeuse: Fabrique = (o) => {
  const c = teinte(o.finition, BLANC);
  return { w: 0.9, d: 0.42, h: 1.4, placement: 'mur', prims: [...pieds(0.9, 0.42, 0.62, assombrir(c, 0.15), 0.04, 0.04), box(0, 0, 0.62, 0.9, 0.42, 0.14, c), box(0.2, 0, 0.76, 0.5, 0.03, 0.6, c), box(0.24, 0.03, 0.8, 0.42, 0.003, 0.52, '#D7E4E8')] };
};

const litParapluie: Fabrique = () => ({ w: 0.7, d: 1.22, h: 0.78, placement: 'mur', prims: [box(0, 0, 0, 0.7, 1.22, 0.1, '#7D8287'), box(0, 0, 0.1, 0.03, 1.22, 0.68, '#B9BEC3'), box(0.67, 0, 0.1, 0.03, 1.22, 0.68, '#B9BEC3'), box(0.03, 0, 0.1, 0.64, 0.03, 0.68, '#B9BEC3'), box(0.03, 1.19, 0.1, 0.64, 0.03, 0.68, '#B9BEC3')] });

// --- bureau ---------------------------------------------------------------------

const bureau: Fabrique = (o) => {
  const W = o.taille?.startsWith('Compact') ? 1.0 : o.taille?.startsWith('Grand') ? 1.4 : 1.2;
  const c = teinte(o.finition, '#C09462');
  if (o.type === 'Secrétaire') return { w: 0.9, d: 0.45, h: 1.1, dessus: 0.78, placement: 'mur', prims: [...pieds(0.9, 0.45, 0.3, assombrir(c, 0.2), 0.04, 0.04), box(0, 0, 0.3, 0.9, 0.45, 0.48, c), box(0, 0, 0.78, 0.9, 0.12, 0.32, c)] };
  const p = [...pieds(W, 0.6, 0.72, o.type === 'Plateau sur pieds' || o.type === 'Assis-debout' ? NOIR : assombrir(c, 0.15), 0.04, 0.04), box(0, 0, 0.72, W, 0.6, 0.04, c)];
  if (o.type === 'Avec tiroirs') p.push(box(W - 0.45, 0.1, 0.5, 0.4, 0.45, 0.22, c));
  return { w: W, d: 0.6, h: 0.76, dessus: 0.76, prims: p, placement: 'mur' };
};

const chaiseBureau: Fabrique = (o) => {
  const c = teinte(o.couleur, NOIR);
  if (o.type === 'Chaise classique') return chaise({ type: 'Scandinave', matiere: o.couleur });
  const p: Prim[] = [cyl(0.25, 0.28, 0, 0.25, 0.05, '#2E2E30'), cyl(0.25, 0.28, 0.05, 0.03, 0.36, '#8C8E91'), box(0.02, 0.06, 0.41, 0.46, 0.46, 0.07, c)];
  if (o.type !== 'Tabouret ergonomique') p.push(box(0.04, 0, 0.5, 0.42, 0.06, 0.55, c));
  return { w: 0.5, d: 0.53, h: 1.05, prims: p, placement: 'sol' };
};

const lampeBureau: Fabrique = (o) => {
  const c = teinte(o.couleur, NOIR);
  return { w: 0.3, d: 0.3, h: 0.5, placement: 'surface', prims: [cyl(0.15, 0.15, 0, 0.09, 0.02, c), box(0.135, 0.135, 0.02, 0.03, 0.03, 0.35, c), cyl(0.15, 0.15, 0.37, 0.1, 0.12, c)] };
};

const caissonBureau: Fabrique = (o) => ({ w: 0.4, d: 0.5, h: 0.6, dessus: 0.6, placement: 'sol', prims: caisson(0.4, 0.5, 0.6, teinte(o.finition, BLANC), 3, { pieds: o.roulettes === 'Avec' ? 0.06 : 0, tiroirs: true }) });

const etagereBureau: Fabrique = (o) => bibliotheque({ hauteur: o.hauteur, largeur: 'Étroite', finition: o.finition });

// --- salle de bains & entrée ---------------------------------------------------

const laveLinge: Fabrique = (o) => {
  if (o.chargement === 'Par le dessus') return { w: 0.42, d: 0.6, h: 0.86, placement: 'mur', prims: [box(0, 0, 0, 0.42, 0.6, 0.86, BLANC), box(0.04, 0.05, 0.86, 0.34, 0.45, 0.004, '#D9DCDF')] };
  return { w: 0.6, d: 0.6, h: 0.85, placement: 'mur', prims: [box(0, 0, 0, 0.6, 0.6, 0.85, BLANC), box(0.13, 0.6, 0.18, 0.34, 0.004, 0.34, '#59646E'), box(0.04, 0.6, 0.72, 0.25, 0.004, 0.08, '#C8CBCE')] };
};

const secheLinge: Fabrique = () => ({ w: 0.6, d: 0.6, h: 0.85, placement: 'mur', prims: [box(0, 0, 0, 0.6, 0.6, 0.85, '#ECEAE5'), box(0.13, 0.6, 0.18, 0.34, 0.004, 0.34, '#8D969E')] });

const meubleVasque: Fabrique = (o) => {
  const c = teinte(o.finition, '#D9B98A');
  return { w: 0.8, d: 0.46, h: 0.95, placement: 'mur', prims: [...caisson(0.8, 0.46, 0.82, c, 2, { pieds: 0.1 }), box(0.1, 0.06, 0.82, 0.6, 0.38, 0.1, '#FFFFFF'), box(0.38, 0.0, 0.92, 0.04, 0.06, 0.12, '#C7CACD')] };
};

const colonne: Fabrique = (o) => ({ w: 0.36, d: 0.32, h: 1.7, placement: 'mur', prims: rayonnages(0.36, 0.32, 1.7, teinte(o.finition, '#D8C08A'), 5, false) });

const miroirSdb: Fabrique = (o) => {
  if (o.forme === 'Armoire de toilette') return { w: 0.6, d: 0.15, h: 0.7, z: 1.15, placement: 'mural', prims: [box(0, 0, 0, 0.6, 0.15, 0.7, BLANC), box(0.03, 0.15, 0.03, 0.54, 0.004, 0.64, '#D7E4E8')] };
  return miroirMural({ forme: o.forme, cadre: 'Chromé', taille: 'Moyen' });
};

const panierLinge: Fabrique = (o) => ({ w: 0.4, d: 0.4, h: 0.55, placement: 'sol', prims: [cyl(0.2, 0.2, 0, 0.2, 0.55, teinte(o.matiere, '#C2A066'))] });

const tapisBain: Fabrique = (o) => tapis(0.8, 0.5, false, teinte(o.couleur, '#F2EFE8'));

const etendoir: Fabrique = (o) => {
  if (o.type === 'Mural') return { w: 0.8, d: 0.3, h: 0.1, z: 1.4, placement: 'mural', prims: [box(0, 0, 0, 0.8, 0.3, 0.04, '#C8CBCE')] };
  const p: Prim[] = [box(0, 0.24, 0, 0.03, 0.06, 0.9, '#C8CBCE'), box(1.17, 0.24, 0, 0.03, 0.06, 0.9, '#C8CBCE')];
  for (let i = 0; i < 6; i++) p.push(box(0.03, 0.03 + i * 0.09, 0.88, 1.14, 0.012, 0.012, '#DADDE0'));
  return { w: 1.2, d: 0.55, h: 0.9, placement: 'sol', prims: p };
};

const meubleChaussures: Fabrique = (o) => {
  const c = teinte(o.finition, BLANC);
  if (o.type === 'Banc à chaussures') return banc({ longueur: '≈ 1 m', matiere: o.finition });
  return { w: 0.8, d: 0.32, h: 0.6, dessus: 0.6, placement: 'mur', prims: caisson(0.8, 0.32, 0.6, c, 2, { pieds: 0.06 }) };
};

const porteManteau: Fabrique = (o) => {
  const c = teinte(o.matiere, '#C09462');
  if (o.type === 'Mural (patères)') return { w: 0.8, d: 0.08, h: 0.7, z: 1.1, placement: 'mural', prims: [box(0, 0, 0.6, 0.8, 0.03, 0.1, c), box(0.1, 0.04, 0.05, 0.2, 0.06, 0.55, '#22304F'), box(0.45, 0.04, 0.1, 0.18, 0.06, 0.5, '#C55D45')] };
  return { w: 0.5, d: 0.5, h: 1.78, placement: 'sol', prims: [cyl(0.25, 0.25, 0, 0.2, 0.03, c), cyl(0.25, 0.25, 0.03, 0.025, 1.72, c), sph(0.25, 0.25, 1.78, 0.045, c), box(0.31, 0.15, 0.95, 0.08, 0.22, 0.6, '#C55D45')] };
};

const videPoche: Fabrique = () => ({ w: 0.22, d: 0.16, h: 0.05, placement: 'surface', prims: [cyl(0.08, 0.08, 0, 0.08, 0.04, '#E4D7C5')] });

// --- table des dessins -----------------------------------------------------------

// --- balcon & terrasse ----------------------------------------------------------

const tableJardin: Fabrique = (o) => {
  const { w, d, ronde } = dimensionsTable({ ...o, places: o.places === '6 places' ? '6 places' : o.places === '4 places' ? '4 places' : '2 places' });
  const c = teinte(o.couleur, NOIR);
  const pc = assombrir(c, 0.15);
  if (ronde) return { w, d, h: 0.74, dessus: 0.74, placement: 'sol', prims: [cyl(w / 2, d / 2, 0, 0.18, 0.03, pc), cyl(w / 2, d / 2, 0.03, 0.04, 0.68, pc), cyl(w / 2, d / 2, 0.71, w / 2, 0.03, c)] };
  return { w, d, h: 0.74, dessus: 0.74, placement: 'sol', prims: [...pieds(w, d, 0.71, pc, 0.04, 0.05), box(0, 0, 0.71, w, d, 0.03, c)] };
};

const chaiseJardin: Fabrique = (o) => {
  const c = teinte(o.couleur, NOIR);
  const W = 0.44;
  const D = 0.46;
  const p: Prim[] = [...pieds(W, D, 0.44, assombrir(c, 0.15), 0.025, 0.03)];
  p.push(box(0, 0.05, 0.44, W, D - 0.05, 0.03, c));
  // dossier à lattes
  for (let k = 0; k < 3; k++) p.push(box(0.02, 0, 0.52 + k * 0.13, W - 0.04, 0.04, 0.07, c));
  p.push(box(0.02, 0, 0.44, 0.03, 0.04, 0.46, c), box(W - 0.05, 0, 0.44, 0.03, 0.04, 0.46, c));
  return { w: W, d: D, h: 0.9, prims: p, placement: 'sol' };
};

const COUSSIN = '#E9E1D2';

/** Assise basse de jardin (fauteuil ou banquette) : structure, coussins d'assise et de dossier */
function salonJardin(W: number, o: Opts): Modele {
  const c = o._matiere === 'Rotin' ? teinte('Rotin', '#C9A46A') : teinte(o.couleur, '#7A5134');
  const D = 0.72;
  const p: Prim[] = [box(0, 0, 0, W, D, 0.3, c)];
  p.push(box(0, 0, 0.3, W, 0.14, 0.42, c));
  p.push(box(0, 0.14, 0.3, 0.1, D - 0.14, 0.22, c), box(W - 0.1, 0.14, 0.3, 0.1, D - 0.14, 0.22, c));
  p.push(box(0.1, 0.14, 0.3, W - 0.2, D - 0.16, 0.1, COUSSIN));
  p.push(box(0.12, 0.14, 0.4, W - 0.24, 0.12, 0.28, eclaircir(COUSSIN, 0.04)));
  return { w: W, d: D, h: 0.72, prims: p, placement: 'sol' };
}

const fauteuilJardin: Fabrique = (o) => salonJardin(0.72, o);
const canapeJardin: Fabrique = (o) => salonJardin(o.places === '3 places' ? 1.8 : 1.35, o);

const tableBasseJardin: Fabrique = (o) => {
  const c = teinte(o.couleur, '#7A5134');
  return { w: 0.9, d: 0.5, h: 0.4, dessus: 0.4, placement: 'sol', prims: [...pieds(0.9, 0.5, 0.36, assombrir(c, 0.15), 0.04, 0.04), box(0, 0, 0.36, 0.9, 0.5, 0.04, c)] };
};

const transat: Fabrique = (o) => {
  const toile = teinte(o.couleur, '#D9C6A5');
  const bois = '#B88A5A';
  const W = 0.62;
  const p: Prim[] = [];
  if (o.type === 'Bain de soleil') {
    const D = 1.9;
    p.push(...pieds(W, D, 0.28, bois, 0.05, 0.05), box(0, 0.5, 0.28, W, D - 0.5, 0.06, bois), box(0.04, 0.52, 0.34, W - 0.08, D - 0.56, 0.05, toile));
    // dossier relevé côté arrière (vers -y), en marches pour rester lisible en vue isométrique
    for (let k = 0; k < 4; k++) p.push(box(0.04, 0.5 - (k + 1) * 0.12, 0.28 + k * 0.1, W - 0.08, 0.12, 0.12, toile));
    return { w: W, d: D, h: 0.72, prims: p, placement: 'sol' };
  }
  const D = 1.2;
  p.push(box(0, 0, 0, 0.04, D, 0.3, bois), box(W - 0.04, 0, 0, 0.04, D, 0.3, bois));
  p.push(box(0.04, 0.45, 0.22, W - 0.08, D - 0.45, 0.04, toile));
  for (let k = 0; k < 4; k++) p.push(box(0.04, 0.45 - (k + 1) * 0.1, 0.26 + k * 0.15, W - 0.08, 0.1, 0.15, toile));
  return { w: W, d: D, h: 0.9, prims: p, placement: 'sol' };
};

const parasol: Fabrique = (o) => {
  const toile = teinte(o.couleur, '#D9C6A5');
  const R = 0.75;
  return {
    w: 0.5, d: 0.5, h: 2.3, placement: 'sol',
    prims: [box(0.05, 0.05, 0, 0.4, 0.4, 0.1, '#6B6E70'), box(0.23, 0.23, 0.1, 0.04, 0.04, 2.0, '#E8E4DC'), cyl(0.25, 0.25, 2.1, R, 0.06, toile), cyl(0.25, 0.25, 2.16, R * 0.55, 0.08, eclaircir(toile, 0.05)), cyl(0.25, 0.25, 2.24, 0.12, 0.06, toile)],
  };
};

const MODELES: Record<string, Fabrique> = {
  canape, fauteuil, pouf, 'table-basse': tableBasse, 'table-appoint': tableAppoint, 'meuble-tv': meubleTv, television,
  bibliotheque, 'etagere-murale': etagereMurale, buffet, console: consoleM, 'tapis-salon': tapisSalon, lampadaire,
  'lampe-poser': lampePoser, 'suspension-salon': suspension, plante, miroir: (o) => miroirMural(o), cadres, deco,
  'table-manger': tableManger, chaise, 'tabouret-bar': tabouret, banc, 'suspension-repas': suspension, vaisselier,
  refrigerateur: frigo, congelateur, plaques, four, 'micro-ondes': microOndes, hotte, 'lave-vaisselle': laveVaisselle,
  cafetiere: () => petitObjet(0.24, 0.3, 0.36, '#2A2A2C'),
  bouilloire: (o) => petitObjet(0.2, 0.2, 0.24, teinte(o.couleur, BLANC), true),
  'grille-pain': (o) => petitObjet(0.3, 0.18, 0.2, teinte(o.couleur, BLANC)),
  'petit-electro': () => petitObjet(0.18, 0.18, 0.38, '#E9E7E2', true),
  poubelle, ilot,
  lit, matelas, sommier, chevet, 'lampe-chevet': lampeChevet, armoire, commode, portant, 'miroir-pied': miroirPied,
  coiffeuse, 'tapis-chambre': tapisChambre, 'lit-parapluie': litParapluie,
  bureau, 'chaise-bureau': chaiseBureau, 'lampe-bureau': lampeBureau, caisson: caissonBureau, 'etagere-bureau': etagereBureau,
  'lave-linge': laveLinge, 'seche-linge': secheLinge, 'meuble-vasque': meubleVasque, 'colonne-sdb': colonne,
  'miroir-sdb': miroirSdb, 'panier-linge': panierLinge, 'tapis-bain': tapisBain, etendoir,
  'table-jardin': tableJardin, 'chaise-jardin': chaiseJardin, 'fauteuil-jardin': fauteuilJardin, 'canape-jardin': canapeJardin,
  'table-basse-jardin': tableBasseJardin, transat, parasol,
  'meuble-chaussures': meubleChaussures, 'porte-manteau': porteManteau, 'miroir-entree': (o) => miroirMural(o, 'Moyen'), 'vide-poche': videPoche,
};

/** Dessin 3D d'un meuble du catalogue, ou null s'il n'est pas représenté sur le plan */
// Le catalogue est volontairement simple (matière + couleur « larges ») : on traduit ces choix
// vers les options que lisent les dessins (finition, cadre, teinte de la matière…).
const MATIERES_VISIBLES = ['Verre', 'Marbre', 'Rotin', 'Cannage'];
const SUSPENSIONS: Record<string, string> = { Rotin: 'Rotin', Verre: 'Globe en verre', Métal: 'Métal', 'Papier / tissu': 'Papier' };

function normaliser(id: string, options: Opts): Opts {
  const o: Opts = { ...options };
  const c = o.couleur;
  if (c) {
    if (!o.finition) o.finition = c;
    if (!o.cadre) o.cadre = c;
  }
  if (o.matiere) {
    o._matiere = o.matiere;
    if (id.startsWith('suspension') && !o.type) o.type = SUSPENSIONS[o.matiere] ?? 'Métal';
    if (id === 'lit' && !o.tete) o.tete = o.matiere === 'Métal' ? 'Métal' : o.matiere === 'Tissu' ? 'Tissu' : 'Bois';
    if (o.matiere === 'Rotin') {
      o.finition = 'Rotin';
      if (id.startsWith('suspension')) o.couleur = 'Rotin';
    }
    if (id !== 'canape' && id !== 'fauteuil' && c && !MATIERES_VISIBLES.includes(o.matiere)) o.matiere = c;
  }
  return o;
}

export function modele(id: string, options: Opts): Modele | null {
  const f = MODELES[id];
  return f ? f(normaliser(id, options)) : null;
}

export const aUnDessin = (id: string) => id in MODELES;

// --- objets dessinés seulement en vignette (catalogue, liste) : ils ne sont pas posés sur le plan ---------

const objet = (prims: Prim[]): Modele => ({ w: 0.5, d: 0.5, h: 0.5, placement: 'surface', prims });

/** Pli de tissu suspendu : bandes alternées, plus ou moins profondes */
function pans(x0: number, largeur: number, h: number, c: string, voile: boolean): Prim[] {
  const n = 6;
  const l = largeur / n;
  return Array.from({ length: n }, (_, i) => {
    const cc = i % 2 ? assombrir(c, 0.1) : c;
    const d = i % 2 ? 0.035 : 0.06;
    return voile ? vitre(x0 + i * l, 0.02, 0, l, d, h, eclaircir(cc, 0.1), 0.7) : box(x0 + i * l, 0.02, 0, l, d, h, cc);
  });
}

/** Linge plié : piles de rectangles, avec un liseré sur l'avant */
function pile(couleurs: string[], w: number, d: number, e: number, lisere?: string): Prim[] {
  const p: Prim[] = [];
  couleurs.forEach((c, i) => {
    const r = i * 0.015;
    p.push(box(r, r, i * e, w - 2 * r, d - 2 * r, e, c));
    if (lisere) p.push(box(r + 0.03, d - r, i * e + e * 0.35, w - 2 * r - 0.06, 0.003, e * 0.25, lisere));
  });
  return p;
}

const SEULEMENT_VIGNETTE: Record<string, Fabrique> = {
  luminaire: (o) => {
    const c = teinte(o.couleur, BLANC);
    return objet([
      cyl(0, 0, 0.62, 0.06, 0.03, c),
      box(-0.006, -0.006, 0.36, 0.012, 0.012, 0.26, NOIR),
      cyl(0, 0, 0.3, 0.06, 0.06, assombrir(c, 0.05)),
      cyl(0, 0, 0.12, 0.2, 0.18, assombrir(c, 0.06)),
      sph(0, 0, 0.1, 0.05, '#F6E7B0'),
    ]);
  },
  rideaux: (o) => {
    const occultant = o.type === 'Rideaux occultants';
    const c = teinte(o.couleur, occultant ? '#9A9893' : '#E8DFCF');
    return objet([box(-0.05, 0, 1.12, 1.5, 0.03, 0.03, NOIR), ...pans(0, 0.62, 1.1, c, !occultant), ...pans(0.78, 0.62, 1.1, c, !occultant)]);
  },
  'rideaux-occultants': (o) => {
    const c = teinte(o.couleur, '#9A9893');
    return objet([box(-0.05, 0, 1.12, 1.5, 0.03, 0.03, NOIR), ...pans(0, 0.62, 1.1, c, false), ...pans(0.78, 0.62, 1.1, c, false)]);
  },
  'coussins-plaid': (o) => {
    const c = teinte(o.couleur, '#D9C6A5');
    const plaid = assombrir(c, 0.25);
    return objet([
      ...pile([plaid, eclaircir(plaid, 0.08), plaid], 0.6, 0.42, 0.04, eclaircir(plaid, 0.4)),
      box(0.04, 0.06, 0.12, 0.4, 0.13, 0.38, c),
      box(0.12, 0.19, 0.12, 0.012, 0.012, 0.012, assombrir(c, 0.2)),
      box(0.3, 0.22, 0.12, 0.26, 0.12, 0.26, eclaircir(c, 0.25)),
    ]);
  },
  'linge-lit': (o) => {
    const c = teinte(o.couleur, BLANC);
    const ruban = '#C9B79A';
    return objet([
      ...pile([c, eclaircir(c, 0.3), c], 0.62, 0.45, 0.06),
      box(0.06, 0.05, 0.18, 0.5, 0.34, 0.09, eclaircir(c, 0.4)),
      // ruban qui tient la pile
      box(0.28, 0.45, 0, 0.06, 0.004, 0.18, ruban),
      box(0.28, 0.05, 0.27, 0.06, 0.34, 0.004, ruban),
      box(0.28, 0.39, 0.18, 0.06, 0.004, 0.09, ruban),
    ]);
  },
  'oreillers-couettes': () => {
    const couette = '#F7F5F0';
    const couture = '#D6CFC2';
    return objet([
      box(0, 0, 0, 0.75, 0.5, 0.24, couette),
      // coutures du matelassage
      ...[0.25, 0.5].map((x) => box(x - 0.002, 0.5, 0.02, 0.004, 0.003, 0.2, couture)),
      ...[0.25, 0.5].map((x) => box(x - 0.002, 0.08, 0.24, 0.004, 0.42, 0.003, couture)),
      box(0.08, 0.06, 0.243, 0.58, 0.36, 0.13, '#FFFFFF'),
      box(0.08, 0.42, 0.3, 0.58, 0.003, 0.012, couture),
    ]);
  },
  vaisselle: () =>
    objet([
      ...Array.from({ length: 5 }, (_, i) => cyl(0.15, 0.15, i * 0.018, 0.14 - (i === 4 ? 0.03 : 0), 0.018, i % 2 ? '#ECE8E0' : '#FBFAF7')),
      cyl(0.4, 0.17, 0, 0.05, 0.02, '#E3DED4'),
      cyl(0.4, 0.17, 0.02, 0.085, 0.06, '#FBFAF7'),
      cyl(0.4, 0.17, 0.075, 0.07, 0.006, '#E3DED4'),
    ]),
  'verres-tasses': () =>
    objet([
      cyl(0.08, 0.1, 0, 0.04, 0.12, '#D7E4E8'),
      cyl(0.08, 0.1, 0.04, 0.034, 0.05, '#BFD3DA'),
      cyl(0.2, 0.06, 0, 0.04, 0.12, '#D7E4E8'),
      cyl(0.27, 0.22, 0, 0.055, 0.1, '#C55D45'),
      box(0.325, 0.215, 0.025, 0.03, 0.014, 0.05, '#C55D45'),
      cyl(0.27, 0.22, 0.1, 0.05, 0.004, '#5A3A2A'),
    ]),
  couverts: () =>
    objet([
      cyl(0.1, 0.1, 0, 0.07, 0.13, '#C9A54C'),
      box(0.07, 0.08, 0.13, 0.012, 0.012, 0.1, '#BFC3C7'),
      sph(0.076, 0.086, 0.24, 0.022, '#D5D8DB'),
      box(0.1, 0.1, 0.13, 0.012, 0.012, 0.13, '#BFC3C7'),
      box(0.098, 0.095, 0.26, 0.016, 0.022, 0.04, '#D5D8DB'),
      box(0.12, 0.08, 0.13, 0.012, 0.012, 0.08, '#BFC3C7'),
      box(0.115, 0.075, 0.21, 0.024, 0.008, 0.045, '#D5D8DB'),
    ]),
  ustensiles: () =>
    objet([
      cyl(0.13, 0.13, 0, 0.12, 0.13, '#5B5E62'),
      cyl(0.13, 0.13, 0.13, 0.12, 0.01, '#3E4144'),
      sph(0.13, 0.13, 0.16, 0.025, NOIR),
      box(0.25, 0.12, 0.08, 0.14, 0.025, 0.025, NOIR),
      cyl(0.36, 0.38, 0, 0.13, 0.04, '#2E3033'),
      box(0.36, 0.5, 0.02, 0.025, 0.2, 0.025, '#8A6A4A'),
    ]),
  'linge-cuisine': () => objet(pile(['#F4F1EA', '#E9E3D6', '#F4F1EA', '#E9E3D6'], 0.4, 0.28, 0.035, '#C55D45')),
  'linge-toilette': () => objet(pile(['#DCE8EC', '#FBFAF7', '#DCE8EC', '#FBFAF7'], 0.45, 0.32, 0.07, '#7FA3B0')),
  'kit-entretien': () =>
    objet([
      cyl(0.18, 0.2, 0, 0.13, 0.24, '#5E8FA8'),
      cyl(0.18, 0.2, 0.24, 0.11, 0.005, '#3F6E86'),
      sph(0.18, 0.2, 0.25, 0.08, '#C9C4B8'),
      box(0.4, 0.15, 0, 0.26, 0.07, 0.05, '#C55D45'),
      box(0.51, 0.175, 0.05, 0.03, 0.03, 1.0, '#B88A5A'),
    ]),
  'boite-outils': () =>
    objet([
      box(0, 0, 0, 0.45, 0.22, 0.17, '#C0392B'),
      box(0, 0, 0.17, 0.45, 0.22, 0.04, '#A03024'),
      box(0.12, 0.1, 0.21, 0.02, 0.02, 0.06, NOIR),
      box(0.31, 0.1, 0.21, 0.02, 0.02, 0.06, NOIR),
      box(0.12, 0.1, 0.27, 0.21, 0.02, 0.02, NOIR),
      box(0.03, 0.3, 0, 0.3, 0.035, 0.035, '#B88A5A'),
      box(0.3, 0.27, 0, 0.05, 0.1, 0.05, '#5B5E62'),
    ]),
};

/** Dessin d'un article pour sa vignette : son modèle du plan, ou un dessin d'objet qui ne va pas sur le plan */
export function dessinVignette(id: string, options: Opts): Modele | null {
  const f = SEULEMENT_VIGNETTE[id];
  return f ? f(normaliser(id, options)) : modele(id, options);
}

export const aUneVignette = (id: string) => id in MODELES || id in SEULEMENT_VIGNETTE;
