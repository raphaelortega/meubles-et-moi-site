// Petit moteur de dessin en perspective isométrique (SVG), sans dépendance.
// Toutes les mesures sont en mètres. Repère : x vers l'est, y vers le sud (vers le visiteur), z vers le haut.
// L'appartement est vu depuis le sud-est, au-dessus : les murs nord (y = 0) et ouest (x = 0) sont au fond.

export type Prim =
  | { k: 'box'; x: number; y: number; z: number; w: number; d: number; h: number; c: string; uid?: string; op?: number }
  /** Cylindre vertical : x, y = centre de la base */
  | { k: 'cyl'; x: number; y: number; z: number; r: number; h: number; c: string; uid?: string }
  /** Sphère : x, y, z = centre */
  | { k: 'sph'; x: number; y: number; z: number; r: number; c: string; uid?: string }
  /** Quart de cercle à plat (sens d'ouverture d'une porte) : centre (x, y), du vecteur u (porte fermée) au vecteur w (porte ouverte) */
  | { k: 'arc'; x: number; y: number; z: number; r: number; ux: number; uy: number; wx: number; wy: number; c: string; uid?: string };

export const box = (x: number, y: number, z: number, w: number, d: number, h: number, c: string): Prim => ({ k: 'box', x, y, z, w, d, h, c });
/** Volume translucide (vitre) */
export const vitre = (x: number, y: number, z: number, w: number, d: number, h: number, c: string, op = 0.45): Prim => ({ k: 'box', x, y, z, w, d, h, c, op });
export const cyl = (x: number, y: number, z: number, r: number, h: number, c: string): Prim => ({ k: 'cyl', x, y, z, r, h, c });
export const sph = (x: number, y: number, z: number, r: number, c: string): Prim => ({ k: 'sph', x, y, z, r, c });
export const arc = (x: number, y: number, z: number, r: number, u: [number, number], w: [number, number], c: string): Prim => ({ k: 'arc', x, y, z, r, ux: u[0], uy: u[1], wx: w[0], wy: w[1], c });

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
export const ECHELLE = 40; // pixels SVG par mètre

/**
 * Point de vue : phi est l'angle (en degrés) de la direction où se trouve l'observateur, vue de dessus
 * (45 = depuis le sud-est, la vue isométrique d'origine) ; la scène tourne autour du point (ox, oy).
 */
export interface Vue3D { phi: number; ox: number; oy: number }
export const VUE_ISO: Vue3D = { phi: 45, ox: 0, oy: 0 };

const KX = Math.SQRT2 * COS * ECHELLE;
const KY = Math.SQRT2 * SIN * ECHELLE;
const trigo = (v: Vue3D) => {
  const r = (v.phi * Math.PI) / 180;
  return { c: Math.cos(r), s: Math.sin(r) };
};

export function proj(x: number, y: number, z: number, v: Vue3D = VUE_ISO): [number, number] {
  const { c, s } = trigo(v);
  const X = x - v.ox;
  const Y = y - v.oy;
  return [(X * s - Y * c) * KX, (X * c + Y * s) * KY - z * ECHELLE];
}

/** Point du sol (z = 0) qui se projette en (sx, sy) : inverse de proj */
export function versSol(sx: number, sy: number, v: Vue3D = VUE_ISO): [number, number] {
  const { c, s } = trigo(v);
  const a = sx / KX; // X·s − Y·c
  const b = sy / KY; // X·c + Y·s
  return [a * s + b * c + v.ox, -a * c + b * s + v.oy];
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

export interface Boite { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

export function boite(p: Prim): Boite {
  if (p.k === 'box') return { x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.d, z0: p.z, z1: p.z + p.h };
  if (p.k === 'cyl') return { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r, z0: p.z, z1: p.z + p.h };
  if (p.k === 'arc') {
    const xs = [p.x, p.x + p.r * p.ux, p.x + p.r * p.wx, p.x + p.r * (p.ux + p.wx)];
    const ys = [p.y, p.y + p.r * p.uy, p.y + p.r * p.wy, p.y + p.r * (p.uy + p.wy)];
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: p.z, z1: p.z + 0.001 };
  }
  return { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r, z0: p.z - p.r, z1: p.z + p.r };
}

/** Contour d'un volume à l'écran : polygone convexe (enveloppe des 8 coins projetés) et son rectangle */
interface Ecran { x0: number; x1: number; y0: number; y1: number; pts: [number, number][] }

function enveloppe(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const croix = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const bas: [number, number][] = [];
  for (const q of p) {
    while (bas.length >= 2 && croix(bas[bas.length - 2], bas[bas.length - 1], q) <= 1e-9) bas.pop();
    bas.push(q);
  }
  const haut: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (haut.length >= 2 && croix(haut[haut.length - 2], haut[haut.length - 1], q) <= 1e-9) haut.pop();
    haut.push(q);
  }
  return bas.slice(0, -1).concat(haut.slice(0, -1));
}

