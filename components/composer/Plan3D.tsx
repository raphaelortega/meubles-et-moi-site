'use client';

import React, { useMemo } from 'react';
import { trier, formes, cadre, Forme, Prim } from '@/lib/iso3d';
import { construireScene, ArticleProjet, Piece3D } from '@/lib/plan3d';
import { modele } from '@/lib/modeles3d';

function Formes({ liste, recents = [], surbrillance, onSelect }: { liste: Forme[]; recents?: string[]; surbrillance?: string | null; onSelect?: (uid: string) => void }) {
  return (
    <>
      {liste.map((f, k) => {
        const cliquable = Boolean(f.uid && onSelect);
        const commun = {
          fill: f.fill,
          opacity: f.opacite,
          className: `${f.uid && recents.includes(f.uid) ? 'mm-pop' : ''} ${cliquable ? 'cursor-pointer' : ''}`,
          stroke: f.uid && f.uid === surbrillance ? '#C55D45' : f.t === 'poly' && f.opacite === undefined ? f.fill : undefined,
          strokeWidth: f.uid && f.uid === surbrillance ? 1.6 : 0.4,
          strokeLinejoin: 'round' as const,
          onClick: cliquable ? () => onSelect!(f.uid!) : undefined,
        };
        if (f.t === 'poly') return <polygon key={k} points={f.points} {...commun} />;
        if (f.t === 'path') return <path key={k} d={f.d} {...commun} />;
        return <ellipse key={k} cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} {...commun} stroke={commun.stroke === f.fill ? undefined : commun.stroke} />;
      })}
    </>
  );
}

interface Plan3DProps {
  pieces: Piece3D[];
  articles: ArticleProjet[];
  recents: string[];
  surbrillance?: string | null;
  onSelect?: (uid: string) => void;
  className?: string;
}

/** Vue 3D de l'appartement, meublé avec les articles du projet */
export const Plan3D: React.FC<Plan3DProps> = ({ pieces, articles, recents, surbrillance, onSelect, className }) => {
  const { liste, vue, etiquettes, nbDessines } = useMemo(() => {
    const scene = construireScene(pieces, articles);
    const uids = new Set(scene.prims.map((p) => p.uid).filter(Boolean));
    return { liste: formes(trier(scene.prims)), vue: cadre(scene.prims), etiquettes: scene.etiquettes, nbDessines: uids.size };
  }, [pieces, articles]);

  return (
    <svg
      viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`}
      className={className}
      role="img"
      aria-label={`Illustration de votre logement : ${nbDessines} meuble${nbDessines > 1 ? 's' : ''} représenté${nbDessines > 1 ? 's' : ''}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <style>{`
        @keyframes mmTombe { from { transform: translateY(-26px); opacity: 0; } to { transform: none; opacity: 1; } }
        .mm-pop { animation: mmTombe .55s cubic-bezier(.16,1,.3,1) both; }
        @media (prefers-reduced-motion: reduce) { .mm-pop { animation: none; } }
      `}</style>
      <Formes liste={liste} recents={recents} surbrillance={surbrillance} onSelect={onSelect} />
      {etiquettes.map((e) => (
        <g key={e.nom} pointerEvents="none" transform={`translate(${e.x.toFixed(1)} ${e.y.toFixed(1)})`}>
          <rect x={-(e.nom.length * 3.1 + 8)} y={-8} width={e.nom.length * 6.2 + 16} height={15} rx={7.5} fill="#ffffff" opacity={0.85} />
          <text textAnchor="middle" y={3} fontSize={9} fontWeight={700} fill="#063B39" style={{ fontFamily: 'inherit' }}>
            {e.nom}
          </text>
        </g>
      ))}
    </svg>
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
