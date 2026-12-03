'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CurseurSimulationProps {
  /** Photo réelle de la réalisation (à droite du curseur) */
  image: string;
  /** Même photo, mobilier effacé numériquement (à gauche du curseur) */
  imageVide: string;
  alt: string;
}

const LIBELLE_SIMULATION = 'Simulation : pièce vidée numériquement';

/**
 * Curseur avant/après sur une photo de réalisation.
 * L'image de gauche est une retouche (meubles effacés), jamais une vraie photo « avant » :
 * la mention de simulation reste visible tant qu'une partie de cette image est affichée.
 * Seule la poignée se fait glisser, pour laisser le balayage du carrousel sur le reste de la photo.
 */
export const CurseurSimulation: React.FC<CurseurSimulationProps> = ({ image, imageVide, alt }) => {
  const [position, setPosition] = useState(50); // % de la largeur montrant la pièce vidée
  const zone = useRef<HTMLDivElement>(null);
  const glisse = useRef(false);

  const placer = useCallback((clientX: number) => {
    const r = zone.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    setPosition(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  }, []);

  // Écouteurs natifs : framer-motion écoute le glissement du carrousel directement sur la carte,
  // donc l'arrêt de propagation doit se faire avant que l'événement ne remonte jusqu'à elle.
  const poignee = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = poignee.current;
    if (!el) return;
    const bas = (e: PointerEvent) => {
      e.stopPropagation(); // pas de changement de diapositive pendant le glissement
      glisse.current = true;
      el.setPointerCapture(e.pointerId);
    };
    const bouge = (e: PointerEvent) => {
      if (!glisse.current) return;
      e.stopPropagation();
      placer(e.clientX);
    };
    const fin = () => {
      glisse.current = false;
    };
    el.addEventListener('pointerdown', bas);
    el.addEventListener('pointermove', bouge);
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
    return () => {
      el.removeEventListener('pointerdown', bas);
      el.removeEventListener('pointermove', bouge);
      el.removeEventListener('pointerup', fin);
      el.removeEventListener('pointercancel', fin);
    };
  }, [placer]);

  return (
    <div ref={zone} className="absolute inset-0">
      {/* Photo réelle */}
      <img src={image} alt={alt} draggable={false} className="absolute inset-0 w-full h-full object-cover" />

      {/* Pièce vidée numériquement, rognée à gauche du curseur */}
      <img
        src={imageVide}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />

      {/* Mention obligatoire : visible dès qu'une partie de la simulation est affichée */}
      {position > 2 && (
        <div className="absolute top-16 sm:top-4 left-4 right-4 sm:right-44 z-30 pointer-events-none">
          <span className="inline-block max-w-full px-3 py-1.5 rounded-full text-[10px] sm:text-[11px] font-extrabold tracking-wide uppercase leading-tight bg-[#063B39]/85 backdrop-blur-md text-white shadow-float">
            {LIBELLE_SIMULATION}
          </span>
        </div>
      )}

      {/* Ligne et poignée */}
      <div className="absolute inset-y-0 z-20 pointer-events-none" style={{ left: `${position}%` }}>
        <div className="absolute inset-y-0 -translate-x-1/2 w-0.5 bg-white/95 shadow-[0_0_8px_rgba(0,0,0,0.35)]" />
        <div
          ref={poignee}
          className="absolute top-[62%] -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white text-[#063B39] shadow-float border border-black/5 flex items-center justify-center cursor-ew-resize pointer-events-auto touch-none"
          aria-hidden="true"
        >
          <ChevronLeft className="w-4 h-4 -mr-1" />
          <ChevronRight className="w-4 h-4 -ml-1" />
        </div>
      </div>

      {/* Commande clavier et lecteurs d'écran */}
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(position)}
        onChange={(e) => setPosition(Number(e.target.value))}
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={`Comparer la réalisation avec la ${LIBELLE_SIMULATION.toLowerCase()}`}
        aria-valuetext={`${Math.round(position)} % de la photo en pièce vidée (simulation)`}
        className="sr-only"
      />
    </div>
  );
};
