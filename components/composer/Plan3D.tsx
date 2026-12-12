'use client';

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCw, Pencil, X } from 'lucide-react';
import { trier, formes, cadre, proj, versSol, poser, Forme, Prim } from '@/lib/iso3d';
import { construireScene, lireCle, MARGE_MUR, poseLibre, poseProche, ArticleProjet, Piece3D, MeubleScene, PoseManuelle, Scene } from '@/lib/plan3d';
import { modele } from '@/lib/modeles3d';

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
          stroke: marque ? '#C55D45' : f.t === 'poly' && f.opacite === undefined ? f.fill : undefined,
          strokeWidth: marque ? 1.6 : 0.4,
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

/** Losange du sol (rectangle au sol projeté) */
const losange = (x: number, y: number, w: number, d: number) =>
  [proj(x, y, 0), proj(x + w, y, 0), proj(x + w, y + d, 0), proj(x, y + d, 0)].map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');

interface Glisse {
  m: MeubleScene;
  piece: Piece3D;
  pose: PoseManuelle;
  libre: boolean;
  /** Centres possibles (en coordonnées du logement), pour montrer où le meuble peut aller */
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
  onMessage?: (texte: string) => void;
  className?: string;
}

/** Vue 3D de l'appartement, meublé avec les articles du projet. Les meubles posés au sol se déplacent à la main. */
export const Plan3D: React.FC<Plan3DProps> = ({ pieces, articles, recents, surbrillance, onSelect, onDeplacer, onMessage, className }) => {
  const scene: Scene = useMemo(() => construireScene(pieces, articles), [pieces, articles]);
  const { liste, vue, nbDessines, deplacables } = useMemo(() => {
    const uids = new Set(scene.prims.map((p) => base(p.uid)).filter(Boolean));
    return {
      liste: formes(trier(scene.prims)),
      vue: cadre(scene.prims),
      nbDessines: uids.size,
      deplacables: new Set(scene.meubles.map((m) => m.cle)),
    };
  }, [scene]);
  const interactif = Boolean(onDeplacer);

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

  /** Un meuble d'un article en plusieurs exemplaires reste dans sa pièce ; un meuble seul peut changer de pièce */
  const peutChangerDePiece = (m: MeubleScene) => (articles.find((a) => a.uid === m.uid)?.quantite ?? 1) === 1;

  /** Cases du sol libres (pavage de 25 cm jusqu'aux murs) dans les pièces où le meuble peut aller */
  const casesLibres = (m: MeubleScene): [number, number, number, number][] => {
    const pas = 0.25;
    const out: [number, number, number, number][] = [];
    const cibles = peutChangerDePiece(m) ? pieces : pieces.filter((p) => p.id === m.piece);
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
    if (!interactif || e.button > 0) return;
    const cle = (e.target as Element).closest('[data-cle]')?.getAttribute('data-cle') ?? null;
    const pt = versSvg(e);
    if (!cle || !pt) {
      setSelection(null);
      return;
    }
    const [solX, solY] = versSol(pt[0], pt[1]);
    depart.current = { cle, ecranX: e.clientX, ecranY: e.clientY, solX, solY, bouge: false, id: e.pointerId };
    if (deplacables.has(cle)) svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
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
    const [sx, sy] = versSol(pt[0], pt[1]);
    const { fw, fd } = emprise(m, m.rot);
    // position voulue, dans le repère du logement
    const ax = origine.x + m.x + (sx - d.solX);
    const ay = origine.y + m.y + (sy - d.solY);
    let p = glisse?.piece ?? origine;
    if (peutChangerDePiece(m)) {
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

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = depart.current;
    depart.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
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

  const decaler = (dx: number, dy: number) => {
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
    const [sx, sy] = proj(p.x + m.x + fw / 2, p.y + m.y + fd / 2, m.h);
    const ecran = new DOMPoint(sx, sy).matrixTransform(ctm);
    const r = boite.getBoundingClientRect();
    setBarre({ x: Math.min(Math.max(ecran.x - r.left, 70), r.width - 70), y: Math.max(ecran.y - r.top - 14, 46) });
  }, [selection, meuble, pieceDe, glisse]);
  useLayoutEffect(placerBarre, [placerBarre, scene]);
  useEffect(() => {
    const boite = boiteRef.current;
    if (!boite || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => placerBarre());
    ro.observe(boite);
    return () => ro.disconnect();
  }, [placerBarre]);

  // dessin du meuble en cours de déplacement
  const fantome = useMemo(() => {
    if (!glisse) return null;
    const { m, piece: p, pose } = glisse;
    const mod = modele(m.meubleId, m.options);
    if (!mod) return null;
    const prims: Prim[] = poser(mod.prims, mod.w, mod.d, pose.rot, p.x + pose.x, p.y + pose.y, 0);
    return formes(trier(prims));
  }, [glisse]);

  const selectionne = meuble(selection);

  return (
    <div
      ref={boiteRef}
      className={`${className ?? ''} outline-none`}
      tabIndex={interactif ? -1 : undefined}
      onKeyDown={interactif ? onKeyDown : undefined}
    >
      <svg
        ref={svgRef}
        viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`}
        className={`w-full h-full select-none ${glisse ? 'cursor-grabbing' : ''}`}
        style={interactif ? { touchAction: 'none' } : undefined}
        role="img"
        aria-label={`Illustration de votre logement : ${nbDessines} meuble${nbDessines > 1 ? 's' : ''} représenté${nbDessines > 1 ? 's' : ''}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          depart.current = null;
          setGlisse(null);
        }}
      >
        <style>{`
          @keyframes mmTombe { from { transform: translateY(-26px); opacity: 0; } to { transform: none; opacity: 1; } }
          .mm-pop { animation: mmTombe .55s cubic-bezier(.16,1,.3,1) both; }
          @media (prefers-reduced-motion: reduce) { .mm-pop { animation: none; } }
        `}</style>
        <Formes
          liste={liste}
          recents={recents}
          surbrillance={surbrillance}
          selection={selection}
          estompe={glisse?.m.cle ?? null}
          deplacables={deplacables}
          interactif={interactif}
        />
        {glisse && (
          <g pointerEvents="none">
            {/* cases de sol libres, jusqu'aux murs */}
            {glisse.cases.map(([x, y, cw, cd], k) => (
              <polygon key={k} points={losange(x + 0.02, y + 0.02, cw - 0.04, cd - 0.04)} fill="#2E8B57" opacity={0.26} />
            ))}
            <polygon
              points={losange(glisse.piece.x + glisse.pose.x, glisse.piece.y + glisse.pose.y, emprise(glisse.m, glisse.pose.rot).fw, emprise(glisse.m, glisse.pose.rot).fd)}
              fill={glisse.libre ? '#2E8B57' : '#C0392B'}
              opacity={0.4}
              stroke={glisse.libre ? '#2E8B57' : '#C0392B'}
              strokeWidth={1.2}
            />
            {fantome && <Formes liste={fantome} />}
          </g>
        )}
        {scene.etiquettes.map((e, k) =>
          e.titre ? (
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
          ),
        )}
      </svg>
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
          <button type="button" onClick={() => setSelection(null)} className="w-8 h-8 rounded-full text-[#063B39]/50 hover:text-[#063B39] hover:bg-[#FAF8F5] flex items-center justify-center" aria-label="Fermer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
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
    const m = modele(meubleId, options);
    if (m) {
      // les objets suspendus ou muraux sont dessinés posés, autour de l'origine
      const prims: Prim[] = m.prims;
      rendu = { liste: formes(trier(prims)), vue: cadre(prims, 4) };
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
