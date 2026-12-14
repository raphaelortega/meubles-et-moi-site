'use client';

// Fenêtre « Importer mon plan » du configurateur : le client envoie une photo, un scan ou un PDF
// de son plan, lu par app/api/plan/route.ts, puis converti en pièces du plan 3D.
import React, { useRef, useState } from 'react';
import { X, Upload, Loader2, FileText, AlertCircle, Layers } from 'lucide-react';
import type { Piece3D } from '@/lib/plan3d';
import { convertirPlan, PlanLu, PLANS_MAX } from '@/lib/planImporte';
import { enTetesAcces } from '@/lib/accesPlans';

const COTE_MAX = 2000; // px : assez pour lire les cotes, assez léger pour l'envoi
const PDF_MAX = 3_000_000;

function lireEnBase64(fichier: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(fichier);
  });
}

/** Réduit une image et la convertit en JPEG (photos de téléphone, captures…) */
async function preparerImage(fichier: File): Promise<{ type: string; donnees: string; apercu: string }> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('image'));
      i.src = url;
    });
    const k = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const apercu = canvas.toDataURL('image/jpeg', 0.85);
    return { type: 'image/jpeg', donnees: apercu.split(',')[1], apercu };
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Fichier { nom: string; type: string; donnees: string; apercu: string | null }

interface ImportPlanProps {
  /** Lectures encore possibles pour ce visiteur (3 au départ) */
  restants: number;
  onRestants: (n: number) => void;
  onFermer: () => void;
  onPlan: (pieces: Piece3D[], message: string) => void;
}

