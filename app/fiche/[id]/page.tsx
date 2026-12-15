import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lireProjetDeLAdresse } from '@/lib/partage';
import { resumeOptions, nombreArticles } from '@/lib/projet';
import { planLogement } from '@/lib/plan3d';
import { lireCodeFiche, grouperParPiece } from '@/lib/fiche';
import { MEUBLE_PAR_ID } from '@/data/catalogue';

// Fiche projet jointe aux demandes de devis : tableau des meubles, photos d'inspiration
// et lien vers la simulation 3D. Page privée (adresse impossible à deviner), jamais indexée.

export const metadata: Metadata = {
  title: 'Fiche projet',
  robots: { index: false, follow: false },
};

const NOTE_DEVIS = 'Version envoyée avec la demande de devis';

const dateFr = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
};

export default async function FicheProjet({ params }: { params: { id: string } }) {
  const code = await lireCodeFiche(params.id);
  const projet = code ? await lireProjetDeLAdresse(`projet=${code}`) : null;
  if (!code || !projet) notFound();

  const version = projet.versions[projet.versions.length - 1];
  const articles = version.articles;
  const pieces = projet.plan ?? (projet.type ? planLogement(projet.type) : []);
  const groupes = grouperParPiece(articles, pieces);
  const photos = articles.reduce((n, a) => n + (a.photos?.length ?? 0), 0);
  const lien3d = `/#projet=${code}`;
  // version créée avec « Partager » (et non jointe à une demande de devis)
  const partagee = version.note !== NOTE_DEVIS;

  return (
    <main className="min-h-screen bg-[#FAF8F5] text-[#063B39] px-4 py-8 sm:py-12">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Meubles&moi" className="w-7 h-7 rounded-full object-cover" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#C55D45]">Fiche projet</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              {projet.type ? `${projet.type} • ` : ''}
              {projet.surface} m²
            </h1>
            <p className="text-sm text-[#063B39]/70 mt-1">
              {nombreArticles(articles)} article{nombreArticles(articles) > 1 ? 's' : ''}
              {photos ? ` • ${photos} photo${photos > 1 ? 's' : ''} d’inspiration` : ''}
              {partagee ? ` • version ${version.n}${version.auteur ? `, partagée par ${version.auteur}` : ''}` : ''}
              {version.date ? ` • ${dateFr(version.date)}` : ''}
              {projet.plan ? ' • plan envoyé par le client' : ''}
            </p>
          </div>
          <a
            href={lien3d}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white text-sm font-bold shadow-md transition-colors"
          >
            Ouvrir la simulation 3D →
          </a>
        </header>

        {version.note && partagee && (
          <p className="rounded-2xl bg-white border border-stone-200/80 px-4 py-3 text-sm">« {version.note} »</p>
        )}

        {groupes.length === 0 ? (
          <p className="rounded-3xl bg-white border border-stone-200/80 p-6 text-sm">Aucun meuble sélectionné.</p>
        ) : (
          groupes.map((g) => (
            <section key={g.nom} className="rounded-3xl bg-white border border-stone-200/80 overflow-hidden">
              <h2 className="px-5 py-3 bg-[#063B39] text-white text-xs font-extrabold uppercase tracking-wider">{g.nom}</h2>
              <table className="w-full text-sm sm:table-fixed">
                <thead className="hidden sm:table-header-group">
                  <tr className="text-left text-[11px] uppercase tracking-wider text-[#063B39]/55">
                    <th className="px-5 py-2 font-bold w-[34%]">Meuble</th>
                    <th className="px-3 py-2 font-bold w-16 text-center">Qté</th>
                    <th className="px-3 py-2 font-bold w-[30%]">Choix</th>
                    <th className="px-5 py-2 font-bold">Photos</th>
                  </tr>
                </thead>
                <tbody>
                  {g.articles.map((a) => {
                    const opts = resumeOptions(a);
                    return (
                      <tr key={a.uid} className="border-t border-stone-100 align-top flex flex-wrap sm:table-row">
                        <td className="px-5 pt-3 sm:py-3 font-bold w-full sm:w-auto">
                          {MEUBLE_PAR_ID[a.meubleId]?.nom ?? a.meubleId}
                          <span className="sm:hidden font-semibold text-[#C55D45]"> ×{a.quantite}</span>
                          {a.precisions.trim() && (
                            <p className="mt-1 font-normal text-[13px] text-[#063B39]/80 italic">« {a.precisions.trim()} »</p>
                          )}
                        </td>
                        <td className="hidden sm:table-cell px-3 py-3 text-center font-semibold text-[#C55D45]">{a.quantite}</td>
                        <td className="px-5 sm:px-3 pt-1 sm:py-3 text-[#063B39]/75 w-full sm:w-auto">{opts || '—'}</td>
                        <td className="px-5 pt-2 pb-3 sm:py-3 w-full sm:w-auto">
                          {a.photos?.length ? (
                            <div className="flex flex-wrap gap-2">
                              {a.photos.map((u, k) => (
                                <a key={u} href={u} target="_blank" rel="noopener noreferrer" title={`Photo d’inspiration ${k + 1}`}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={u}
                                    alt={`Photo d’inspiration ${k + 1} : ${MEUBLE_PAR_ID[a.meubleId]?.nom ?? ''}`}
                                    className="w-28 h-28 sm:w-24 sm:h-24 rounded-xl object-cover border border-stone-200 hover:opacity-90"
                                  />
                                </a>
                              ))}
                            </div>
                          ) : (
                            <span className="hidden sm:inline text-[#063B39]/35">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))
        )}

        <p className="text-center text-[11px] text-[#063B39]/50">
          Fiche générée automatiquement par Meubles&moi • supprimée un an après sa création
        </p>
      </div>
    </main>
  );
}
