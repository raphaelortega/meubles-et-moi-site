'use client';

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCw, Pencil, Trash2, X, Plus, Minus, Maximize2, RefreshCw, Expand, Shrink } from 'lucide-react';
import { trierEnCouches, formes, cadre, proj, versSol, poser, Forme, Prim, Vue3D } from '@/lib/iso3d';
import { construireScene, lireCle, MARGE_MUR, poseLibre, poseProche, fondPour, centreLogement, placerEtiquette, ArticleProjet, Piece3D, MeubleScene, PoseManuelle, Scene } from '@/lib/plan3d';
import { modele, dessinVignette } from '@/lib/modeles3d';
import { MEUBLE_PAR_ID } from '@/data/catalogue';

/** Meuble du catalogue en train d'être glissé vers le plan (le navigateur ne donne son contenu qu'au moment du dépôt) */
export const glisseCatalogue: { id: string | null } = { id: null };
const UID_DEPOT = '__depot';

const base = (uid?: string) => (uid ? lireCle(uid).uid : undefined);

interface FormesProps {
  liste: Forme[];
  recents?: string[];
  surbrillance?: string | null;
  /** Exemplaire sélectionné (contour) et exemplaire en cours de déplacement (estompé) */
  selection?: string | null;
  estompe?: string | null;
  deplacables?: Set<string>;
  interactif?: boolean;
}

const Formes = memo(function Formes({ liste, recents = [], surbrillance, selection, estompe, deplacables, interactif }: FormesProps) {
  return (
    <>
      {liste.map((f, k) => {
        const uid = base(f.uid);
        const marque = (uid && uid === surbrillance) || (f.uid && f.uid === selection);
        const deplacable = Boolean(f.uid && deplacables?.has(f.uid));
        const commun = {
          fill: f.fill,
          opacity: f.uid && f.uid === estompe ? 0.18 : f.opacite,
          className: `${uid && recents.includes(uid) ? 'mm-pop' : ''} ${interactif && f.uid ? (deplacable ? 'cursor-grab' : 'cursor-pointer') : ''}`,
          stroke: marque ? '#C55D45' : f.t === 'path' && f.trait ? f.trait : f.t === 'poly' && f.opacite === undefined ? f.fill : undefined,
          strokeWidth: marque ? 1.6 : f.t === 'path' && f.trait ? 1 : 0.4,
          strokeLinejoin: 'round' as const,
          'data-cle': interactif ? f.uid : undefined,
        };
        if (f.t === 'poly') return <polygon key={k} points={f.points} {...commun} />;
        if (f.t === 'path') return <path key={k} d={f.d} {...commun} />;
        return <ellipse key={k} cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} {...commun} stroke={commun.stroke === f.fill ? undefined : commun.stroke} />;
      })}
    </>
  );
});

const emprise = (m: MeubleScene, rot: number) => (rot === 90 || rot === 270 ? { fw: m.d, fd: m.w } : { fw: m.w, fd: m.d });
const arrondir = (v: number) => Math.round(v * 20) / 20; // au 5 cm
const MARGE = 0.06;

/** Losange du sol (rectangle du logement au sol, projeté selon le point de vue) */
const losange = (v: Vue3D, x: number, y: number, w: number, d: number) =>
  [proj(x, y, 0, v), proj(x + w, y, 0, v), proj(x + w, y + d, 0, v), proj(x, y + d, 0, v)].map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');

/** Angle de vue ramené entre 0 et 360° */
const angle = (a: number) => ((a % 360) + 360) % 360;

const ZOOM_MAX = 6;
/** Caméra : zoom et centre du cadrage, en unités SVG */
interface Camera { z: number; cx: number; cy: number }

interface Glisse {
  m: MeubleScene;
  piece: Piece3D;
  pose: PoseManuelle;
  libre: boolean;
  /** Cases libres du sol (en coordonnées du logement), pour montrer où le meuble peut aller */
  cases: [number, number, number, number][];
}

interface Plan3DProps {
  pieces: Piece3D[];
  articles: ArticleProjet[];
  recents: string[];
  surbrillance?: string | null;
  /** Ouvre la fiche d'un article */
  onSelect?: (uid: string) => void;
  /** Un meuble a été déplacé ou tourné à la main (meubles : disposition affichée avant le déplacement) */
  onDeplacer?: (m: MeubleScene, piece: string, pose: PoseManuelle, meubles: MeubleScene[]) => void;
  /** Supprime un exemplaire de meuble du projet */
  onSupprimer?: (m: MeubleScene) => void;
  /** Un meuble du catalogue est déposé sur le plan (pose : null si le placement automatique s'en charge) */
  onDeposer?: (meubleId: string, piece: string, pose: PoseManuelle | null, meubles: MeubleScene[]) => void;
  onMessage?: (texte: string) => void;
  /** Plan affiché en grand (plein cadre) */
  agrandi?: boolean;
  onAgrandir?: () => void;
  className?: string;
}

interface VueNiveauProps extends Plan3DProps {
  /** Boutons de choix du niveau, affichés au-dessus des commandes de la vue */
  choixNiveaux?: React.ReactNode;
  /** Nom du niveau, quand plusieurs vues sont affichées côte à côte */
  titreNiveau?: string;
  /** Vue étroite : nom du niveau en haut, commandes sans texte */
  compact?: boolean;
}

