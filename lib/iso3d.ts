// Petit moteur de dessin en perspective isométrique (SVG), sans dépendance.
// Toutes les mesures sont en mètres. Repère : x vers l'est, y vers le sud (vers le visiteur), z vers le haut.
// L'appartement est vu depuis le sud-est, au-dessus : les murs nord (y = 0) et ouest (x = 0) sont au fond.

export type Prim =
  | { k: 'box'; x: number; y: number; z: number; w: number; d: number; h: number; c: string; uid?: string; op?: number }
  /** Cylindre vertical : x, y = centre de la base */
  | { k: 'cyl'; x: number; y: number; z: number; r: number; h: number; c: string; uid?: string }
  /** Sphère : x, y, z = centre */
  | { k: 'sph'; x: number; y: number; z: number; r: number; c: string; uid?: string };

export const box = (x: number, y: number, z: number, w: number, d: number, h: number, c: string): Prim => ({ k: 'box', x, y, z, w, d, h, c });
/** Volume translucide (vitre) */
export const vitre = (x: number, y: number, z: number, w: number, d: number, h: number, c: string, op = 0.45): Prim => ({ k: 'box', x, y, z, w, d, h, c, op });
export const cyl = (x: number, y: number, z: number, r: number, h: number, c: string): Prim => ({ k: 'cyl', x, y, z, r, h, c });
export const sph = (x: number, y: number, z: number, r: number, c: string): Prim => ({ k: 'sph', x, y, z, r, c });

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
export const ECHELLE = 40; // pixels SVG par mètre

export function proj(x: number, y: number, z: number): [number, number] {
  return [(x - y) * COS * ECHELLE, ((x + y) * SIN - z) * ECHELLE];
}

/** Point du sol (z = 0) qui se projette en (sx, sy) : inverse de proj */
export function versSol(sx: number, sy: number): [number, number] {
  const a = sx / (COS * ECHELLE); // x − y
  const b = sy / (SIN * ECHELLE); // x + y
  return [(a + b) / 2, (b - a) / 2];
}

// ---------------------------------------------------------------------------
// Couleurs
// ---------------------------------------------------------------------------

function hexVersRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function melanger(hex: string, vers: string, t: number): string {
  const a = hexVersRgb(hex);
  const b = hexVersRgb(vers);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const eclaircir = (hex: string, t: number) => melanger(hex, '#ffffff', t);
export const assombrir = (hex: string, t: number) => melanger(hex, '#000000', t);

// ---------------------------------------------------------------------------
// Rotation et déplacement d'un groupe de volumes
// ---------------------------------------------------------------------------

export type Rotation = 0 | 90 | 180 | 270;

/**
 * Tourne un objet dessiné dans son repère local (emprise W × D, face avant vers +y)
 * puis le pose en (ox, oy, oz). rot 90 : face avant vers l'est ; 180 : vers le nord ; 270 : vers l'ouest.
 */
export function poser(prims: Prim[], W: number, D: number, rot: Rotation, ox: number, oy: number, oz = 0, uid?: string): Prim[] {
  return prims.map((p) => {
    let q: Prim;
    if (p.k === 'box') {
      let { x, y, w, d } = p;
      if (rot === 90) [x, y, w, d] = [p.y, W - (p.x + p.w), p.d, p.w];
      else if (rot === 180) [x, y] = [W - (p.x + p.w), D - (p.y + p.d)];
      else if (rot === 270) [x, y, w, d] = [D - (p.y + p.d), p.x, p.d, p.w];
      q = { ...p, x: x + ox, y: y + oy, z: p.z + oz, w, d };
    } else {
      let { x, y } = p;
      if (rot === 90) [x, y] = [p.y, W - p.x];
      else if (rot === 180) [x, y] = [W - p.x, D - p.y];
      else if (rot === 270) [x, y] = [D - p.y, p.x];
      q = { ...p, x: x + ox, y: y + oy, z: p.z + oz };
    }
    if (uid !== undefined) q.uid = uid;
    return q;
  });
}

// ---------------------------------------------------------------------------
// Ordre de dessin (algorithme du peintre avec tri topologique)
// ---------------------------------------------------------------------------

interface Boite { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

function boite(p: Prim): Boite {
  if (p.k === 'box') return { x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.d, z0: p.z, z1: p.z + p.h };
  if (p.k === 'cyl') return { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r, z0: p.z, z1: p.z + p.h };
  return { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r, z0: p.z - p.r, z1: p.z + p.r };
}

// Contour à l'écran d'un volume : un hexagone, décrit par ses intervalles sur trois axes
// (x - y, x - z, y - z). Deux contours se chevauchent si et seulement si les trois intervalles se chevauchent.
interface Ecran { h0: number; h1: number; u0: number; u1: number; v0: number; v1: number }

function ecran(b: Boite): Ecran {
  return { h0: b.x0 - b.y1, h1: b.x1 - b.y0, u0: b.x0 - b.z1, u1: b.x1 - b.z0, v0: b.y0 - b.z1, v1: b.y1 - b.z0 };
}

const TOL = 0.002;
const chevauche = (a: Ecran, b: Ecran) =>
  a.h0 < b.h1 - TOL && b.h0 < a.h1 - TOL && a.u0 < b.u1 - TOL && b.u0 < a.u1 - TOL && a.v0 < b.v1 - TOL && b.v0 < a.v1 - TOL;

const EPS = 0.001;
// Objet plat posé au sol (tapis) : toujours dessiné sous les meubles
const plat = (b: Boite) => b.z1 - b.z0 <= 0.025 && b.z0 >= -0.001 && b.z0 <= 0.02;

function derriere(a: Boite, b: Boite): boolean {
  if (plat(a) && !plat(b) && b.z0 >= -0.001) return true;
  return a.x1 <= b.x0 + EPS || a.y1 <= b.y0 + EPS || a.z1 <= b.z0 + EPS;
}

export function trier(prims: Prim[]): Prim[] {
  const n = prims.length;
  const b = prims.map(boite);
  const e = b.map(ecran);
  const prof = b.map((q) => (q.x0 + q.x1) / 2 + (q.y0 + q.y1) / 2 + (q.z0 + q.z1) / 4);
  const suivants: number[][] = Array.from({ length: n }, () => []);
  const entrants = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!chevauche(e[i], e[j])) continue;
      const ij = derriere(b[i], b[j]);
      const ji = derriere(b[j], b[i]);
      let avant: number;
      let apres: number;
      if (ij && !ji) [avant, apres] = [i, j];
      else if (ji && !ij) [avant, apres] = [j, i];
      else [avant, apres] = prof[i] <= prof[j] ? [i, j] : [j, i];
      suivants[avant].push(apres);
      entrants[apres]++;
    }
  }

  const fait = new Array<boolean>(n).fill(false);
  const ordre: Prim[] = [];
  for (let k = 0; k < n; k++) {
    let choix = -1;
    for (let i = 0; i < n; i++) {
      if (fait[i] || entrants[i] > 0) continue;
      if (choix < 0 || prof[i] < prof[choix]) choix = i;
    }
    if (choix < 0) {
      // cycle : on prend le plus éloigné restant
      for (let i = 0; i < n; i++) if (!fait[i] && (choix < 0 || prof[i] < prof[choix])) choix = i;
    }
    fait[choix] = true;
    ordre.push(prims[choix]);
    for (const s of suivants[choix]) entrants[s]--;
  }
  return ordre;
}