function ecran(b: Boite, v: Vue3D): Ecran {
  const pts: [number, number][] = [];
  for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) pts.push(proj(x, y, z, v));
  const env = enveloppe(pts);
  return { x0: Math.min(...env.map((q) => q[0])), x1: Math.max(...env.map((q) => q[0])), y0: Math.min(...env.map((q) => q[1])), y1: Math.max(...env.map((q) => q[1])), pts: env };
}

const TOL = 0.1; // pixels
/** Les contours se recouvrent-ils vraiment ? (rectangles d'abord, puis axes séparateurs des deux polygones) */
function chevauche(a: Ecran, b: Ecran): boolean {
  if (!(a.x0 < b.x1 - TOL && b.x0 < a.x1 - TOL && a.y0 < b.y1 - TOL && b.y0 < a.y1 - TOL)) return false;
  for (const poly of [a.pts, b.pts]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const nx = y1 - y2, ny = x2 - x1;
      const l = Math.hypot(nx, ny);
      if (l < 1e-9) continue;
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const [x, y] of a.pts) { const t = (x * nx + y * ny) / l; if (t < amin) amin = t; if (t > amax) amax = t; }
      for (const [x, y] of b.pts) { const t = (x * nx + y * ny) / l; if (t < bmin) bmin = t; if (t > bmax) bmax = t; }
      if (amax <= bmin + TOL || bmax <= amin + TOL) return false;
    }
  }
  return true;
}

const EPS = 0.001;
// Objet plat posé au sol (tapis) : toujours dessiné sous les meubles
const plat = (b: Boite) => b.z1 <= 0.013 && b.z0 >= -0.001;

/**
 * Position de a par rapport à b, vu depuis la direction (c, s) : −1 si a est derrière, 1 si a est devant.
 * Volumes séparés : le plan qui les sépare donne la réponse exacte.
 * Volumes qui s'interpénètrent un peu (pied dans une assise, meuble contre une cloison) :
 * on prend l'axe où ils se recouvrent le moins, comme s'ils étaient séparés le long de cet axe.
 */
function position(a: Boite, b: Boite, c: number, s: number): number {
  const pa = plat(a), pb = plat(b);
  if (pa && !pb && b.z0 >= -0.001) return -1;
  if (pb && !pa && a.z0 >= -0.001) return 1;
  // vu d'en haut, ce qui est entièrement au-dessus est toujours devant
  if (a.z1 <= b.z0 + EPS) return -1;
  if (b.z1 <= a.z0 + EPS) return 1;
  if (a.x1 <= b.x0 + EPS) return c >= 0 ? -1 : 1;
  if (b.x1 <= a.x0 + EPS) return c >= 0 ? 1 : -1;
  if (a.y1 <= b.y0 + EPS) return s >= 0 ? -1 : 1;
  if (b.y1 <= a.y0 + EPS) return s >= 0 ? 1 : -1;
  // interpénétration (réponse « faible », ±0,5) : axe du plus petit recouvrement, relatif à la taille du plus petit des deux
  const axe = (a0: number, a1: number, b0: number, b1: number) => (Math.min(a1, b1) - Math.max(a0, b0)) / Math.max(1e-6, Math.min(a1 - a0, b1 - b0));
  const rx = axe(a.x0, a.x1, b.x0, b.x1);
  const ry = axe(a.y0, a.y1, b.y0, b.y1);
  const rz = axe(a.z0, a.z1, b.z0, b.z1);
  const sens = (va: number, vb: number, d: number) => (va === vb ? 0 : (va < vb) === (d >= 0) ? -0.5 : 0.5);
  if (rz <= rx && rz <= ry) {
    const r = sens(a.z0 + a.z1, b.z0 + b.z1, 1);
    if (r) return r;
  }
  if (rx <= ry) return sens(a.x0 + a.x1, b.x0 + b.x1, c) || sens(a.y0 + a.y1, b.y0 + b.y1, s);
  return sens(a.y0 + a.y1, b.y0 + b.y1, s) || sens(a.x0 + a.x1, b.x0 + b.x1, c);
}