/** Vue 3D d'un niveau du logement, meublé avec les articles du projet. Les meubles posés au sol se déplacent à la main. */
const VueNiveau: React.FC<VueNiveauProps> = ({ pieces, articles, recents, surbrillance, onSelect, onDeplacer, onSupprimer, onDeposer, onMessage, agrandi, onAgrandir, className, choixNiveaux, titreNiveau, compact }) => {
  // point de vue : on fait tourner le logement en le faisant glisser (phi en degrés, 45 = vue d'origine)
  const [phi, setPhi] = useState(45);
  const centre = useMemo(() => centreLogement(pieces), [pieces]);
  const v3: Vue3D = useMemo(() => ({ phi, ...centre }), [phi, centre]);
  // les murs du fond ne changent qu'en passant d'un quart de vue à l'autre : la scène n'est recalculée qu'à ce moment
  const fond = fondPour(phi).join('');
  const scene: Scene = useMemo(() => construireScene(pieces, articles, fond === 'NO' ? 45 : fond === 'NE' ? 135 : fond === 'SE' ? 225 : 315), [pieces, articles, fond]);
  const { nbDessines, deplacables } = useMemo(() => {
    const uids = new Set(scene.prims.map((p) => base(p.uid)).filter(Boolean));
    return { nbDessines: uids.size, deplacables: new Set(scene.meubles.map((m) => m.cle)) };
  }, [scene]);
  // sols d'abord (les cases du déplacement se posent dessus), puis les volumes, toujours par-dessus les sols
  const { listeSol, listeVolumes } = useMemo(() => {
    const { sol, volumes } = trierEnCouches(scene.prims, v3);
    return { listeSol: formes(sol, v3), listeVolumes: formes(volumes, v3) };
  }, [scene, v3]);
  // cadre commun à tous les angles de vue, pour que le logement ne change pas de taille en tournant
  const vue = useMemo(() => {
    const coins: Prim[] = pieces.map((p) => ({ k: 'box', x: p.x - 0.12, y: p.y - 0.12, z: -0.12, w: p.w + 0.24, d: p.d + 0.24, h: 2.72 + 0.9, c: '#000' }));
    const cadres = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => cadre(coins, 14, { phi: a, ...centre }));
    const x0 = Math.min(...cadres.map((c) => c.x)), y0 = Math.min(...cadres.map((c) => c.y));
    const x1 = Math.max(...cadres.map((c) => c.x + c.w)), y1 = Math.max(...cadres.map((c) => c.y + c.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }, [pieces, centre]);
  const interactif = Boolean(onDeplacer);

  // --- zoom et déplacement de la vue ---
  const [cam, setCam] = useState<Camera | null>(null);
  const camera: Camera = cam ?? { z: 1, cx: vue.x + vue.w / 2, cy: vue.y + vue.h / 2 };
  useEffect(() => setCam(null), [pieces]);
  const borner = useCallback(
    (c: Camera): Camera | null => {
      const z = Math.min(Math.max(c.z, 1), ZOOM_MAX);
      if (z <= 1.001) return null;
      return { z, cx: Math.min(Math.max(c.cx, vue.x), vue.x + vue.w), cy: Math.min(Math.max(c.cy, vue.y), vue.y + vue.h) };
    },
    [vue],
  );
  const cadrage = { w: vue.w / camera.z, h: vue.h / camera.z };
  const viewBox = `${camera.cx - cadrage.w / 2} ${camera.cy - cadrage.h / 2} ${cadrage.w} ${cadrage.h}`;
  /** Unités SVG par pixel d'écran, et centre de la zone de dessin à l'écran */
  const echelleEcran = (z: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { u: Math.max(vue.w / z / r.width, vue.h / z / r.height), mx: r.left + r.width / 2, my: r.top + r.height / 2 };
  };
  /** Zoom en gardant fixe le point de l'écran (ex, ey) */
  const zoomer = useCallback(
    (facteur: number, ex?: number, ey?: number) => {
      setCam((c0) => {
        const c = c0 ?? { z: 1, cx: vue.x + vue.w / 2, cy: vue.y + vue.h / 2 };
        const r = svgRef.current?.getBoundingClientRect();
        if (!r || !r.width) return c0;
        const z = Math.min(Math.max(c.z * facteur, 1), ZOOM_MAX);
        const mx = r.left + r.width / 2, my = r.top + r.height / 2;
        const u0 = Math.max(vue.w / c.z / r.width, vue.h / c.z / r.height);
        const u1 = Math.max(vue.w / z / r.width, vue.h / z / r.height);
        const px = ex ?? mx, py = ey ?? my;
        const sx = c.cx + (px - mx) * u0, sy = c.cy + (py - my) * u0;
        return borner({ z, cx: sx - (px - mx) * u1, cy: sy - (py - my) * u1 });
      });
    },
    [vue, borner],
  );
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const pince = useRef<{ dist: number; z0: number; sx: number; sy: number } | null>(null);
  const pano = useRef<{ x: number; y: number; cx: number; cy: number; id: number; bouge: boolean; tourner: boolean; phi0: number } | null>(null);
  const [panoActif, setPanoActif] = useState(false);

  // molette : Ctrl + molette (ou pincement du pavé tactile) zoome ; la molette seule déplace la vue quand elle est zoomée
  const camRef = useRef(camera);
  camRef.current = camera;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const roue = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomer(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      } else if (camRef.current.z > 1.001) {
        e.preventDefault();
        const c = camRef.current;
        const r = svg.getBoundingClientRect();
        const u = Math.max(vue.w / c.z / r.width, vue.h / c.z / r.height);
        setCam(borner({ z: c.z, cx: c.cx + e.deltaX * u, cy: c.cy + e.deltaY * u }));
      }
    };
    svg.addEventListener('wheel', roue, { passive: false });
    return () => svg.removeEventListener('wheel', roue);
  }, [zoomer, borner, vue]);

  const svgRef = useRef<SVGSVGElement>(null);
  const boiteRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const depart = useRef<{ cle: string; ecranX: number; ecranY: number; solX: number; solY: number; bouge: boolean; id: number } | null>(null);

  const meuble = useCallback((cle: string | null) => (cle ? scene.meubles.find((m) => m.cle === cle) ?? null : null), [scene]);
  const pieceDe = useCallback((id: string) => pieces.find((p) => p.id === id) ?? null, [pieces]);
  // la sélection disparaît si le meuble n'est plus dessiné
  useEffect(() => {
    if (selection && !meuble(selection)) setSelection(null);
  }, [selection, meuble]);

  /** Coordonnées SVG d'un événement */
  const versSvg = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [pt.x, pt.y];
  };

  /** Cases du sol libres (pavage de 25 cm jusqu'aux murs) dans les pièces où le meuble peut aller */
  const casesLibres = (m: MeubleScene): [number, number, number, number][] => {
    const pas = 0.25;
    const out: [number, number, number, number][] = [];
    // tous les meubles peuvent changer de pièce
    const cibles = pieces.filter((p) => p.type !== 'escalier');
    for (const p of cibles) {
      const obs = (scene.obstacles[p.id] ?? []).filter((o) => o.cle !== m.cle);
      const x0 = MARGE_MUR, y0 = MARGE_MUR, x1 = p.w - MARGE_MUR, y1 = p.d - MARGE_MUR;
      for (let y = y0; y < y1 - 0.02; y += pas) {
        for (let x = x0; x < x1 - 0.02; x += pas) {
          const cw = Math.min(pas, x1 - x);
          const cd = Math.min(pas, y1 - y);
          const prise = obs.some((o) => x < o.x1 - 0.01 && x + cw > o.x0 + 0.01 && y < o.y1 - 0.01 && y + cd > o.y0 + 0.01);
          if (!prise) out.push([p.x + x, p.y + y, cw, cd]);
        }
      }
    }
    return out;
  };

  const enregistrer = (m: MeubleScene, p: Piece3D, pose: PoseManuelle, voulu: boolean) => {
    const obs = scene.obstacles[p.id] ?? [];
    if (voulu) {
      onDeplacer?.(m, p.id, pose, scene.meubles);
      return true;
    }
    const proche = poseProche(p, obs, m.cle, { ...m }, pose);
    if (proche) {
      onDeplacer?.(m, p.id, proche, scene.meubles);
      onMessage?.('Décalé pour ne rien chevaucher');
      return true;
    }
    onMessage?.('Pas assez de place ici');
    return false;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || e.button === 2) {
      // clic droit ou molette enfoncée : déplacer la vue
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      pano.current = { x: e.clientX, y: e.clientY, cx: camera.cx, cy: camera.cy, id: e.pointerId, bouge: false, tourner: false, phi0: phi };
      return;
    }
    if (e.button > 0) return;
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svgRef.current?.setPointerCapture(e.pointerId);
    if (pointeurs.current.size >= 2) {
      // deux doigts : on zoome, et on abandonne le déplacement en cours
      const [a, b] = Array.from(pointeurs.current.values());
      const ech = echelleEcran(camera.z);
      depart.current = null;
      pano.current = null;
      setPanoActif(false);
      setGlisse(null);
      if (ech) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        pince.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: camera.z, sx: camera.cx + (mx - ech.mx) * ech.u, sy: camera.cy + (my - ech.my) * ech.u };
      }
      return;
    }
    const cle = interactif ? (e.target as Element).closest('[data-cle]')?.getAttribute('data-cle') ?? null : null;
    const pt = versSvg(e);
    if (!cle || !pt) {
      // fond : glisser fait tourner le logement (Maj + glisser : déplacer la vue zoomée)
      pano.current = { x: e.clientX, y: e.clientY, cx: camera.cx, cy: camera.cy, id: e.pointerId, bouge: false, tourner: !e.shiftKey, phi0: phi };
      return;
    }
    const [solX, solY] = versSol(pt[0], pt[1], v3);
    depart.current = { cle, ecranX: e.clientX, ecranY: e.clientY, solX, solY, bouge: false, id: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointeurs.current.has(e.pointerId)) pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pi = pince.current;
    if (pi && pointeurs.current.size >= 2) {
      const [a, b] = Array.from(pointeurs.current.values());
      const z = Math.min(Math.max(pi.z0 * (Math.hypot(a.x - b.x, a.y - b.y) / pi.dist), 1), ZOOM_MAX);
      const ech = echelleEcran(z);
      if (ech) setCam(borner({ z, cx: pi.sx - ((a.x + b.x) / 2 - ech.mx) * ech.u, cy: pi.sy - ((a.y + b.y) / 2 - ech.my) * ech.u }));
      return;
    }
    const pa = pano.current;
    if (pa && pa.id === e.pointerId) {
      if (!pa.bouge && Math.hypot(e.clientX - pa.x, e.clientY - pa.y) < 5) return;
      if (!pa.bouge) {
        pa.bouge = true;
        setPanoActif(true);
      }
      if (pa.tourner) {
        setPhi(angle(pa.phi0 + (e.clientX - pa.x) * 0.45));
        return;
      }
      const ech = echelleEcran(camera.z);
      if (ech && camera.z > 1.001) setCam(borner({ z: camera.z, cx: pa.cx - (e.clientX - pa.x) * ech.u, cy: pa.cy - (e.clientY - pa.y) * ech.u }));
      return;
    }
    const d = depart.current;
    if (!d || d.id !== e.pointerId || !deplacables.has(d.cle)) return;
    if (!d.bouge && Math.hypot(e.clientX - d.ecranX, e.clientY - d.ecranY) < 5) return;
    const m = meuble(d.cle);
    const pt = versSvg(e);
    if (!m || !pt) return;
    const origine = pieceDe(m.piece);
    if (!origine) return;
    if (!d.bouge) {
      d.bouge = true;
      setSelection(d.cle);
    }
    const [sx, sy] = versSol(pt[0], pt[1], v3);
    const { fw, fd } = emprise(m, m.rot);
    // position voulue, dans le repère du logement
    const ax = origine.x + m.x + (sx - d.solX);
    const ay = origine.y + m.y + (sy - d.solY);
    let p = glisse?.piece ?? origine;
    {
      // tous les meubles peuvent changer de pièce
      const cx = ax + fw / 2;
      const cy = ay + fd / 2;
      p = pieces.find((q) => cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + q.d) ?? p;
    }
    let x = arrondir(ax - p.x);
    let y = arrondir(ay - p.y);
    // reste dans la pièce, et se colle au mur quand on s'en approche
    x = Math.min(Math.max(x, MARGE), Math.max(MARGE, p.w - fw - MARGE));
    y = Math.min(Math.max(y, MARGE), Math.max(MARGE, p.d - fd - MARGE));
    if (x - MARGE < 0.15) x = MARGE;
    if (y - MARGE < 0.15) y = MARGE;
    if (p.w - MARGE - (x + fw) < 0.15) x = Math.max(MARGE, p.w - MARGE - fw);
    if (p.d - MARGE - (y + fd) < 0.15) y = Math.max(MARGE, p.d - MARGE - fd);
    const pose: PoseManuelle = { rot: m.rot, x, y };
    const libre = poseLibre(p, scene.obstacles[p.id] ?? [], m.cle, { ...m }, pose);
    setGlisse((g) => ({ m, piece: p, pose, libre, cases: g?.m.cle === m.cle ? g.cases : casesLibres(m) }));
  };

  const finPointeur = (e: React.PointerEvent<SVGSVGElement>) => {
    pointeurs.current.delete(e.pointerId);
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (pince.current) {
      // fin du pincement : le doigt restant ne déplace rien
      if (pointeurs.current.size === 0) pince.current = null;
      return true;
    }
    const pa = pano.current;
    if (pa && pa.id === e.pointerId) {
      pano.current = null;
      setPanoActif(false);
      if (!pa.bouge) setSelection(null);
      return true;
    }
    return false;
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (finPointeur(e)) return;
    const d = depart.current;
    depart.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (d.bouge && glisse) {
      enregistrer(glisse.m, glisse.piece, glisse.pose, glisse.libre);
      setGlisse(null);
      setSelection(glisse.m.cle);
      return;
    }
    setGlisse(null);
    // simple clic : un meuble déplaçable se sélectionne, les autres ouvrent leur fiche
    if (deplacables.has(d.cle)) {
      setSelection(d.cle);
      boiteRef.current?.focus({ preventScroll: true });
    } else {
      setSelection(null);
      const uid = base(d.cle);
      if (uid) onSelect?.(uid);
    }
  };

  const tourner = () => {
    const m = meuble(selection);
    const p = m && pieceDe(m.piece);
    if (!m || !p) return;
    const rot = ((m.rot + 90) % 360) as PoseManuelle['rot'];
    const avant = emprise(m, m.rot);
    const apres = emprise(m, rot);
    const pose = { rot, x: arrondir(m.x + avant.fw / 2 - apres.fw / 2), y: arrondir(m.y + avant.fd / 2 - apres.fd / 2) };
    enregistrer(m, p, pose, poseLibre(p, scene.obstacles[p.id] ?? [], m.cle, { ...m }, pose));
  };

  const decaler = (vx: number, vy: number) => {
    // flèches dans le sens de l'écran : droite de l'écran = (sin φ, −cos φ), haut = (−cos φ, −sin φ), ramenés à l'axe le plus proche
    const r = (phi * Math.PI) / 180;
    const wx = vx * Math.sin(r) + vy * Math.cos(r);
    const wy = -vx * Math.cos(r) + vy * Math.sin(r);
    const pas = Math.hypot(vx, vy);
    const [dx, dy] = Math.abs(wx) >= Math.abs(wy) ? [Math.sign(wx) * pas, 0] : [0, Math.sign(wy) * pas];
    const m = meuble(selection);
    const p = m && pieceDe(m.piece);
    if (!m || !p) return;
    const pose = { rot: m.rot, x: arrondir(m.x + dx), y: arrondir(m.y + dy) };
    if (poseLibre(p, scene.obstacles[p.id] ?? [], m.cle, { ...m }, pose)) onDeplacer?.(m, p.id, pose, scene.meubles);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selection) return;
    const pas = 0.1;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => decaler(-pas, 0),
      ArrowRight: () => decaler(pas, 0),
      ArrowUp: () => decaler(0, -pas),
      ArrowDown: () => decaler(0, pas),
      r: tourner,
      R: tourner,
      Escape: () => setSelection(null),
    };
    const a = actions[e.key];
    if (a) {
      e.preventDefault();
      // Échap désélectionne le meuble sans fermer la fenêtre du devis
      e.stopPropagation();
      a();
    }
  };

  // position de la barre d'outils au-dessus du meuble sélectionné
  const [barre, setBarre] = useState<{ x: number; y: number } | null>(null);
  const placerBarre = useCallback(() => {
    const m = meuble(selection);
    const p = m && pieceDe(m.piece);
    const svg = svgRef.current;
    const boite = boiteRef.current;
    const ctm = svg?.getScreenCTM();
    if (!m || !p || !svg || !boite || !ctm || glisse) {
      setBarre(null);
      return;
    }
    const { fw, fd } = emprise(m, m.rot);
    const [sx, sy] = proj(p.x + m.x + fw / 2, p.y + m.y + fd / 2, m.h, v3);
    const ecran = new DOMPoint(sx, sy).matrixTransform(ctm);
    const r = boite.getBoundingClientRect();
    setBarre({ x: Math.min(Math.max(ecran.x - r.left, 70), r.width - 70), y: Math.max(ecran.y - r.top - 14, 46) });
  }, [selection, meuble, pieceDe, glisse, v3]);
  useLayoutEffect(placerBarre, [placerBarre, scene, viewBox]);
  useEffect(() => {
    const boite = boiteRef.current;
    if (!boite || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => placerBarre());
    ro.observe(boite);
    return () => ro.disconnect();
  }, [placerBarre]);

  // --- dépôt d'un meuble glissé depuis le catalogue (ordinateur) ---
  const essais = useRef(new Map<string, MeubleScene | null>());
  useEffect(() => essais.current.clear(), [scene]);
  /** Le meuble tel qu'il serait placé dans la pièce, pour connaître sa taille et son orientation */
  const meubleEssai = (id: string, p: Piece3D): MeubleScene | null => {
    const cleEssai = `${id}|${p.id}`;
    if (essais.current.has(cleEssai)) return essais.current.get(cleEssai) ?? null;
    const meu = MEUBLE_PAR_ID[id];
    let m: MeubleScene | null = null;
    if (meu) {
      const essai: ArticleProjet = { uid: UID_DEPOT, meubleId: id, piece: p.id, options: Object.fromEntries(meu.options.map((o) => [o.id, o.defaut])), quantite: 1, precisions: '' };
      m = construireScene(pieces, [...articles, essai], phi).meubles.find((x) => x.uid === UID_DEPOT) ?? null;
    }
    essais.current.set(cleEssai, m);
    return m;
  };
  const pointDeDepot = (e: React.DragEvent) => {
    const pt = versSvg(e);
    if (!pt) return null;
    const [sx, sy] = versSol(pt[0], pt[1], v3);
    const p = pieces.find((q) => sx >= q.x && sx <= q.x + q.w && sy >= q.y && sy <= q.y + q.d && q.type !== 'escalier');
    return p ? { p, sx, sy } : null;
  };
  const poseDeDepot = (m: MeubleScene, p: Piece3D, sx: number, sy: number): PoseManuelle => {
    const { fw, fd } = emprise(m, m.rot);
    const x = arrondir(sx - p.x - fw / 2);
    const y = arrondir(sy - p.y - fd / 2);
    return {
      rot: m.rot,
      x: Math.min(Math.max(x, MARGE), Math.max(MARGE, p.w - fw - MARGE)),
      y: Math.min(Math.max(y, MARGE), Math.max(MARGE, p.d - fd - MARGE)),
    };
  };
  const [survolDepot, setSurvolDepot] = useState(false);
  const onDragOver = (e: React.DragEvent) => {
    const id = glisseCatalogue.id;
    if (!onDeposer || !id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setSurvolDepot(true);
    const ici = pointDeDepot(e);
    const m = ici ? meubleEssai(id, ici.p) : null;
    if (!ici || !m) {
      if (glisse) setGlisse(null);
      return;
    }
    const pose = poseDeDepot(m, ici.p, ici.sx, ici.sy);
    if (glisse && glisse.piece.id === ici.p.id && glisse.m.cle === m.cle && glisse.pose.x === pose.x && glisse.pose.y === pose.y) return;
    const libre = poseLibre(ici.p, scene.obstacles[ici.p.id] ?? [], m.cle, { ...m }, pose);
    setGlisse((g) => ({ m, piece: ici.p, pose, libre, cases: g?.m.cle === m.cle ? g.cases : casesLibres(m) }));
  };
  const finDepot = () => {
    setSurvolDepot(false);
    setGlisse(null);
  };
  const onDragLeave = (e: React.DragEvent) => {
    const vers = e.relatedTarget as Node | null;
    if (vers && boiteRef.current?.contains(vers)) return;
    finDepot();
  };
  const onDrop = (e: React.DragEvent) => {
    const id = glisseCatalogue.id ?? e.dataTransfer.getData('text/plain');
    finDepot();
    if (!onDeposer || !id || !MEUBLE_PAR_ID[id]) return;
    e.preventDefault();
    glisseCatalogue.id = null;
    const ici = pointDeDepot(e);
    if (!ici) {
      onMessage?.('Déposez le meuble dans une pièce');
      return;
    }
    const m = meubleEssai(id, ici.p);
    if (!m) {
      // meuble non dessiné ou pièce pleine : il est ajouté à la pièce et placé automatiquement
      onDeposer(id, ici.p.id, null, scene.meubles);
      return;
    }
    const voulue = poseDeDepot(m, ici.p, ici.sx, ici.sy);
    const obs = scene.obstacles[ici.p.id] ?? [];
    const pose = poseLibre(ici.p, obs, m.cle, { ...m }, voulue) ? voulue : poseProche(ici.p, obs, m.cle, { ...m }, voulue);
    if (!pose) {
      onMessage?.('Pas assez de place ici');
      return;
    }
    onDeposer(id, ici.p.id, pose, scene.meubles);
  };

  // dessin du meuble en cours de déplacement
  const fantome = useMemo(() => {
    if (!glisse) return null;
    const { m, piece: p, pose } = glisse;
    const mod = modele(m.meubleId, m.options);
    if (!mod) return null;
    const prims: Prim[] = poser(mod.prims, mod.w, mod.d, pose.rot, p.x + pose.x, p.y + pose.y, 0);
    const { sol, volumes } = trierEnCouches(prims, v3);
    return formes([...sol, ...volumes], v3);
  }, [glisse, v3]);

  const selectionne = meuble(selection);

  return (
    <div
      ref={boiteRef}
      data-depot-apercu={glisse && survolDepot ? '' : undefined}
      className={`${className ?? ''} outline-none ${survolDepot ? 'ring-2 ring-inset ring-[#C55D45]/60 rounded-2xl' : ''}`}
      tabIndex={interactif ? -1 : undefined}
      onKeyDown={interactif ? onKeyDown : undefined}
      onDragOver={onDeposer ? onDragOver : undefined}
      onDragLeave={onDeposer ? onDragLeave : undefined}
      onDrop={onDeposer ? onDrop : undefined}
    >
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className={`w-full h-full select-none ${glisse || panoActif ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ touchAction: 'none' }}
        role="img"
        aria-label={`Illustration de votre logement : ${nbDessines} meuble${nbDessines > 1 ? 's' : ''} représenté${nbDessines > 1 ? 's' : ''}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={(e) => {
          finPointeur(e);
          depart.current = null;
          setGlisse(null);
        }}
      >
        <style>{`
          @keyframes mmTombe { from { transform: translateY(-26px); opacity: 0; } to { transform: none; opacity: 1; } }
          .mm-pop { animation: mmTombe .55s cubic-bezier(.16,1,.3,1) both; }
          @media (prefers-reduced-motion: reduce) { .mm-pop { animation: none; } }
        `}</style>
        <Formes liste={listeSol} recents={recents} surbrillance={surbrillance} selection={selection} estompe={glisse?.m.cle ?? null} deplacables={deplacables} interactif={interactif} />
        {glisse && (
          <g pointerEvents="none">
            {/* cases de sol libres, jusqu'aux murs : posées sur le sol, sous les meubles */}
            {glisse.cases.map(([x, y, cw, cd], k) => (
              <polygon key={k} points={losange(v3, x + 0.02, y + 0.02, cw - 0.04, cd - 0.04)} fill="#2E8B57" opacity={0.26} />
            ))}
            <polygon
              points={losange(v3, glisse.piece.x + glisse.pose.x, glisse.piece.y + glisse.pose.y, emprise(glisse.m, glisse.pose.rot).fw, emprise(glisse.m, glisse.pose.rot).fd)}
              fill={glisse.libre ? '#2E8B57' : '#C0392B'}
              opacity={0.4}
              stroke={glisse.libre ? '#2E8B57' : '#C0392B'}
              strokeWidth={1.2}
            />
          </g>
        )}
        <Formes liste={listeVolumes} recents={recents} surbrillance={surbrillance} selection={selection} estompe={glisse?.m.cle ?? null} deplacables={deplacables} interactif={interactif} />
        {fantome && (
          <g pointerEvents="none">
            <Formes liste={fantome} />
          </g>
        )}
        {scene.etiquettes.map((brute, k) => {
          const [ex, ey] = placerEtiquette(brute, v3);
          const e = { ...brute, x: ex, y: ey };
          return e.titre ? (
            <g key={`t${k}`} pointerEvents="none" transform={`translate(${e.x.toFixed(1)} ${e.y.toFixed(1)})`}>
              <rect x={-(e.nom.length * 4.1 + 12)} y={-11} width={e.nom.length * 8.2 + 24} height={21} rx={10.5} fill="#063B39" />
              <text textAnchor="middle" y={4} fontSize={12} fontWeight={800} fill="#ffffff" style={{ fontFamily: 'inherit' }}>
                {e.nom}
              </text>
            </g>
          ) : (
          <g key={k} pointerEvents="none" transform={`translate(${e.x.toFixed(1)} ${e.y.toFixed(1)})`}>
            <rect x={-(e.nom.length * 3.1 + 8)} y={-8} width={e.nom.length * 6.2 + 16} height={15} rx={7.5} fill="#ffffff" opacity={0.85} />
            <text textAnchor="middle" y={3} fontSize={9} fontWeight={700} fill="#063B39" style={{ fontFamily: 'inherit' }}>
              {e.nom}
            </text>
          </g>
          );
        })}
      </svg>
      {titreNiveau && (
        <span className={`absolute left-3 z-10 bottom-11 sm:bottom-auto sm:top-[7.25rem] px-2.5 py-1 rounded-full bg-[#063B39] text-white text-[10px] sm:text-[11px] font-bold pointer-events-none`}>{titreNiveau}</span>
      )}
      {/* zoom, rotation de la vue et choix du niveau */}
      <div className="absolute right-1.5 bottom-1.5 sm:right-2 sm:bottom-2 lg:bottom-14 z-10 flex flex-row-reverse sm:flex-col items-end gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
        {choixNiveaux}
        <div className={`${compact ? 'hidden sm:flex' : 'flex'} flex-col sm:flex-row items-center gap-0.5 p-0.5 rounded-full bg-white/85 sm:bg-white/95 max-sm:backdrop-blur-sm border border-black/10 shadow-sm`}>
          <button type="button" onClick={() => zoomer(1 / 1.4)} disabled={camera.z <= 1.001} className="w-8 h-8 rounded-full text-[#063B39] hover:bg-[#FAF8F5] disabled:opacity-30 flex items-center justify-center" aria-label="Dézoomer">
            <Minus className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => zoomer(1.4)} disabled={camera.z >= ZOOM_MAX - 0.01} className="w-8 h-8 rounded-full text-[#063B39] hover:bg-[#FAF8F5] disabled:opacity-30 flex items-center justify-center" aria-label="Zoomer">
            <Plus className="w-4 h-4" />
          </button>
          {camera.z > 1.001 && (
            <button type="button" onClick={() => setCam(null)} className="w-8 h-8 rounded-full text-[#063B39] hover:bg-[#FAF8F5] flex items-center justify-center" aria-label="Voir tout le logement">
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPhi((a) => angle(a + 90))}
            className="w-8 sm:w-auto h-8 sm:pl-2 sm:pr-2.5 rounded-full text-[#063B39] hover:bg-[#FAF8F5] flex items-center justify-center gap-1 text-[11px] font-bold"
            aria-label="Faire pivoter la vue d'un quart de tour"
          >
            <RefreshCw className="w-3.5 h-3.5" /> <span className={compact ? 'hidden' : 'hidden sm:inline'}>Pivoter</span>
          </button>
          {onAgrandir && (
            <button
              type="button"
              onClick={onAgrandir}
              className="w-8 sm:w-auto h-8 sm:pl-2 sm:pr-2.5 rounded-full text-[#063B39] hover:bg-[#FAF8F5] flex items-center justify-center gap-1 text-[11px] font-bold"
              aria-label={agrandi ? 'Réduire le plan' : 'Agrandir le plan'}
            >
              {agrandi ? <Shrink className="w-3.5 h-3.5" /> : <Expand className="w-3.5 h-3.5" />}
              <span className={compact ? 'hidden' : 'hidden sm:inline'}>{agrandi ? 'Réduire' : 'Agrandir'}</span>
            </button>
          )}
        </div>
      </div>
      {barre && selectionne && (
        <div
          className="absolute z-10 -translate-x-1/2 -translate-y-full flex items-center gap-1 p-1 rounded-full bg-white shadow-lg border border-black/5"
          style={{ left: barre.x, top: barre.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={tourner} className="h-8 px-2.5 rounded-full text-[11px] font-bold text-[#063B39] hover:bg-[#FAF8F5] flex items-center gap-1" aria-label="Tourner d'un quart de tour">
            <RotateCw className="w-3.5 h-3.5" /> Tourner
          </button>
          <button type="button" onClick={() => onSelect?.(selectionne.uid)} className="h-8 px-2.5 rounded-full text-[11px] font-bold text-[#063B39] hover:bg-[#FAF8F5] flex items-center gap-1" aria-label="Modifier ce meuble">
            <Pencil className="w-3.5 h-3.5" /> Modifier
          </button>
          {onSupprimer && (
            <button
              type="button"
              onClick={() => {
                onSupprimer(selectionne);
                setSelection(null);
              }}
              className="h-8 px-2.5 rounded-full text-[11px] font-bold text-red-600 hover:bg-red-50 flex items-center gap-1"
              aria-label="Supprimer ce meuble"
            >
              <Trash2 className="w-3.5 h-3.5" /> Supprimer
            </button>
          )}
          <button type="button" onClick={() => setSelection(null)} className="w-8 h-8 rounded-full text-[#063B39]/50 hover:text-[#063B39] hover:bg-[#FAF8F5] flex items-center justify-center" aria-label="Fermer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

/**
 * Vue 3D du logement. Sur un plan à plusieurs niveaux, un seul niveau est affiché à la fois, avec sa propre
 * rotation et son propre zoom ; « Voir les deux » les montre côte à côte, chacun toujours indépendant.
 */
export const Plan3D: React.FC<Plan3DProps> = (props) => {
  const { pieces, className } = props;
  const niveaux = useMemo(() => {
    const m = new Map<number, { cle: number; nom: string; ps: Piece3D[] }>();
    for (const p of pieces) {
      const k = p.ox ?? 0;
      const n = m.get(k) ?? { cle: k, nom: p.nomNiveau ?? '', ps: [] };
      if (!n.nom && p.nomNiveau) n.nom = p.nomNiveau;
      n.ps.push(p);
      m.set(k, n);
    }
    return Array.from(m.values())
      .sort((a, b) => a.cle - b.cle)
      .map((n, i) => ({ ...n, nom: n.nom || `Niveau ${i + 1}` }));
  }, [pieces]);
  const [choix, setChoix] = useState<number | 'tous'>(0);
  const cles = niveaux.map((n) => n.cle).join(',');
  // nouveau plan : on revient au premier niveau
  useEffect(() => setChoix(0), [cles]);

  if (niveaux.length < 2) return <VueNiveau {...props} />;

  const actif = choix === 'tous' ? null : niveaux.find((n) => n.cle === choix) ?? niveaux[0];
  const bouton = (libre: boolean, label: string, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={libre}
      className={`h-7 px-2.5 rounded-full border shadow-sm text-[10px] sm:text-[11px] font-bold ${libre ? 'bg-[#063B39] text-white border-[#063B39]' : 'bg-white/95 text-[#063B39] border-black/10 hover:bg-[#FAF8F5]'}`}
    >
      {label}
    </button>
  );
  const choixNiveaux = (
    <div className="flex flex-wrap justify-end gap-1">
      {niveaux.map((n) => bouton(actif?.cle === n.cle, n.nom, () => setChoix(n.cle)))}
      {bouton(choix === 'tous', `Voir les ${niveaux.length === 2 ? 'deux' : niveaux.length}`, () => setChoix('tous'))}
    </div>
  );

  if (actif) return <VueNiveau key={actif.cle} {...props} pieces={actif.ps} choixNiveaux={choixNiveaux} />;
  return (
    <div className={`${className ?? ''} grid gap-2 ${niveaux.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {niveaux.map((n) => (
        <div key={n.cle} className="relative min-h-0 min-w-0 rounded-2xl bg-white/40 border border-black/5">
          <VueNiveau
            {...props}
            pieces={n.ps}
            className="absolute inset-0 w-full h-full p-1"
            titreNiveau={n.nom}
            compact
          />
        </div>
      ))}
      {/* choix du niveau, commun aux vues (au-dessus des commandes de zoom sur grand écran) */}
      <div className="absolute right-2 bottom-2 sm:right-4 sm:bottom-[4.25rem] lg:bottom-[7.25rem] z-20" onPointerDown={(e) => e.stopPropagation()}>
        {choixNiveaux}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Vignette d'un meuble seul (catalogue et fiche)
// ---------------------------------------------------------------------------

const cache = new Map<string, { liste: Forme[]; vue: ReturnType<typeof cadre> } | null>();

export const Vignette: React.FC<{ meubleId: string; options: Record<string, string>; className?: string }> = ({ meubleId, options, className }) => {
  const cle = `${meubleId}|${JSON.stringify(options)}`;
  let rendu = cache.get(cle);
  if (rendu === undefined) {
    const m = dessinVignette(meubleId, options);
    if (m) {
      // les objets suspendus ou muraux sont dessinés posés, autour de l'origine
      const prims: Prim[] = m.prims;
      rendu = (() => {
        const { sol, volumes } = trierEnCouches(prims);
        return { liste: formes([...sol, ...volumes]), vue: cadre(prims, 4) };
      })();
    } else rendu = null;
    if (cache.size > 400) cache.clear();
    cache.set(cle, rendu);
  }
  if (!rendu) return null;
  const { vue, liste } = rendu;
  return (
    <svg viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <Formes liste={liste} />
    </svg>
  );
};
