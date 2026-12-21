// Outils du configurateur : valeurs par défaut, texte envoyé avec la demande de devis, liste minimale.
import { MEUBLES, MEUBLE_PAR_ID, MINIMUM_MEUBLE, Meuble } from '@/data/catalogue';
import { ArticleProjet, Piece3D, PoseManuelle, pieceParDefaut } from './plan3d';
import { estPhotoValide, PHOTOS_MAX } from './photos';

export const optionsParDefaut = (m: Meuble): Record<string, string> => Object.fromEntries(m.options.map((o) => [o.id, o.defaut]));

let compteur = 0;
export const nouvelUid = () => `a${Date.now().toString(36)}${(compteur++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function nouvelArticle(meubleId: string, pieces: Piece3D[], quantite?: number): ArticleProjet {
  const m = MEUBLE_PAR_ID[meubleId];
  return {
    uid: nouvelUid(),
    meubleId,
    piece: pieceParDefaut(m.zone, pieces),
    options: optionsParDefaut(m),
    quantite: quantite ?? m.quantiteDefaut ?? 1,
    precisions: '',
  };
}

export const nombreArticles = (articles: ArticleProjet[]) => articles.reduce((n, a) => n + a.quantite, 0);

/** « 3 places · D'angle droit · Tissu · Gris clair » */
export function resumeOptions(a: ArticleProjet): string {
  const m = MEUBLE_PAR_ID[a.meubleId];
  if (!m) return '';
  return m.options
    .map((o) => a.options[o.id])
    .filter((v) => v && v !== 'Peu importe' && v !== 'Non' && v !== 'Sans')
    .join(' · ');
}

/** Liste relue depuis le navigateur : retire les meubles qui ne sont plus au catalogue
 *  (électroménager…) et remet par défaut les options qui n'existent plus. */
export function nettoyerListe(brut: unknown): ArticleProjet[] {
  if (!Array.isArray(brut)) return [];
  return brut
    .filter((a): a is ArticleProjet => !!a && typeof a === 'object' && typeof a.uid === 'string' && !!MEUBLE_PAR_ID[a.meubleId])
    .map((a) => {
      const m = MEUBLE_PAR_ID[a.meubleId];
      // ancienne valeur « D'angle » (sans côté) : dessinée méridienne à droite
      const brutes = a.options?.forme === "D'angle" ? { ...a.options, forme: "D'angle droit" } : a.options;
      const options = Object.fromEntries(
        m.options.map((o) => [o.id, o.valeurs.includes(brutes?.[o.id]) ? brutes[o.id] : o.defaut]),
      );
      const poseValide = (q: unknown): PoseManuelle | null => {
        const v = q as PoseManuelle | null;
        return v && Number.isFinite(v.x) && Number.isFinite(v.y) && [0, 90, 180, 270].includes(v.rot) ? { x: v.x, y: v.y, rot: v.rot } : null;
      };
      const poses = Array.isArray(a.poses) ? a.poses.slice(0, 20).map(poseValide) : undefined;
      const photos = Array.isArray(a.photos) ? a.photos.filter(estPhotoValide).slice(0, PHOTOS_MAX) : [];
      return { ...a, options, quantite: Math.max(1, Number(a.quantite) || 1), precisions: typeof a.precisions === 'string' ? a.precisions : '', poses, photos: photos.length ? photos : undefined };
    });
}

/** Après un changement de type de logement, replace les meubles dont la pièce n'existe plus */
export function adapterAuPlan(articles: ArticleProjet[], pieces: Piece3D[]): ArticleProjet[] {
  let change = false;
  const res = articles.map((a) => {
    if (a.piece === null || pieces.some((p) => p.id === a.piece)) return a;
    change = true;
    return { ...a, piece: pieceParDefaut(MEUBLE_PAR_ID[a.meubleId]?.zone ?? 'salon', pieces), poses: undefined };
  });
  return change ? res : articles;
}

/** Ajoute ce qui manque pour la liste minimale d'un logement loué meublé (décret n° 2015-981) */
export function ajouterMinimumLegal(articles: ArticleProjet[], pieces: Piece3D[]): { articles: ArticleProjet[]; ajoutes: string[] } {
  let chambres = pieces.filter((p) => p.type === 'chambre' || p.type === 'studio').map((p) => p.id);
  // sans chambre (studio importé avec une cuisine à part) : le coin nuit est dans le séjour
  if (chambres.length === 0) {
    const principale = pieces.find((p) => p.type === 'sejour') ?? pieces.find((p) => p.type !== 'cuisine' && p.type !== 'sdb' && p.type !== 'exterieur');
    if (principale) chambres = [principale.id];
  }
  const ajouts: ArticleProjet[] = [];
  for (const item of MINIMUM_MEUBLE) {
    const cibles = item.parChambre ? chambres : [null];
    for (const cible of cibles) {
      const base = nouvelArticle(item.id, pieces, item.quantite);
      const piece = cible ?? base.piece;
      const dejaLa = articles.some((a) => a.meubleId === item.id && a.piece === piece);
      if (dejaLa) continue;
      ajouts.push({ ...base, piece });
    }
  }
  return { articles: [...articles, ...ajouts], ajoutes: ajouts.map((a) => a.uid) };
}

/** Texte de la liste, regroupée par pièce, pour l'e-mail de demande de devis */
export function formaterListe(articles: ArticleProjet[], pieces: Piece3D[], photosSurLaFiche = false): string {
  if (articles.length === 0) return 'Aucun meuble sélectionné (à définir ensemble)';
  const groupes: { nom: string; lignes: string[] }[] = [];
  const ordre = [...pieces.map((p) => ({ id: p.id as string | null, nom: p.nom })), { id: null, nom: 'Linge & maison' }];
  for (const g of ordre) {
    const ici = articles.filter((a) => a.piece === g.id);
    if (ici.length === 0) continue;
    groupes.push({
      nom: g.nom.toUpperCase(),
      lignes: ici.map((a) => {
        const nom = MEUBLE_PAR_ID[a.meubleId]?.nom ?? a.meubleId;
        const opts = resumeOptions(a);
        const nb = a.photos?.length ?? 0;
        const photos = !nb
          ? ''
          : photosSurLaFiche
            ? `\n   📷 ${nb} photo${nb > 1 ? 's' : ''} d'inspiration (sur la fiche projet)`
            : a.photos!.map((u, k) => `\n   📷 Photo d'inspiration${nb > 1 ? ` ${k + 1}` : ''} : ${u}`).join('');
        return `• ${nom} ×${a.quantite}${opts ? ` — ${opts}` : ''}${a.precisions.trim() ? ` — « ${a.precisions.trim()} »` : ''}${photos}`;
      }),
    });
  }
  return groupes.map((g) => `${g.nom}\n${g.lignes.join('\n')}`).join('\n\n');
}

export const MEUBLES_PAR_ZONE = (zone: string) => MEUBLES.filter((m) => m.zone === zone);