export function trier(prims: Prim[], v: Vue3D = VUE_ISO): Prim[] {
  const n = prims.length;
  const { c, s } = trigo(v);
  const b = prims.map(boite);
  const e = b.map((q) => ecran(q, v));
  const prof = b.map((q) => Math.SQRT2 * (((q.x0 + q.x1) / 2) * c + ((q.y0 + q.y1) / 2) * s) + (q.z0 + q.z1) / 4);
  // arêtes « fortes » (volumes séparés : ordre certain) et « faibles » (volumes qui s'interpénètrent)
  const suivants: { j: number; fort: boolean }[][] = Array.from({ length: n }, () => []);
  const forts = new Array<number>(n).fill(0);
  const faibles = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!chevauche(e[i], e[j])) continue;
      const r = position(b[i], b[j], c, s);
      const fort = Math.abs(r) === 1;
      let avant: number;
      let apres: number;
      if (r < 0) [avant, apres] = [i, j];
      else if (r > 0) [avant, apres] = [j, i];
      else [avant, apres] = prof[i] <= prof[j] ? [i, j] : [j, i];
      suivants[avant].push({ j: apres, fort });
      if (fort) forts[apres]++;
      else faibles[apres]++;
    }
  }

  const fait = new Array<boolean>(n).fill(false);
  const ordre: Prim[] = [];
  for (let k = 0; k < n; k++) {
    let choix = -1;
    for (let i = 0; i < n; i++) {
      if (fait[i] || forts[i] + faibles[i] > 0) continue;
      if (choix < 0 || prof[i] < prof[choix]) choix = i;
    }
    // cycle : on sacrifie d'abord un ordre « faible » (interpénétration), jamais un ordre certain si possible
    if (choix < 0) for (let i = 0; i < n; i++) if (!fait[i] && forts[i] === 0 && (choix < 0 || faibles[i] < faibles[choix] || (faibles[i] === faibles[choix] && prof[i] < prof[choix]))) choix = i;
    if (choix < 0) for (let i = 0; i < n; i++) if (!fait[i] && (choix < 0 || forts[i] < forts[choix] || (forts[i] === forts[choix] && prof[i] < prof[choix]))) choix = i;
    fait[choix] = true;
    ordre.push(prims[choix]);
    for (const a of suivants[choix]) {
      if (a.fort) forts[a.j]--;
      else faibles[a.j]--;
    }
  }
  return ordre;
}

/** Ce qui est au niveau du sol (dalles, seuils, tapis, joints) : dessiné avant tout le reste */
export const auSol = (p: Prim) => boite(p).z1 <= 0.013;

/** Ordre de dessin en deux couches : d'abord tout ce qui est au sol, puis les volumes */
export function trierEnCouches(prims: Prim[], v: Vue3D = VUE_ISO): { sol: Prim[]; volumes: Prim[] } {
  return { sol: trier(prims.filter(auSol), v), volumes: trier(prims.filter((p) => !auSol(p)), v) };
}

/**
 * Découpe des pavés pour qu'aucun n'en traverse un autre (murs qui se croisent aux angles, etc.) :
 * le plus haut garde la partie commune. Les autres formes sont rendues telles quelles.
 */
export function desintersecter(prims: Prim[]): Prim[] {
  const ordre = prims.map((p, i) => ({ p, i, z1: boite(p).z1 })).sort((a, b) => b.z1 - a.z1 || a.i - b.i);
  const gardes: Prim[] = [];
  for (const { p } of ordre) {
    if (p.k !== 'box') { gardes.push(p); continue; }
    let morceaux: Extract<Prim, { k: 'box' }>[] = [p];
    for (const q of gardes) {
      if (q.k !== 'box') continue;
      const suite: typeof morceaux = [];
      for (const m of morceaux) {
        const recouvre = m.x < q.x + q.w - 1e-4 && q.x < m.x + m.w - 1e-4 && m.y < q.y + q.d - 1e-4 && q.y < m.y + m.d - 1e-4 && m.z < q.z + q.h - 1e-4 && q.z < m.z + m.h - 1e-4;
        if (!recouvre) { suite.push(m); continue; }
        // m moins q, dans le plan (x, y) : jusqu'à quatre morceaux
        const x0 = Math.max(m.x, q.x), x1 = Math.min(m.x + m.w, q.x + q.w);
        if (q.x > m.x + 1e-4) suite.push({ ...m, w: q.x - m.x });
        if (q.x + q.w < m.x + m.w - 1e-4) suite.push({ ...m, x: q.x + q.w, w: m.x + m.w - (q.x + q.w) });
        if (q.y > m.y + 1e-4) suite.push({ ...m, x: x0, w: x1 - x0, d: q.y - m.y });
        if (q.y + q.d < m.y + m.d - 1e-4) suite.push({ ...m, x: x0, w: x1 - x0, y: q.y + q.d, d: m.y + m.d - (q.y + q.d) });
      }
      morceaux = suite;
    }
    gardes.push(...morceaux);
  }
  return gardes;
}

