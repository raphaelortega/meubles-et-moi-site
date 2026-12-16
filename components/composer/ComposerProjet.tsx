'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Plus, Minus, Trash2, Pencil, Wand2, ListChecks, LayoutGrid, Info, Upload, RotateCcw,
  Utensils, GlassWater, Shirt, BedDouble, SprayCan, Package, Wrench, Sparkles, Lamp, Undo2, Redo2, ImagePlus, Loader2, Camera, MoreHorizontal,
} from 'lucide-react';
import { MEUBLES, MEUBLE_PAR_ID, ZONES, ZoneId, TEINTES, OptionMeuble } from '@/data/catalogue';
import { ArticleProjet, Piece3D, PoseManuelle, MeubleScene, planLogement, pieceParDefaut } from '@/lib/plan3d';
import { aUneVignette } from '@/lib/modeles3d';
import { optionsParDefaut, nouvelUid, nombreArticles, resumeOptions, adapterAuPlan, ajouterMinimumLegal } from '@/lib/projet';
import { Plan3D, Vignette, glisseCatalogue } from './Plan3D';
import { ImportPlan } from './ImportPlan';
import { PartageProjet, PartageProps } from './PartageProjet';
import { PLANS_MAX } from '@/lib/planImporte';
import { envoyerPhoto, PHOTOS_MAX } from '@/lib/photos';
import { enTetesAcces } from '@/lib/accesPlans';

// « Importer mon plan » (lecture par Claude, voir app/api/plan/route.ts). Coupure d'urgence :
// NEXT_PUBLIC_IMPORT_PLAN=non sur Vercel (la politique de confidentialité suit la même variable).
const IMPORT_PLAN = process.env.NEXT_PUBLIC_IMPORT_PLAN !== 'non';

/** Les chaises qui suivent chaque table quand on la déplace */
const CHAISE_DE: Record<string, string> = { 'table-manger': 'chaise', 'table-jardin': 'chaise-jardin' };

const ICONES: Record<string, React.ElementType> = {
  vaisselle: Utensils, couverts: Utensils, ustensiles: Utensils, 'verres-tasses': GlassWater,
  'linge-cuisine': Shirt, 'linge-toilette': Shirt, 'oreillers-couettes': BedDouble,
  'kit-entretien': SprayCan, 'boite-outils': Wrench, luminaire: Lamp,
};

const IconeMeuble: React.FC<{ id: string; options: Record<string, string>; className: string }> = ({ id, options, className }) => {
  if (aUneVignette(id)) return <Vignette meubleId={id} options={options} className={className} />;
  const Icone = ICONES[id] ?? Package;
  return (
    <span className={`${className} flex items-center justify-center`}>
      <Icone className="w-7 h-7 text-[#063B39]/55" strokeWidth={1.5} />
    </span>
  );
};

const CLE_AIDE_PLAN = 'mm_aide_plan_vue';

// Glisser un meuble du catalogue : l'aperçu automatique du navigateur (la carte avec son fond)
// est remplacé par une image vide, et le dessin seul du meuble suit la souris. Au-dessus du plan,
// quand le plan dessine déjà le meuble en 3D à sa place (data-depot-apercu), il est masqué.
let imageVide: HTMLImageElement | null = null;
function chargerImageVide() {
  if (!imageVide && typeof Image !== 'undefined') {
    imageVide = new Image(1, 1);
    imageVide.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  }
  return imageVide;
}

const TAILLE_APERCU = 96;

function ApercuGlisse({ id, onFin }: { id: string; onFin: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number; cache: boolean } | null>(null);
  useEffect(() => {
    const suivre = (e: DragEvent) => {
      if (!e.clientX && !e.clientY) return;
      const cible = e.target instanceof Element ? e.target : null;
      setPos({ x: e.clientX, y: e.clientY, cache: !!cible?.closest('[data-depot-apercu]') });
    };
    document.addEventListener('dragover', suivre);
    document.addEventListener('dragend', onFin);
    document.addEventListener('drop', onFin);
    return () => {
      document.removeEventListener('dragover', suivre);
      document.removeEventListener('dragend', onFin);
      document.removeEventListener('drop', onFin);
    };
  }, [onFin]);
  const m = MEUBLE_PAR_ID[id];
  if (!pos || pos.cache || !m || typeof document === 'undefined') return null;
  return createPortal(
    <div
      aria-hidden="true"
      className="fixed z-[1000] pointer-events-none"
      style={{ left: pos.x - TAILLE_APERCU / 2, top: pos.y - TAILLE_APERCU * 0.85, width: TAILLE_APERCU, height: TAILLE_APERCU }}
    >
      <IconeMeuble id={id} options={optionsParDefaut(m)} className="w-full h-full drop-shadow-md" />
    </div>,
    document.body,
  );
}