export const ImportPlan: React.FC<ImportPlanProps> = ({ restants, onRestants, onFermer, onPlan }) => {
  const entree = useRef<HTMLInputElement>(null);
  // un fichier, ou deux pour un logement sur deux niveaux (un plan par étage)
  const [fichiers, setFichiers] = useState<(Fichier | null)[]>([null, null]);
  const cible = useRef(0);
  const [etat, setEtat] = useState<'choix' | 'lecture' | 'erreur'>('choix');
  const [deuxiemeOuvert, setDeuxiemeOuvert] = useState(false);
  const [erreur, setErreur] = useState('');
  const choisis = fichiers.filter((f): f is Fichier => Boolean(f));

  const ouvrir = (rang: number) => {
    cible.current = rang;
    if (entree.current) entree.current.value = '';
    entree.current?.click();
  };

  const choisir = async (f: File | undefined, rang = cible.current) => {
    if (!f) return;
    setErreur('');
    setEtat('choix');
    try {
      let lu: Fichier;
      if (f.type === 'application/pdf') {
        if (f.size > PDF_MAX) throw new Error('Ce PDF est trop lourd (3 Mo maximum). Essayez une capture d’écran du plan.');
        lu = { nom: f.name, type: f.type, donnees: await lireEnBase64(f), apercu: null };
      } else if (f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)) {
        lu = { nom: f.name, ...(await preparerImage(f)) };
      } else {
        throw new Error('Envoyez une image (JPG, PNG) ou un PDF.');
      }
      setFichiers((l) => l.map((x, i) => (i === rang ? lu : x)));
    } catch (e) {
      setEtat('erreur');
      setErreur(e instanceof Error && e.message.length > 12 ? e.message : 'Impossible d’ouvrir ce fichier. Essayez une capture d’écran du plan au format JPG ou PNG.');
    }
  };

  const lire = async () => {
    if (choisis.length === 0) return;
    if (choisis.reduce((t, f) => t + (f.donnees.length * 3) / 4, 0) > PDF_MAX) {
      setEtat('erreur');
      setErreur('Les deux fichiers sont trop lourds ensemble (3 Mo maximum). Essayez des captures d’écran des plans.');
      return;
    }
    setEtat('lecture');
    setErreur('');
    try {
      let rep: Response;
      try {
        rep = await fetch('/api/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...enTetesAcces() },
          body: JSON.stringify({ fichiers: choisis.map((f) => ({ type: f.type, donnees: f.donnees })) }),
        });
      } catch {
        throw new Error('La connexion a été interrompue. Vérifiez votre connexion internet, gardez cette page ouverte pendant la lecture, puis réessayez.');
      }
      const json = await rep.json().catch(() => null);
      if (!json) throw new Error('La connexion a été interrompue pendant la lecture. Gardez cette page ouverte jusqu’à la fin, puis réessayez.');
      if (typeof json?.restants === 'number') onRestants(json.restants);
      // la lecture répond en flux : le vrai statut est dans `statut`
      const ok = rep.ok && (json?.statut === undefined || json.statut < 400);
      if (!ok) throw new Error(json?.erreur || 'Nous n’avons pas pu lire ce plan.');
      const plan = json.plan as PlanLu;
      const pieces = plan?.lisible ? convertirPlan(plan) : [];
      if (pieces.length === 0) throw new Error(plan?.message || 'Nous n’avons pas reconnu de pièces sur ce plan.');
      onPlan(pieces, plan.message);
    } catch (e) {
      setEtat('erreur');
      setErreur(e instanceof Error ? e.message : 'Nous n’avons pas pu lire ce plan.');
    }
  };

  const contenuZone = (f: Fichier | null, titre: string) =>
    f?.apercu ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={f.apercu} alt={`Aperçu : ${titre}`} className="max-h-28 sm:max-h-44 w-auto rounded-xl border border-stone-200" />
    ) : f ? (
      <span className="flex items-center gap-2 text-sm font-bold text-[#063B39]">
        <FileText className="w-5 h-5" /> {f.nom}
      </span>
    ) : (
      <>
        <Upload className="w-7 h-7 text-[#C55D45]" />
        <span className="mt-2 text-sm font-bold text-[#063B39]">Choisir un fichier</span>
        <span className="text-[11px] text-[#063B39]/55">JPG, PNG ou PDF, 3 Mo maximum</span>
      </>
    );

  const zone = (rang: number, titre: string | null) => (
    <div className={rang > 0 ? 'mt-3' : 'mt-4'}>
      {titre && (
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-bold text-[#063B39]">{titre}</span>
          {rang > 0 && etat !== 'lecture' && (
            <button type="button" onClick={() => {
                setFichiers((l) => [l[0], null]);
                setDeuxiemeOuvert(false);
              }} className="text-[11px] font-semibold text-[#063B39]/60 underline underline-offset-4">
              Retirer
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => ouvrir(rang)}
        disabled={etat === 'lecture'}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          choisir(e.dataTransfer.files?.[0], rang);
        }}
        aria-label={fichiers[rang] ? `Changer le fichier${titre ? ` : ${titre}` : ''}` : undefined}
        className="w-full rounded-2xl border-2 border-dashed border-[#063B39]/20 bg-[#FAF8F5] hover:border-[#C55D45]/50 transition-colors p-4 flex flex-col items-center justify-center text-center min-h-[110px] sm:min-h-[140px] disabled:opacity-60"
      >
        {contenuZone(fichiers[rang], titre ?? 'plan')}
      </button>
    </div>
  );

  const deuxNiveaux = fichiers[1] !== null || deuxiemeOuvert;

  return (
    <div className="absolute inset-0 z-30 flex items-end sm:items-center justify-center bg-[#063B39]/30 backdrop-blur-[2px] p-0 sm:p-6" onClick={onFermer}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-import-plan"
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 max-h-full overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="titre-import-plan" className="text-lg font-extrabold text-[#063B39]">Importer mon plan</h3>
            <p className="mt-1 text-xs text-[#063B39]/65 leading-relaxed">
              Photo, capture ou PDF du plan de votre logement. Nous le reproduisons pour composer votre projet pièce par pièce.
            </p>
          </div>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[#063B39]/60 hover:bg-[#FAF8F5]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <input ref={entree} type="file" accept="image/*,application/pdf,.heic,.heif" className="hidden" onChange={(e) => choisir(e.target.files?.[0])} />

        {zone(0, deuxNiveaux ? 'Niveau du bas' : null)}
        {deuxNiveaux ? (
          zone(1, 'Étage')
        ) : (
          etat !== 'lecture' && (
            <button
              type="button"
              onClick={() => {
                setDeuxiemeOuvert(true);
                ouvrir(1);
              }}
              className="mt-3 w-full py-2.5 rounded-full border border-[#063B39]/20 text-xs font-bold text-[#063B39] flex items-center justify-center gap-1.5 hover:border-[#063B39]/40"
            >
              <Layers className="w-4 h-4 text-[#C55D45]" /> Logement sur deux niveaux ? Ajouter le plan de l’étage
            </button>
          )
        )}

        {etat === 'erreur' && erreur && (
          <p className="mt-3 flex gap-2 text-xs text-[#C55D45] leading-snug">
            <AlertCircle className="w-4 h-4 shrink-0" /> {erreur}
          </p>
        )}

        <p className="mt-4 text-[11px] text-[#063B39]/55 leading-relaxed">
          La reproduction est approximative et sert seulement d’illustration. Pour la lire, le plan est transmis à un prestataire d’analyse par intelligence artificielle ; il n’est pas conservé par Meubles&amp;moi. Détails dans la{' '}
          <a href="/politique-de-confidentialite" target="_blank" className="underline underline-offset-2">politique de confidentialité</a>.
        </p>

        <button
          type="button"
          onClick={lire}
          disabled={choisis.length === 0 || etat === 'lecture' || restants <= 0}
          className="mt-4 w-full h-12 rounded-full bg-[#C55D45] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {etat === 'lecture' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Lecture du plan… (une à trois minutes)
            </>
          ) : (
            'Reproduire mon plan'
          )}
        </button>
        <p className="mt-2 text-center text-[11px] text-[#063B39]/55">
          {restants >= 999
            ? 'Accès fondateurs : lectures sans limite'
            : restants > 0
            ? `${restants} lecture${restants > 1 ? 's' : ''} de plan restante${restants > 1 ? 's' : ''} (${PLANS_MAX} par visiteur)`
            : 'Vous avez utilisé vos lectures de plan. Choisissez votre type de logement ou appelez-nous.'}
        </p>
      </div>
    </div>
  );
};