// ---------------------------------------------------------------------------
// Conversion en formes SVG
// ---------------------------------------------------------------------------

export type Forme =
  | { t: 'poly'; points: string; fill: string; uid?: string; opacite?: number }
  | { t: 'path'; d: string; fill: string; uid?: string; opacite?: number; trait?: string }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; uid?: string; opacite?: number };

export function formes(primsTries: Prim[], v: Vue3D = VUE_ISO): Forme[] {
  const out: Forme[] = [];
  const pt = (x: number, y: number, z: number) => {
    const [a, b] = proj(x, y, z, v);
    return `${a.toFixed(1)},${b.toFixed(1)}`;
  };
  const { c: cv, s: sv } = trigo(v);
  for (const p of primsTries) {
    const uid = p.uid;
    if (p.k === 'box') {
      const { x, y, z, w, d, h, c } = p;
      const opacite = p.op;
      if (h > 0.0005) {
        // faces tournées vers l'observateur : sud ou nord, est ou ouest (éclairage fixe)
        const fy = sv >= 0 ? y + d : y;
        const fx = cv >= 0 ? x + w : x;
        out.push({ t: 'poly', uid, opacite, fill: assombrir(c, sv >= 0 ? 0.06 : 0.14), points: [pt(x, fy, z), pt(x + w, fy, z), pt(x + w, fy, z + h), pt(x, fy, z + h)].join(' ') });
        out.push({ t: 'poly', uid, opacite, fill: assombrir(c, cv >= 0 ? 0.2 : 0.1), points: [pt(fx, y, z), pt(fx, y + d, z), pt(fx, y + d, z + h), pt(fx, y, z + h)].join(' ') });
      }
      out.push({ t: 'poly', uid, opacite, fill: eclaircir(c, 0.1), points: [pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)].join(' ') });
    } else if (p.k === 'cyl') {
      const [hx, hy] = proj(p.x, p.y, p.z + p.h, v);
      const [, by] = proj(p.x, p.y, p.z, v);
      const rx = p.r * Math.SQRT2 * COS * ECHELLE;
      const ry = p.r * Math.SQRT2 * SIN * ECHELLE;
      out.push({
        t: 'path',
        uid,
        fill: assombrir(p.c, 0.14),
        d: `M${(hx - rx).toFixed(1)} ${hy.toFixed(1)} L${(hx - rx).toFixed(1)} ${by.toFixed(1)} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(hx + rx).toFixed(1)} ${by.toFixed(1)} L${(hx + rx).toFixed(1)} ${hy.toFixed(1)} Z`,
      });
      out.push({ t: 'ellipse', uid, cx: hx, cy: hy, rx, ry, fill: eclaircir(p.c, 0.08) });
    } else if (p.k === 'arc') {
      const pts: string[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = (k / 16) * (Math.PI / 2);
        const [a, b] = proj(p.x + p.r * (Math.cos(t) * p.ux + Math.sin(t) * p.wx), p.y + p.r * (Math.cos(t) * p.uy + Math.sin(t) * p.wy), p.z, v);
        pts.push(`${a.toFixed(1)} ${b.toFixed(1)}`);
      }
      const [hx, hy] = proj(p.x, p.y, p.z, v);
      const centre = `${hx.toFixed(1)} ${hy.toFixed(1)}`;
      out.push({ t: 'path', uid, fill: p.c, opacite: 0.16, d: `M${centre} L${pts.join(' L')} Z` });
      out.push({ t: 'path', uid, fill: 'none', trait: p.c, d: `M${centre} L${pts.join(' L')} Z` });
    } else {
      const [cx, cy] = proj(p.x, p.y, p.z, v);
      const r = p.r * ECHELLE;
      out.push({ t: 'ellipse', uid, cx, cy, rx: r, ry: r, fill: p.c });
      out.push({ t: 'ellipse', uid, cx: cx - r * 0.3, cy: cy - r * 0.32, rx: r * 0.45, ry: r * 0.4, fill: '#ffffff', opacite: 0.22 });
    }
  }
  return out;
}

/** Cadre (viewBox) qui englobe tous les volumes */
export function cadre(prims: Prim[], marge = 12, v: Vue3D = VUE_ISO): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of prims) {
    const b = boite(p);
    for (const [x, y, z] of [[b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x0, b.y1, b.z0], [b.x1, b.y1, b.z0], [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1]]) {
      const [sx, sy] = proj(x, y, z, v);
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
  }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 100, h: 100 };
  return { x: x0 - marge, y: y0 - marge, w: x1 - x0 + marge * 2, h: y1 - y0 + marge * 2 };
}
