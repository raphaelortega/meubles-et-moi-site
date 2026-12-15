// Lecture d'une fiche projet rangée dans Vercel Blob (fiches/projet-<id>.txt) et regroupement
// des meubles par pièce. Utilisé par la page /fiche/<id> et par l'e-mail récapitulatif au client.
// Côté serveur uniquement.

import { get } from '@vercel/blob';
import type { ArticleProjet, Piece3D } from './plan3d';

export const ID_FICHE_VALIDE = /^[A-Za-z0-9]{8,64}$/;

/** Projet compressé d'une fiche, ou null si elle n'existe pas (ou plus) */
export async function lireCodeFiche(id: string): Promise<string | null> {
  if (!ID_FICHE_VALIDE.test(id) || !process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const r = await get(`fiches/projet-${id}.txt`, { access: 'public' });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return (await new Response(r.stream).text()).trim();
  } catch {
    return null;
  }
}

export interface GroupePiece {
  nom: string;
  articles: ArticleProjet[];
}

/** Meubles rangés par pièce, dans l'ordre du plan, puis « Autres pièces » et « Linge & maison » */
export function grouperParPiece(articles: ArticleProjet[], pieces: Piece3D[]): GroupePiece[] {
  const groupes: GroupePiece[] = [];
  const vus = new Set<string>();
  for (const p of pieces) {
    const ici = articles.filter((a) => a.piece === p.id);
    ici.forEach((a) => vus.add(a.uid));
    if (ici.length) groupes.push({ nom: p.nomNiveau ? `${p.nom} (${p.nomNiveau})` : p.nom, articles: ici });
  }
  const linge = articles.filter((a) => a.piece === null);
  linge.forEach((a) => vus.add(a.uid));
  const reste = articles.filter((a) => !vus.has(a.uid));
  if (reste.length) groupes.push({ nom: 'Autres pièces', articles: reste });
  if (linge.length) groupes.push({ nom: 'Linge & maison', articles: linge });
  return groupes;
}
