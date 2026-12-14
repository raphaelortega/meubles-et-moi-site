'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Share2, X, Copy, Check, Send, History, RotateCcw, Loader2 } from 'lucide-react';
import type { ArticleProjet } from '@/lib/plan3d';
import { comparerVersions, VersionProjet } from '@/lib/partage';

const CLE_NOM = 'mm_partage_nom';

export interface PartageProps {
  /** Versions déjà partagées de ce projet (la plus récente en dernier) */
  versions: VersionProjet[];
  /** Crée la version suivante et renvoie son lien */
  creerLien: (auteur: string, note: string) => Promise<string>;
  /** Remet l'affichage sur les meubles d'une version */
  onRestaurer: (articles: ArticleProjet[]) => void;
}

const dateCourte = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Bouton « Partager » du plan, et fenêtre de partage avec l'historique des versions */
/** icone : bouton rond sans texte (barre du plan sur téléphone) */
export const PartageProjet: React.FC<PartageProps & { articles: ArticleProjet[]; icone?: boolean }> = ({ versions, creerLien, onRestaurer, articles, icone }) => {
  const [ouvert, setOuvert] = useState(false);
  const [auteur, setAuteur] = useState('');
  const [note, setNote] = useState('');
  const [lien, setLien] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [copie, setCopie] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [comparee, setComparee] = useState<number | null>(null);

  useEffect(() => {
    try {
      setAuteur(window.localStorage.getItem(CLE_NOM) ?? '');
    } catch {
      // stockage indisponible
    }
  }, []);

  const derniere = versions[versions.length - 1];
  const suivante = (derniere?.n ?? 0) + 1;
  const modifie = useMemo(() => {
    if (!derniere) return true;
    const d = comparerVersions(derniere.articles, articles);
    return d.ajouts.length + d.retraits.length + d.changements.length > 0;
  }, [derniere, articles]);

  const fermer = () => {
    setOuvert(false);
    setLien(null);
    setCopie(false);
    setErreur(null);
    setComparee(null);
  };

  const creer = async () => {
    const nom = auteur.trim();
    if (!nom) {
      setErreur('Indiquez votre prénom : il apparaîtra dans l’historique des versions.');
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      try {
        window.localStorage.setItem(CLE_NOM, nom);
      } catch {
        // ignore
      }
      setLien(await creerLien(nom, note.trim()));
      setNote('');
    } catch {
      setErreur('Le lien n’a pas pu être créé. Réessayez.');
    } finally {
      setEnCours(false);
    }
  };

  const copier = async () => {
    if (!lien) return;
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2500);
    } catch {
      setErreur('Copie impossible : sélectionnez le lien et copiez-le à la main.');
    }
  };

  const envoyer = async () => {
    if (!lien || !navigator.share) return;
    try {
      await navigator.share({ title: 'Projet Meubles&moi', text: `Projet d’aménagement Meubles&moi (version ${suivante - 1})`, url: lien });
    } catch {
      // partage annulé
    }
  };

  const differences = comparee === null ? null : comparerVersions(versions.find((v) => v.n === comparee)?.articles ?? [], articles);

  return (
    <>
      {icone ? (
        <button type="button" onClick={() => setOuvert(true)} aria-label={versions.length > 0 ? `Partager (version ${derniere.n})` : 'Partager'} title="Partager" className="group w-11 h-11 flex items-center justify-center">
          <span className="relative w-10 h-10 rounded-full bg-[#063B39] text-white shadow-sm flex items-center justify-center group-active:bg-[#063B39]/90">
            <Share2 className="w-4 h-4" />
            {versions.length > 0 && (
              <span className="absolute -top-1 -right-1 px-1 min-w-[18px] h-[18px] rounded-full bg-white text-[#063B39] border border-black/10 text-[9px] font-extrabold flex items-center justify-center">V{derniere.n}</span>
            )}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="px-3 py-1 rounded-full bg-[#063B39] text-white text-[10px] sm:text-[11px] font-bold shadow-sm hover:bg-[#063B39]/90 flex items-center gap-1"
        >
          <Share2 className="w-3 h-3" /> Partager{versions.length > 0 && <span className="opacity-70">· V{derniere.n}</span>}
        </button>
      )}

      {ouvert && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#063B39]/40 p-0 sm:p-4"
          onPointerDown={(e) => e.target === e.currentTarget && fermer()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              fermer();
            }
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="titre-partage" className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-6 text-[#063B39]">
            <div className="flex items-start justify-between gap-3">
              <h3 id="titre-partage" className="font-display text-lg font-extrabold">Partager ce projet</h3>
              <button type="button" onClick={fermer} aria-label="Fermer" className="w-8 h-8 -mr-2 -mt-1 rounded-full hover:bg-[#FAF8F5] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#063B39]/70 mt-1 leading-relaxed">
              Le lien ouvre la fiche du projet : la liste des meubles pièce par pièce, avec vos choix, vos précisions et vos photos d’inspiration. Un bouton
              ouvre la même 3D, que la personne peut modifier puis vous renvoyer avec son propre lien. Chaque lien est une version figée : les liens précédents restent valables.
            </p>

            {!lien ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-[#C55D45] text-white">V{suivante}</span>
                  <span>{versions.length ? `Nouvelle version, après la V${derniere.n}${modifie ? '' : ' (aucune modification depuis)'}` : 'Première version de ce projet'}</span>
                </div>
                <label className="block">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#063B39]/60">Votre prénom</span>
                  <input
                    value={auteur}
                    onChange={(e) => setAuteur(e.target.value.slice(0, 40))}
                    className="mt-1 w-full px-3.5 py-2.5 rounded-2xl border border-stone-200 text-sm focus:outline-none focus:border-[#063B39]"
                    autoComplete="given-name"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#063B39]/60">Un mot sur cette version (facultatif)</span>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, 300))}
                    rows={2}
                    placeholder="Ex. : canapé plus clair, bureau dans la chambre 2"
                    className="mt-1 w-full px-3.5 py-2.5 rounded-2xl border border-stone-200 text-sm focus:outline-none focus:border-[#063B39] resize-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={creer}
                  disabled={enCours}
                  className="w-full py-3 rounded-full bg-[#C55D45] text-white text-sm font-bold hover:bg-[#b04f39] disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {enCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />} Créer le lien de la V{suivante}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs font-bold flex items-center gap-1.5 text-[#2E7D5B]">
                  <Check className="w-4 h-4" /> Lien de la V{suivante - 1} prêt
                </p>
                <input readOnly value={lien} onFocus={(e) => e.currentTarget.select()} className="w-full px-3.5 py-2.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] text-xs text-[#063B39]/80" aria-label="Lien du projet" />
                <div className="flex gap-2">
                  <button type="button" onClick={copier} className="flex-1 py-3 rounded-full bg-[#063B39] text-white text-sm font-bold hover:bg-[#063B39]/90 flex items-center justify-center gap-2">
                    {copie ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copie ? 'Lien copié' : 'Copier le lien'}
                  </button>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button type="button" onClick={envoyer} className="flex-1 py-3 rounded-full border border-[#063B39]/20 text-sm font-bold hover:bg-[#FAF8F5] flex items-center justify-center gap-2">
                      <Send className="w-4 h-4" /> Envoyer…
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#063B39]/60 leading-relaxed">Envoyez-le par e-mail ou par message.</p>
              </div>
            )}
            {erreur && <p className="mt-3 text-xs font-bold text-[#C55D45]">{erreur}</p>}

            {versions.length > 0 && (
              <div className="mt-6 pt-4 border-t border-stone-200">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#063B39]/60 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" /> Versions
                </h4>
                <ul className="mt-2 space-y-2">
                  {[...versions].reverse().map((v) => (
                    <li key={v.n} className="rounded-2xl border border-stone-200 p-3">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-[#063B39] text-white font-bold">V{v.n}</span>
                        <span className="font-bold">{v.auteur || 'Sans nom'}</span>
                        <span className="text-[#063B39]/55">{dateCourte(v.date)}</span>
                      </div>
                      {v.note && <p className="mt-1.5 text-xs text-[#063B39]/75 italic">« {v.note} »</p>}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setComparee(comparee === v.n ? null : v.n)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${comparee === v.n ? 'bg-[#063B39] text-white border-[#063B39]' : 'border-stone-200 hover:bg-[#FAF8F5]'}`}
                        >
                          Comparer avec l’affichage actuel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Afficher les meubles de la V${v.n} ? Les modifications non partagées seront remplacées.`)) {
                              onRestaurer(v.articles);
                              fermer();
                            }
                          }}
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold border border-stone-200 hover:bg-[#FAF8F5] flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Revenir à cette version
                        </button>
                      </div>
                      {comparee === v.n && differences && (
                        <div className="mt-2 rounded-xl bg-[#FAF8F5] p-2.5 text-[11px] leading-relaxed">
                          {differences.ajouts.length + differences.retraits.length + differences.changements.length === 0 ? (
                            <p>Aucune différence avec l’affichage actuel.</p>
                          ) : (
                            <>
                              <p className="font-bold mb-1">De la V{v.n} à l’affichage actuel :</p>
                              {differences.ajouts.map((t, k) => (
                                <p key={`a${k}`} className="text-[#2E7D5B]">+ {t}</p>
                              ))}
                              {differences.retraits.map((t, k) => (
                                <p key={`r${k}`} className="text-[#C55D45]">− {t}</p>
                              ))}
                              {differences.changements.map((t, k) => (
                                <p key={`c${k}`}>• {t}</p>
                              ))}
                            </>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