/** Bouton rond à icône du plan, sur téléphone : 40 px visibles, 44 px au doigt */
function BoutonIcone({ label, onClick, disabled, accent, ouvert, children }: { label: string; onClick: () => void; disabled?: boolean; accent?: boolean; ouvert?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-expanded={ouvert}
      className="group w-11 h-11 flex items-center justify-center disabled:opacity-35"
    >
      <span
        className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm border transition-colors ${
          accent ? 'bg-[#C55D45] border-[#C55D45] text-white group-active:bg-[#b04f39]' : 'bg-white/95 backdrop-blur border-black/5 text-[#063B39] group-active:bg-[#FAF8F5]'
        }`}
      >
        {children}
      </span>
    </button>
  );
}

interface Brouillon {
  uid: string | null;
  meubleId: string;
  options: Record<string, string>;
  quantite: number;
  piece: string | null;
  precisions: string;
  photos?: string[];
}

interface ComposerProjetProps {
  typeLogement: string;
  articles: ArticleProjet[];
  onChange: (articles: ArticleProjet[]) => void;
  /** Plan reproduit à partir du plan envoyé par le client (sinon : plan type du logement) */
  planImporte?: Piece3D[] | null;
  onPlanImporte?: (pieces: Piece3D[] | null) => void;
  /** Partage du projet par lien, avec ses versions */
  partage?: PartageProps;
}

export const ComposerProjet: React.FC<ComposerProjetProps> = ({ typeLogement, articles, onChange: changerBrut, planImporte, onPlanImporte, partage }) => {
  const pieces = useMemo(() => planImporte ?? planLogement(typeLogement), [planImporte, typeLogement]);

  // Historique des modifications : Ctrl+Z (⌘Z sur Mac) annule, Ctrl+Maj+Z ou Ctrl+Y rétablit
  const passe = useRef<ArticleProjet[][]>([]);
  const futur = useRef<ArticleProjet[][]>([]);
  const [, setVersionHisto] = useState(0);
  const courant = useRef(articles);
  courant.current = articles;
  const onChange = (suivants: ArticleProjet[]) => {
    passe.current = [...passe.current.slice(-49), articles];
    futur.current = [];
    setVersionHisto((v) => v + 1);
    changerBrut(suivants);
  };
  const annuler = () => {
    const precedent = passe.current[passe.current.length - 1];
    if (!precedent) return;
    passe.current = passe.current.slice(0, -1);
    futur.current = [...futur.current, courant.current];
    setVersionHisto((v) => v + 1);
    changerBrut(precedent);
    signaler([], 'Modification annulée');
  };
  const retablir = () => {
    const suivant = futur.current[futur.current.length - 1];
    if (!suivant) return;
    futur.current = futur.current.slice(0, -1);
    passe.current = [...passe.current, courant.current];
    setVersionHisto((v) => v + 1);
    changerBrut(suivant);
    signaler([], 'Modification rétablie');
  };
  // un autre plan (import, type de logement) repart d'un historique vide
  useEffect(() => {
    passe.current = [];
    futur.current = [];
    setVersionHisto((v) => v + 1);
  }, [pieces]);
  const raccourcis = useRef({ annuler, retablir });
  raccourcis.current = { annuler, retablir };
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const cible = e.target as HTMLElement | null;
      // dans un champ de texte, Ctrl+Z garde son comportement normal
      if (cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        raccourcis.current.annuler();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        raccourcis.current.retablir();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, []);
  const [importOuvert, setImportOuvert] = useState(false);
  const defile = useRef<HTMLDivElement>(null);
  const [menuOuvert, setMenuOuvert] = useState(false);
  // « Dessin indicatif » : montré une fois sur téléphone et tablette, puis par le « i »
  const [aideOuverte, setAideOuverte] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(CLE_AIDE_PLAN)) setAideOuverte(true);
    } catch {
      // stockage indisponible : on montre le message
      setAideOuverte(true);
    }
  }, []);
  const fermerAide = () => {
    setAideOuverte(false);
    try {
      localStorage.setItem(CLE_AIDE_PLAN, '1');
    } catch {
      // rien à mémoriser
    }
  };
  /** Plan affiché en grand, par-dessus le catalogue */
  const [agrandi, setAgrandi] = useState(false);
  // plein écran : le plan couvre la zone visible, depuis le haut
  useEffect(() => {
    if (agrandi && defile.current) defile.current.scrollTop = 0;
  }, [agrandi]);
  const [notePlan, setNotePlan] = useState<string | null>(null);
  // « Importer mon plan » n'est proposé que si la lecture automatique est activée côté serveur
  const [importActif, setImportActif] = useState(false);
  const [plansRestants, setPlansRestants] = useState(PLANS_MAX);
  useEffect(() => {
    if (!IMPORT_PLAN) return;
    let annule = false;
    fetch('/api/plan', { headers: enTetesAcces() })
      .then((r) => (r.ok ? r.json() : { actif: false }))
      .then((j) => {
        if (annule) return;
        setImportActif(Boolean(j?.actif));
        if (typeof j?.restants === 'number') setPlansRestants(j.restants);
      })
      .catch(() => undefined);
    return () => {
      annule = true;
    };
  }, []);
  const [onglet, setOnglet] = useState<'catalogue' | 'liste'>('catalogue');
  const [zone, setZone] = useState<ZoneId>('salon');
  // « Balcon & terrasse » n'est proposé que si le plan a un balcon, une terrasse ou une loggia
  const aUnExterieur = pieces.some((p) => p.type === 'exterieur');
  const zonesVisibles = useMemo(() => ZONES.filter((z) => z.id !== 'exterieur' || aUnExterieur), [aUnExterieur]);
  useEffect(() => {
    if (zone === 'exterieur' && !aUnExterieur) setZone('salon');
  }, [zone, aUnExterieur]);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [recents, setRecents] = useState<string[]>([]);
  const [surbrillance, setSurbrillance] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout>>();

  // un changement de type de logement replace les meubles dans les pièces qui existent
  useEffect(() => {
    const adaptes = adapterAuPlan(articles, pieces);
    if (adaptes !== articles) changerBrut(adaptes);
  }, [pieces, articles, changerBrut]);

  const signaler = (uids: string[], texte?: string) => {
    setRecents(uids);
    if (texte) setMessage(texte);
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => {
      setRecents([]);
      setMessage(null);
    }, 2200);
  };
  useEffect(() => () => clearTimeout(minuteur.current), []);

  const total = nombreArticles(articles);
  const compte = (id: string) => articles.filter((a) => a.meubleId === id).reduce((n, a) => n + a.quantite, 0);

  const ouvrirNouveau = (meubleId: string) => {
    const m = MEUBLE_PAR_ID[meubleId];
    setBrouillon({ uid: null, meubleId, options: optionsParDefaut(m), quantite: m.quantiteDefaut ?? 1, piece: pieceParDefaut(m.zone, pieces), precisions: '' });
  };

  const ouvrirExistant = (uid: string) => {
    const a = articles.find((k) => k.uid === uid);
    if (a) setBrouillon({ ...a, options: { ...a.options }, photos: a.photos ? [...a.photos] : undefined });
  };

  const valider = () => {
    if (!brouillon) return;
    const { uid, ...brut } = brouillon;
    const reste = { ...brut, photos: brut.photos?.length ? brut.photos : undefined };
    if (uid) {
      // changement de pièce : le meuble est replacé automatiquement dans sa nouvelle pièce
      onChange(articles.map((a) => (a.uid === uid ? { ...a, ...reste, poses: a.piece === reste.piece ? a.poses : undefined } : a)));
      signaler([uid]);
    } else {
      const nouveau: ArticleProjet = { uid: nouvelUid(), ...reste };
      onChange([...articles, nouveau]);
      signaler([nouveau.uid], `${MEUBLE_PAR_ID[nouveau.meubleId].nom} ajouté${nouveau.quantite > 1 ? ` (×${nouveau.quantite})` : ''}`);
    }
    setBrouillon(null);
  };

  const retirer = (uid: string) => {
    onChange(articles.filter((a) => a.uid !== uid));
    setBrouillon(null);
  };

  /** Supprime l'exemplaire choisi sur le plan (les autres exemplaires gardent leur place) */
  const supprimerExemplaire = (m: MeubleScene) => {
    const a = articles.find((k) => k.uid === m.uid);
    if (!a) return;
    if (a.quantite <= 1) onChange(articles.filter((k) => k.uid !== m.uid));
    else {
      const poses = a.poses ? a.poses.filter((_, k) => k !== m.k) : undefined;
      onChange(articles.map((k) => (k.uid === m.uid ? { ...k, quantite: k.quantite - 1, poses } : k)));
    }
    signaler([], `${MEUBLE_PAR_ID[a.meubleId]?.nom ?? 'Meuble'} supprimé`);
  };

  const changerQuantite = (uid: string, delta: number) => {
    onChange(articles.map((a) => (a.uid === uid ? { ...a, quantite: Math.max(1, Math.min(20, a.quantite + delta)) } : a)));
  };

  /**
   * Déplacement à la main. Au premier déplacement, toute la disposition affichée est figée,
   * pour que les autres meubles ne bougent pas ; les meubles ajoutés ensuite se placent autour.
   */
  const figer = (meubles: MeubleScene[]) => {
    const figees = new Map<string, (PoseManuelle | null)[]>();
    for (const x of meubles) {
      const a = articles.find((k) => k.uid === x.uid);
      if (!a) continue;
      const poses = figees.get(x.uid) ?? Array.from({ length: a.quantite }, (_, k) => a.poses?.[k] ?? null);
      poses[x.k] = { x: x.x, y: x.y, rot: x.rot };
      figees.set(x.uid, poses);
    }
    return figees;
  };

  /** Meuble glissé du catalogue sur le plan : ajouté là où il est déposé, sans déplacer les autres */
  const deposer = (meubleId: string, piece: string, pose: PoseManuelle | null, meubles: MeubleScene[]) => {
    const m = MEUBLE_PAR_ID[meubleId];
    if (!m) return;
    const figees = pose ? figer(meubles) : new Map<string, (PoseManuelle | null)[]>();
    const nouveau: ArticleProjet = { uid: nouvelUid(), meubleId, options: optionsParDefaut(m), quantite: 1, piece, precisions: '', poses: pose ? [pose] : undefined };
    onChange([...articles.map((a) => (figees.has(a.uid) ? { ...a, poses: figees.get(a.uid) } : a)), nouveau]);
    signaler([nouveau.uid], `${m.nom} ajouté`);
  };

  /** Envoie l'exemplaire k d'un article dans une autre pièce, en le regroupant avec le même meuble s'il y est déjà */
  const versPiece = (liste: ArticleProjet[], uid: string, k: number, piece: string, pose: PoseManuelle | null): ArticleProjet[] => {
    const depart = liste.find((a) => a.uid === uid);
    if (!depart) return liste;
    const out: ArticleProjet[] = [];
    for (const a of liste) {
      if (a.uid !== uid) out.push(a);
      else if (a.quantite > 1) out.push({ ...a, quantite: a.quantite - 1, poses: a.poses ? Array.from({ length: a.quantite }, (_, j) => a.poses?.[j] ?? null).filter((_, j) => j !== k) : undefined });
    }
    const memes = (a: ArticleProjet) => a.meubleId === depart.meubleId && a.piece === piece && a.precisions === depart.precisions && JSON.stringify(a.options) === JSON.stringify(depart.options) && (a.photos ?? []).join() === (depart.photos ?? []).join();
    const i = out.findIndex(memes);
    if (i >= 0) {
      const c = out[i];
      const poses = [...Array.from({ length: c.quantite }, (_, j) => c.poses?.[j] ?? null), pose];
      out[i] = { ...c, quantite: c.quantite + 1, poses: poses.some(Boolean) ? poses : undefined };
    } else {
      out.push({ ...depart, uid: depart.quantite > 1 ? nouvelUid() : depart.uid, quantite: 1, piece, poses: pose ? [pose] : undefined });
    }
    return out;
  };

  const deplacer = (m: MeubleScene, piece: string, pose: PoseManuelle, meubles: MeubleScene[]) => {
    const figees = figer(meubles);
    // les chaises autour de la table la suivent : elles se replacent autour de sa nouvelle position
    const chaiseDeLaTable = CHAISE_DE[m.meubleId];
    if (chaiseDeLaTable) {
      const pres = (c: MeubleScene) => c.piece === m.piece && c.x < m.x + Math.max(m.w, m.d) + 0.7 && c.x > m.x - 0.9 && c.y < m.y + Math.max(m.w, m.d) + 0.7 && c.y > m.y - 0.9;
      for (const c of meubles.filter((c) => c.meubleId === chaiseDeLaTable && pres(c))) {
        const poses = figees.get(c.uid);
        if (poses) poses[c.k] = null;
      }
    }
    if (piece !== m.piece) {
      // changement de pièce : cet exemplaire quitte son article et rejoint la nouvelle pièce
      const depart = articles.find((a) => a.uid === m.uid);
      if (!depart) return;
      let liste: ArticleProjet[] = articles.map((a) => {
        // la table change de pièce : ses chaises la suivent
        if (chaiseDeLaTable && a.meubleId === chaiseDeLaTable && a.piece === m.piece) return { ...a, piece, poses: undefined };
        const poses = figees.get(a.uid);
        return poses ? { ...a, poses } : a;
      });
      liste = versPiece(liste, m.uid, m.k, piece, pose);
      // le lit emporte son matelas et son sommier
      if (m.meubleId === 'lit') {
        for (const id of ['matelas', 'sommier']) {
          const acc = liste.find((a) => a.meubleId === id && a.piece === m.piece);
          if (acc) liste = versPiece(liste, acc.uid, acc.quantite - 1, piece, null);
        }
      }
      onChange(liste);
      const nom = pieces.find((p) => p.id === piece)?.nom;
      if (nom) signaler([], `${MEUBLE_PAR_ID[depart.meubleId]?.nom ?? 'Meuble'} → ${nom}`);
      return;
    }
    onChange(
      articles.map((a) => {
        if (a.uid === m.uid) {
          const poses = figees.get(a.uid) ?? Array.from({ length: a.quantite }, (_, k) => a.poses?.[k] ?? null);
          poses[m.k] = pose;
          return { ...a, poses };
        }
        const poses = figees.get(a.uid);
        return poses ? { ...a, poses } : a;
      }),
    );
  };

  const aDesPoses = articles.some((a) => a.poses?.some(Boolean));
  const dispositionAuto = () => {
    onChange(articles.map((a) => (a.poses ? { ...a, poses: undefined } : a)));
    signaler([], 'Disposition automatique');
  };

  const minimumLegal = () => {
    const { articles: liste, ajoutes } = ajouterMinimumLegal(articles, pieces);
    onChange(liste);
    signaler(ajoutes, ajoutes.length ? `${ajoutes.length} élément${ajoutes.length > 1 ? 's' : ''} ajouté${ajoutes.length > 1 ? 's' : ''}` : 'Tout y est déjà');
  };

  const meublesZone = MEUBLES.filter((m) => m.zone === zone);
  const [apercuGlisse, setApercuGlisse] = useState<string | null>(null);
  const finApercuGlisse = React.useCallback(() => setApercuGlisse(null), []);
  useEffect(() => {
    chargerImageVide();
  }, []);
  const nomPiece = (id: string | null) => (id ? pieces.find((p) => p.id === id)?.nom ?? '' : 'Linge & maison');

  return (
    <div className="relative h-full min-h-0 min-w-0 overflow-hidden bg-white">
      {apercuGlisse && <ApercuGlisse id={apercuGlisse} onFin={finApercuGlisse} />}
      {importOuvert && onPlanImporte && (
        <ImportPlan
          restants={plansRestants}
          onRestants={setPlansRestants}
          onFermer={() => setImportOuvert(false)}
          onPlan={(p, texte) => {
            onPlanImporte(p);
            setImportOuvert(false);
            signaler([], `Plan reproduit : ${p.length} pièce${p.length > 1 ? 's' : ''}`);
            if (texte) setNotePlan(texte);
          }}
        />
      )}
      {/* sur téléphone, toute la colonne défile (plan puis catalogue, onglets collants) ; à partir de sm, chaque partie a sa hauteur */}
      <div
        ref={defile}
        className={`relative flex flex-col lg:flex-row h-full min-h-0 min-w-0 overscroll-contain sm:overflow-hidden ${agrandi ? 'overflow-hidden' : 'overflow-y-auto'}`}
      >
      {/* Plan 3D */}
      <div
        className={`bg-gradient-to-b from-[#F3EEE6] to-[#FAF8F5] ${
          agrandi
            ? 'absolute inset-0 z-20'
            : 'relative shrink-0 h-[35vh] sm:h-[38vh] lg:h-auto lg:w-[56%] border-b lg:border-b-0 lg:border-r border-stone-200/80'
        }`}
      >
        <Plan3D
          pieces={pieces}
          articles={articles}
          recents={recents}
          surbrillance={surbrillance}
          onSelect={ouvrirExistant}
          onDeplacer={deplacer}
          onSupprimer={supprimerExemplaire}
          onDeposer={deposer}
          onMessage={(t) => signaler([], t)}
          agrandi={agrandi}
          onAgrandir={() => setAgrandi((v) => !v)}
          className="absolute inset-0 w-full h-full p-2 sm:p-4"
        />
        {/* téléphone : une seule ligne, badge puis boutons-icônes ; titre et aide en dessous */}
        <div className="sm:hidden absolute top-1 left-2 right-1 z-30 flex items-center justify-between gap-1 pointer-events-none">
          <span className="px-2.5 py-1 rounded-full bg-[#063B39] text-white text-[11px] font-bold whitespace-nowrap">
            {total} article{total > 1 ? 's' : ''}
          </span>
          <div className="flex items-center pointer-events-auto">
            {(passe.current.length > 0 || futur.current.length > 0) && (
              <>
                <BoutonIcone label="Annuler la dernière modification" onClick={annuler} disabled={!passe.current.length}>
                  <Undo2 className="w-4 h-4" />
                </BoutonIcone>
                <BoutonIcone label="Rétablir la modification annulée" onClick={retablir} disabled={!futur.current.length}>
                  <Redo2 className="w-4 h-4" />
                </BoutonIcone>
              </>
            )}
            {onPlanImporte && importActif && (
              <BoutonIcone label={planImporte ? 'Changer de plan' : 'Importer mon plan'} onClick={() => setImportOuvert(true)} accent>
                <Upload className="w-4 h-4" />
              </BoutonIcone>
            )}
            {partage && <PartageProjet {...partage} articles={articles} icone />}
            {(aDesPoses || (onPlanImporte && planImporte)) && (
              <div className="relative">
                <BoutonIcone label="Autres actions" onClick={() => setMenuOuvert((v) => !v)} ouvert={menuOuvert}>
                  <MoreHorizontal className="w-4 h-4" />
                </BoutonIcone>
                {menuOuvert && (
                  <>
                    <button type="button" aria-label="Fermer le menu" className="fixed inset-0 z-20 cursor-default" onClick={() => setMenuOuvert(false)} />
                    <div role="menu" className="absolute right-1 top-11 z-30 min-w-[13rem] p-1 rounded-2xl bg-white shadow-xl border border-black/5">
                      {aDesPoses && (
                        <button type="button" role="menuitem" onClick={() => { setMenuOuvert(false); dispositionAuto(); }} className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-bold text-[#063B39] hover:bg-[#FAF8F5] flex items-center gap-2">
                          <RotateCcw className="w-4 h-4 text-[#063B39]/60" /> Disposition automatique
                        </button>
                      )}
                      {onPlanImporte && planImporte && (
                        <button type="button" role="menuitem" onClick={() => { setMenuOuvert(false); onPlanImporte(null); }} className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-bold text-[#063B39] hover:bg-[#FAF8F5] flex items-center gap-2">
                          <RotateCcw className="w-4 h-4 text-[#063B39]/60" /> Revenir au plan type
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="sm:hidden absolute top-[2.9rem] left-2 z-10 flex items-center pointer-events-auto">
          <span className="pl-2.5 pr-1 py-0.5 rounded-l-full bg-white/90 backdrop-blur text-[9px] font-extrabold uppercase tracking-wide text-[#063B39] border border-r-0 border-black/5 leading-[22px]">
            {planImporte ? 'Votre plan, reproduit' : 'Illustration de votre aménagement'}
          </span>
          <button
            type="button"
            onClick={() => setAideOuverte((v) => !v)}
            aria-label="À propos de cette illustration"
            aria-expanded={aideOuverte}
            className="relative h-6 pl-1 pr-2 rounded-r-full bg-white/90 backdrop-blur border border-l-0 border-black/5 text-[#063B39]/60 flex items-center before:absolute before:-inset-2.5 before:content-['']"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* à partir de sm : barre d'origine */}
        <div className="hidden sm:flex absolute top-3 left-3 right-3 flex-wrap items-start justify-between gap-1.5 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide text-[#063B39] border border-black/5">
              {planImporte ? 'Votre plan, reproduit' : 'Illustration de votre aménagement'}
            </span>
            <button
              type="button"
              onClick={() => setAideOuverte((v) => !v)}
              aria-label="À propos de cette illustration"
              aria-expanded={aideOuverte}
              className="lg:hidden pointer-events-auto w-7 h-7 rounded-full bg-white/90 backdrop-blur border border-black/5 text-[#063B39]/60 hover:text-[#063B39] flex items-center justify-center"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 py-1 rounded-full bg-[#063B39] text-white text-[10px] sm:text-[11px] font-bold">
              {total} article{total > 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {(passe.current.length > 0 || futur.current.length > 0) && (
              <div className="flex items-center rounded-full bg-white/90 backdrop-blur border border-black/5">
                <button
                  type="button"
                  onClick={annuler}
                  disabled={!passe.current.length}
                  title="Annuler (Ctrl+Z)"
                  aria-label="Annuler la dernière modification"
                  className="h-6 px-2 rounded-l-full text-[#063B39]/70 hover:text-[#063B39] disabled:opacity-30 flex items-center"
                >
                  <Undo2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={retablir}
                  disabled={!futur.current.length}
                  title="Rétablir (Ctrl+Maj+Z)"
                  aria-label="Rétablir la modification annulée"
                  className="h-6 px-2 rounded-r-full border-l border-black/5 text-[#063B39]/70 hover:text-[#063B39] disabled:opacity-30 flex items-center"
                >
                  <Redo2 className="w-3 h-3" />
                </button>
              </div>
            )}
            {aDesPoses && (
              <button
                type="button"
                onClick={dispositionAuto}
                className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur border border-black/5 text-[10px] sm:text-[11px] font-bold text-[#063B39]/70 hover:text-[#063B39] flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Disposition automatique
              </button>
            )}
          {onPlanImporte && (importActif || planImporte) && (
            <>
              {planImporte && (
                <button
                  type="button"
                  onClick={() => onPlanImporte(null)}
                  className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur border border-black/5 text-[10px] sm:text-[11px] font-bold text-[#063B39]/70 hover:text-[#063B39] flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Plan type
                </button>
              )}
              {importActif && <button
                type="button"
                onClick={() => setImportOuvert(true)}
                className="px-3 py-1 rounded-full bg-[#C55D45] text-white text-[10px] sm:text-[11px] font-bold shadow-sm hover:bg-[#b04f39] flex items-center gap-1"
              >
                <Upload className="w-3 h-3" /> {planImporte ? 'Changer de plan' : 'Importer mon plan'}
              </button>}
            </>
          )}
          {partage && <PartageProjet {...partage} articles={articles} />}
          </div>
        </div>
        <AnimatePresence>
          {message && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="hidden sm:block absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#063B39] text-white text-xs font-bold shadow-lg pointer-events-none whitespace-nowrap"
              role="status"
            >
              {message}
            </motion.div>
          )}
        </AnimatePresence>
        {planImporte && notePlan && (
          <div className="absolute top-[4.75rem] left-2 right-2 sm:left-3 sm:right-auto sm:max-w-sm flex items-start gap-2 px-3 py-2 rounded-2xl bg-white/95 backdrop-blur border border-black/5 shadow-sm text-[11px] text-[#063B39]/75 leading-snug">
            <Info className="w-3.5 h-3.5 shrink-0 mt-px text-[#C55D45]" />
            <span className="flex-1">{notePlan}</span>
            <button type="button" onClick={() => setNotePlan(null)} aria-label="Masquer" className="shrink-0 text-[#063B39]/50 hover:text-[#063B39]">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {aideOuverte && (
          <div className="lg:hidden absolute left-2 right-12 bottom-2 z-20 flex items-start gap-1.5 pl-3 pr-1 py-2 rounded-2xl bg-white/95 backdrop-blur border border-black/5 shadow-md text-[11px] text-[#063B39]/75 leading-snug" role="note">
            <Info className="w-3.5 h-3.5 shrink-0 mt-px text-[#C55D45]" />
            <span className="flex-1">
              Dessin indicatif : vos meubles sont chinés au plus près de vos choix et seront un peu différents. Faites glisser un meuble pour le déplacer, touchez-le pour le tourner ou le modifier.
            </span>
            <button
              type="button"
              onClick={fermerAide}
              aria-label="Fermer ce message"
              className="relative shrink-0 w-7 h-7 -my-1 rounded-full text-[#063B39]/55 hover:text-[#063B39] flex items-center justify-center before:absolute before:-inset-2 before:content-['']"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <p className="hidden lg:block absolute bottom-3 left-4 right-4 text-[11px] text-[#063B39]/55 leading-snug pointer-events-none">
          Dessin indicatif. Vos meubles sont ensuite chinés en seconde main au plus près de vos choix : ils seront forcément un peu différents.
          Faites glisser un meuble pour le déplacer, cliquez dessus pour le tourner ou le modifier. Faites glisser le sol ou le fond pour tourner autour du logement, zoomez avec + et −.
        </p>
      </div>

      {/* Catalogue et liste */}
      <div className="min-w-0 flex flex-col sm:flex-1 sm:min-h-0">
        <div className="sticky top-0 z-10 bg-white shrink-0 px-2 sm:px-5 pt-1 sm:pt-3 flex items-center gap-0.5 sm:gap-1.5 border-b border-stone-200/80">
          {(
            [
              ['catalogue', 'Ajouter des meubles', LayoutGrid],
              ['liste', `Ma liste (${total})`, ListChecks],
            ] as const
          ).map(([id, label, Icone]) => (
            <button
              key={id}
              type="button"
              onClick={() => setOnglet(id)}
              className={`relative min-h-[44px] sm:min-h-0 px-3 py-2.5 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors ${onglet === id ? 'text-[#063B39]' : 'text-[#063B39]/50 hover:text-[#063B39]/80'}`}
              aria-pressed={onglet === id}
            >
              <Icone className="w-4 h-4" />
              {label}
              {onglet === id && <span className="absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-[#C55D45]" />}
            </button>
          ))}
        </div>

        {onglet === 'catalogue' ? (
          <div className="min-w-0 sm:flex-1 sm:min-h-0 sm:overflow-y-auto lg:overflow-visible lg:flex lg:flex-col">
            <div className="shrink-0 px-4 sm:px-5 py-3 space-y-3">
              <button
                type="button"
                onClick={minimumLegal}
                className="w-full text-left p-3 rounded-2xl border border-[#C55D45]/25 bg-[#C55D45]/[0.06] hover:bg-[#C55D45]/10 transition-colors flex items-center sm:items-start gap-3"
              >
                <span className="w-8 h-8 shrink-0 rounded-full bg-[#C55D45] text-white flex items-center justify-center">
                  <Wand2 className="w-4 h-4" />
                </span>
                <span>
                  <span className="block text-xs sm:text-sm font-bold text-[#063B39]">Ajouter la liste minimale pour louer meublé</span>
                  <span className="hidden sm:block text-[11px] text-[#063B39]/65 leading-snug">Le mobilier exigé par le décret n° 2015-981 (hors électroménager), pour chaque chambre. Vous ajustez ensuite.</span>
                </span>
              </button>
              <div className="-mx-4 sm:-mx-5 px-4 sm:px-5 flex gap-1.5 overflow-x-auto max-sm:snap-x max-sm:scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Catégories">
                {zonesVisibles.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    role="tab"
                    aria-selected={zone === z.id}
                    onClick={(e) => {
                      setZone(z.id);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
                    }}
                    className={`shrink-0 max-sm:snap-start whitespace-nowrap min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-full text-xs font-bold border transition-colors ${zone === z.id ? 'bg-[#063B39] text-white border-[#063B39] max-sm:shadow-sm' : 'bg-white text-[#063B39]/75 border-stone-200 hover:border-[#063B39]/40'}`}
                  >
                    {z.nom}
                  </button>
                ))}
              </div>
            </div>
            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto px-4 sm:px-5 pb-4">
              <p className="hidden lg:block mb-2 text-[11px] text-[#063B39]/55">Astuce : glissez un meuble directement sur le plan pour le poser où vous voulez.</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {meublesZone.map((m) => {
                  const n = compte(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => ouvrirNouveau(m.id)}
                      draggable
                      onDragStart={(e) => {
                        glisseCatalogue.id = m.id;
                        e.dataTransfer.effectAllowed = 'copy';
                        e.dataTransfer.setData('text/plain', m.id);
                        // sous la souris, seulement le dessin du meuble, sans la carte ni son fond
                        const vide = chargerImageVide();
                        if (vide?.complete) {
                          e.dataTransfer.setDragImage(vide, 0, 0);
                          setApercuGlisse(m.id);
                        }
                      }}
                      onDragEnd={() => {
                        glisseCatalogue.id = null;
                        setApercuGlisse(null);
                      }}
                      title="Cliquez pour choisir les options, ou glissez sur le plan"
                      className="group relative text-left cursor-grab active:cursor-grabbing p-2.5 rounded-2xl border border-stone-200/80 bg-[#FAF8F5] hover:border-[#C55D45]/50 hover:bg-white transition-colors"
                    >
                      {n > 0 && (
                        <span className="absolute top-2 right-2 min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#063B39] text-white text-[11px] font-bold flex items-center justify-center">
                          {n}
                        </span>
                      )}
                      <IconeMeuble id={m.id} options={optionsParDefaut(m)} className="w-full h-16 sm:h-20" />
                      <span className="mt-1.5 block text-xs font-bold text-[#063B39] leading-tight min-h-[2rem] break-words hyphens-auto" lang="fr">{m.nom}</span>
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#C55D45]">
                        <Plus className="w-3.5 h-3.5" /> Ajouter
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto px-4 sm:px-5 py-4">
            {articles.length === 0 ? (
              <div className="text-center py-10 px-4">
                <p className="text-sm font-bold text-[#063B39]">Votre liste est vide</p>
                <p className="mt-1 text-xs text-[#063B39]/65 leading-relaxed">
                  Ajoutez des meubles depuis le catalogue, ou partez de la liste minimale pour louer meublé.
                </p>
                <button type="button" onClick={() => setOnglet('catalogue')} className="mt-4 px-4 py-2 rounded-full bg-[#063B39] text-white text-xs font-bold">
                  Voir le catalogue
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {[...pieces.map((p) => p.id as string | null), null].map((pid) => {
                  const ici = articles.filter((a) => a.piece === pid);
                  if (ici.length === 0) return null;
                  return (
                    <div key={pid ?? 'maison'}>
                      <p className="text-[11px] uppercase font-extrabold tracking-wider text-[#063B39]/50 mb-2">{nomPiece(pid)}</p>
                      <ul className="space-y-2">
                        {ici.map((a) => {
                          const m = MEUBLE_PAR_ID[a.meubleId];
                          return (
                            <li
                              key={a.uid}
                              onMouseEnter={() => setSurbrillance(a.uid)}
                              onMouseLeave={() => setSurbrillance(null)}
                              className="flex items-center gap-3 p-2 rounded-2xl border border-stone-200/80 bg-white"
                            >
                              <IconeMeuble id={a.meubleId} options={a.options} className="w-12 h-12 shrink-0 rounded-xl bg-[#FAF8F5]" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-bold text-[#063B39] leading-tight">{m?.nom}</p>
                                <p className="text-[11px] text-[#063B39]/60 leading-snug line-clamp-2">{resumeOptions(a)}</p>
                                {a.precisions.trim() && <p className="text-[11px] text-[#C55D45] leading-snug line-clamp-1">« {a.precisions.trim()} »</p>}
                              </div>
                              {a.photos?.length ? (
                                <button type="button" onClick={() => ouvrirExistant(a.uid)} className="relative shrink-0" aria-label={`Photo d'inspiration pour ${m?.nom}`}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={a.photos[0]} alt="" className="w-10 h-10 rounded-lg object-cover border border-stone-200" loading="lazy" />
                                  {a.photos.length > 1 && (
                                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#063B39] text-white text-[10px] font-bold flex items-center justify-center">{a.photos.length}</span>
                                  )}
                                </button>
                              ) : null}
                              <div className="flex items-center gap-1 shrink-0">
                                <button type="button" onClick={() => changerQuantite(a.uid, -1)} disabled={a.quantite <= 1} aria-label={`Retirer un ${m?.nom}`} className="w-7 h-7 rounded-full border border-stone-200 flex items-center justify-center text-[#063B39] disabled:opacity-30">
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-6 text-center text-xs font-bold text-[#063B39] tabular-nums">{a.quantite}</span>
                                <button type="button" onClick={() => changerQuantite(a.uid, 1)} aria-label={`Ajouter un ${m?.nom}`} className="w-7 h-7 rounded-full border border-stone-200 flex items-center justify-center text-[#063B39]">
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => ouvrirExistant(a.uid)} aria-label={`Modifier ${m?.nom}`} className="ml-1 w-7 h-7 rounded-full flex items-center justify-center text-[#063B39]/60 hover:text-[#063B39] hover:bg-[#FAF8F5]">
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => retirer(a.uid)} aria-label={`Supprimer ${m?.nom}`} className="w-7 h-7 rounded-full flex items-center justify-center text-[#063B39]/50 hover:text-red-600 hover:bg-red-50">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
                <button type="button" onClick={() => onChange([])} className="text-xs font-semibold text-[#063B39]/50 hover:text-red-600 underline underline-offset-4">
                  Vider la liste
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      {/* message bref, en bas de l'écran sur téléphone (le plan peut être hors de vue) */}
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="sm:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[90%] px-3.5 py-1.5 rounded-full bg-[#063B39] text-white text-xs font-bold shadow-lg pointer-events-none text-center"
            role="status"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fiche d'un meuble : options */}
      <AnimatePresence>
        {brouillon && (
          <FicheMeuble
            brouillon={brouillon}
            pieces={pieces
              .filter((p) => p.type !== 'escalier')
              .map((p) => ({ id: p.id, nom: p.nomNiveau && pieces.some((q) => q.nomNiveau !== p.nomNiveau) ? `${p.nom} (${p.nomNiveau})` : p.nom }))}
            onChange={setBrouillon}
            onValider={valider}
            onRetirer={brouillon.uid ? () => retirer(brouillon.uid!) : undefined}
            onFermer={() => setBrouillon(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// ---------------------------------------------------------------------------

function ChoixOption({ option, valeur, onChoisir }: { option: OptionMeuble; valeur: string; onChoisir: (v: string) => void }) {
  if (option.type === 'couleur') {
    return (
      <div>
        <p className="text-xs font-bold text-[#063B39] mb-2">
          {option.label} : <span className="font-semibold text-[#C55D45]">{valeur}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {option.valeurs.map((v) => (
            <button
              key={v}
              type="button"
              title={v}
              aria-label={v}
              aria-pressed={v === valeur}
              onClick={() => onChoisir(v)}
              className={`w-8 h-8 rounded-full border transition-all ${v === valeur ? 'ring-2 ring-offset-2 ring-[#C55D45] border-transparent' : 'border-black/10 hover:scale-110'}`}
              style={{ backgroundColor: TEINTES[v] ?? '#ddd' }}
            />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="text-xs font-bold text-[#063B39] mb-2">{option.label}</p>
      <div className="flex flex-wrap gap-1.5">
        {option.valeurs.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === valeur}
            onClick={() => onChoisir(v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${v === valeur ? 'bg-[#063B39] text-white border-[#063B39]' : 'bg-white text-[#063B39]/80 border-stone-200 hover:border-[#063B39]/40'}`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

interface FicheProps {
  brouillon: Brouillon;
  pieces: { id: string; nom: string }[];
  onChange: (b: Brouillon) => void;
  onValider: () => void;
  onRetirer?: () => void;
  onFermer: () => void;
}

function FicheMeuble({ brouillon, pieces, onChange, onValider, onRetirer, onFermer }: FicheProps) {
  const m = MEUBLE_PAR_ID[brouillon.meubleId];
  const maj = (p: Partial<Brouillon>) => onChange({ ...brouillon, ...p });
  return (
    <motion.div
      className="absolute inset-0 z-30 flex items-end sm:items-stretch justify-end bg-[#063B39]/25"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onFermer}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={m.nom}
        onClick={(e) => e.stopPropagation()}
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 40, opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full sm:max-w-md h-[88%] sm:h-full bg-white rounded-t-3xl sm:rounded-none sm:rounded-l-3xl shadow-2xl flex flex-col"
      >
        <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-2">
          <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#063B39]">{m.nom}</h3>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="w-9 h-9 rounded-full flex items-center justify-center text-[#063B39]/60 hover:bg-[#FAF8F5] hover:text-[#063B39]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 space-y-5">
          <div className="rounded-2xl bg-[#FAF8F5] border border-stone-200/70 p-3">
            <IconeMeuble id={m.id} options={brouillon.options} className="w-full h-32 sm:h-40" />
          </div>
          {m.aide && <p className="text-xs text-[#063B39]/65 leading-relaxed">{m.aide}</p>}
          {m.options.map((o) => (
            <ChoixOption key={o.id} option={o} valeur={brouillon.options[o.id] ?? o.defaut} onChoisir={(v) => maj({ options: { ...brouillon.options, [o.id]: v } })} />
          ))}
          <div className="grid grid-cols-2 gap-3">
            {brouillon.piece !== null && pieces.length > 1 && (
              <label className="block">
                <span className="block text-xs font-bold text-[#063B39] mb-2">Pièce</span>
                <select
                  value={brouillon.piece ?? ''}
                  onChange={(e) => maj({ piece: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-[#063B39] focus:border-[#C55D45] outline-none"
                >
                  {pieces.map((p) => (
                    <option key={p.id} value={p.id}>{p.nom}</option>
                  ))}
                </select>
              </label>
            )}
            <div>
              <span className="block text-xs font-bold text-[#063B39] mb-2">Quantité</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => maj({ quantite: Math.max(1, brouillon.quantite - 1) })} disabled={brouillon.quantite <= 1} aria-label="Moins" className="w-9 h-9 rounded-full border border-stone-200 flex items-center justify-center text-[#063B39] disabled:opacity-30">
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold text-[#063B39] tabular-nums" aria-live="polite">{brouillon.quantite}</span>
                <button type="button" onClick={() => maj({ quantite: Math.min(20, brouillon.quantite + 1) })} aria-label="Plus" className="w-9 h-9 rounded-full border border-stone-200 flex items-center justify-center text-[#063B39]">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          <label className="block">
            <span className="block text-xs font-bold text-[#063B39] mb-2">
              Précisions <span className="font-normal text-[#063B39]/50">(facultatif)</span>
            </span>
            <textarea
              rows={2}
              value={brouillon.precisions}
              onChange={(e) => maj({ precisions: e.target.value })}
              placeholder="Ex : 2,20 m maximum, un style vu en photo, une contrainte d'accès…"
              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs text-[#063B39] placeholder-[#063B39]/40 focus:border-[#C55D45] focus:bg-white outline-none resize-none"
            />
          </label>
          <PhotosInspiration photos={brouillon.photos ?? []} onChange={(photos) => maj({ photos })} />
          <p className="text-[11px] text-[#063B39]/55 leading-relaxed flex gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-px text-[#C55D45]" />
            Ce sont vos préférences : nous chinons en seconde main la pièce la plus proche possible de ces choix.
          </p>
        </div>
        <div className="shrink-0 px-5 py-3 border-t border-stone-200/80 flex items-center gap-2">
          {onRetirer && (
            <button type="button" onClick={onRetirer} className="px-4 py-3 rounded-full text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" /> Retirer
            </button>
          )}
          <button type="button" onClick={onValider} className="flex-1 py-3 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors">
            {brouillon.uid ? 'Enregistrer' : (<><Plus className="w-4 h-4" /> Ajouter à mon projet</>)}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Photos d'inspiration d'un meuble : une image d'un modèle qui plaît (site, magazine, capture d'écran) */
function PhotosInspiration({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const actuelles = useRef(photos);
  actuelles.current = photos;
  const choisir = async (fichiers: FileList | null) => {
    if (!fichiers?.length) return;
    setErreur(null);
    setEnvoi(true);
    try {
      for (const f of Array.from(fichiers).slice(0, PHOTOS_MAX - actuelles.current.length)) {
        const url = await envoyerPhoto(f);
        onChange([...actuelles.current, url]);
        actuelles.current = [...actuelles.current, url];
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La photo n'a pas pu être envoyée.");
    } finally {
      setEnvoi(false);
      if (champ.current) champ.current.value = '';
    }
  };
  return (
    <div>
      <span className="block text-xs font-bold text-[#063B39] mb-1">
        Photo d&apos;inspiration <span className="font-normal text-[#063B39]/50">(facultatif)</span>
      </span>
      <p className="text-[11px] text-[#063B39]/60 leading-relaxed mb-2">
        Un modèle qui vous plaît : photo, capture d&apos;écran d&apos;un site ou d&apos;un magazine. Nous chercherons en seconde main ce qui s&apos;en rapproche le plus.
      </p>
      <div className="flex flex-wrap gap-2">
        {photos.map((u, k) => (
          <div key={u} className="relative">
            <a href={u} target="_blank" rel="noopener noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={`Photo d'inspiration ${k + 1}`} className="w-20 h-20 rounded-xl object-cover border border-stone-200" />
            </a>
            <button
              type="button"
              onClick={() => onChange(photos.filter((x) => x !== u))}
              aria-label={`Retirer la photo ${k + 1}`}
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-stone-200 shadow flex items-center justify-center text-[#063B39]/70 hover:text-red-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {photos.length < PHOTOS_MAX && (
          <button
            type="button"
            onClick={() => champ.current?.click()}
            disabled={envoi}
            className="w-20 h-20 rounded-xl border-2 border-dashed border-stone-300 hover:border-[#C55D45]/60 text-[#063B39]/60 hover:text-[#C55D45] flex flex-col items-center justify-center gap-1 text-[10px] font-bold disabled:opacity-60"
          >
            {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
            {envoi ? 'Envoi…' : 'Ajouter'}
          </button>
        )}
      </div>
      <input ref={champ} type="file" accept="image/*" multiple className="hidden" onChange={(e) => choisir(e.target.files)} />
      {erreur && <p className="mt-2 text-[11px] text-red-600 leading-snug">{erreur}</p>}
      {photos.length > 0 && (
        <p className="mt-2 text-[10px] text-[#063B39]/45 leading-snug flex gap-1">
          <Camera className="w-3 h-3 shrink-0 mt-px" /> La photo est jointe à votre demande et supprimée automatiquement au bout d&apos;un an. Évitez les photos où apparaissent des personnes ou des informations personnelles.
        </p>
      )}
    </div>
  );
}