// ---------------------------------------------------------------------------
// Conversion en formes SVG
// ---------------------------------------------------------------------------

export type Forme =
  | { t: 'poly'; points: string; fill: string; uid?: string; opacite?: number }
  | { t: 'path'; d: string; fill: string; uid?: string; opacite?: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; uid?: string; opacite?: number };

const pt = (x: number, y: number, z: number) => {
  const [a, b] = proj(x, y, z);
  return `${a.toFixed(1)},${b.toFixed(1)}`;
};

export function formes(primsTries: Prim[]): Forme[] {
  const out: Forme[] = [];
  for (const p of primsTries) {
    const uid = p.uid;
    if (p.k === 'box') {
      const { x, y, z, w, d, h, c } = p;
      const opacite = p.op;
      if (h > 0.0005) {
        out.push({ t: 'poly', uid, opacite, fill: assombrir(c, 0.06), points: [pt(x, y + d, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x, y + d, z + h)].join(' ') });
        out.push({ t: 'poly', uid, opacite, fill: assombrir(c, 0.2), points: [pt(x + w, y, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x + w, y, z + h)].join(' ') });
      }
      out.push({ t: 'poly', uid, opacite, fill: eclaircir(c, 0.1), points: [pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)].join(' ') });
    } else if (p.k === 'cyl') {
      const [hx, hy] = proj(p.x, p.y, p.z + p.h);
      const [, by] = proj(p.x, p.y, p.z);
      const rx = p.r * Math.SQRT2 * COS * ECHELLE;
      const ry = p.r * Math.SQRT2 * SIN * ECHELLE;
      out.push({
        t: 'path',
        uid,
        fill: assombrir(p.c, 0.14),
        d: `M${(hx - rx).toFixed(1)} ${hy.toFixed(1)} L${(hx - rx).toFixed(1)} ${by.toFixed(1)} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(hx + rx).toFixed(1)} ${by.toFixed(1)} L${(hx + rx).toFixed(1)} ${hy.toFixed(1)} Z`,
      });
      out.push({ t: 'ellipse', uid, cx: hx, cy: hy, rx, ry, fill: eclaircir(p.c, 0.08) });
    } else {
      const [cx, cy] = proj(p.x, p.y, p.z);
      const r = p.r * ECHELLE;
      out.push({ t: 'ellipse', uid, cx, cy, rx: r, ry: r, fill: p.c });
      out.push({ t: 'ellipse', uid, cx: cx - r * 0.3, cy: cy - r * 0.32, rx: r * 0.45, ry: r * 0.4, fill: '#ffffff', opacite: 0.22 });
    }
  }
  return out;
}

/** Cadre (viewBox) qui englobe tous les volumes */
export function cadre(prims: Prim[], marge = 12): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of prims) {
    const b = boite(p);
    for (const [x, y, z] of [[b.x0, b.y1, b.z0], [b.x1, b.y0, b.z0], [b.x0, b.y0, b.z1], [b.x1, b.y1, b.z0]]) {
      const [sx, sy] = proj(x, y, z);
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
  }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 100, h: 100 };
  return { x: x0 - marge, y: y0 - marge, w: x1 - x0 + marge * 2, h: y1 - y0 + marge * 2 };
}
