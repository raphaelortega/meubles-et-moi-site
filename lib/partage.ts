// Partage d'un projet par lien : tout le projet (plan, meubles, positions et versions précédentes)
// est compressé dans l'ancre de l'adresse (#projet=…). Rien n'est enregistré sur un serveur,
// et l'ancre n'est jamais envoyée au serveur par le navigateur.

import type { ArticleProjet, Piece3D } from './plan3d';
import { relirePlan } from './planImporte';
import { nettoyerListe } from './projet';
import { MEUBLE_PAR_ID } from '@/data/catalogue';

export interface VersionProjet {
  /** Numéro de version (1, 2, 3…) */
  n: number;
  /** Prénom de la personne qui a créé le lien */
  auteur: string;
  /** Date de création (ISO) */
  date: string;
  /** Mot laissé avec cette version (facultatif) */
  note?: string;
  articles: ArticleProjet[];
}

export interface ProjetPartage {
  surface: number;
  /** Type de logement (T2, T3…), pour nommer les pièces du plan type sur la fiche projet */
  type?: string;
  plan: Piece3D[] | null;
  /** Toutes les versions, de la plus ancienne à la plus récente : la dernière est celle qu'on ouvre */
  versions: VersionProjet[];
}

const ANCRE = 'projet=';
/** Au-delà, les plus anciennes versions sont retirées du lien (le lien resterait trop long) */
const VERSIONS_MAX = 12;

const versBase64 = (o: Uint8Array) => {
  let s = '';
  for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...Array.from(o.subarray(i, i + 0x8000)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const depuisBase64 = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
};

async function transformer(donnees: Uint8Array, flux: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const sortie = new Blob([donnees as unknown as ArrayBuffer]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(sortie).arrayBuffer());
}

/** Projet compressé, tel qu'il est placé dans l'ancre du lien */
export async function codeDuProjet(projet: ProjetPartage): Promise<string> {
  const p: ProjetPartage = { ...projet, versions: projet.versions.slice(-VERSIONS_MAX) };
  const json = new TextEncoder().encode(JSON.stringify(p));
  if (typeof CompressionStream !== 'undefined') return 'd' + versBase64(await transformer(json, new CompressionStream('deflate-raw')));
  return 'j' + versBase64(json);
}

/** Lien complet vers le projet, sur le site en cours */
export async function lienDuProjet(projet: ProjetPartage): Promise<string> {
  return `${window.location.origin}/#${ANCRE}${await codeDuProjet(projet)}`;
}

/** Lien vers la simulation 3D à partir d'un code déjà calculé */
export const lienDuCode = (origine: string, code: string) => `${origine}/#${ANCRE}${code}`;

/** Lien court vers la fiche projet (tableau des meubles, photos, bouton vers la 3D),
 *  ou le lien long de la 3D si la fiche n'a pas pu être enregistrée */
export async function lienFicheOuProjet(code: string): Promise<{ lien: string; fiche: boolean; id?: string }> {
  const origine = window.location.origin;
  // jusqu'à 3 essais : un échec passager (réseau mobile, démarrage du serveur) ne doit pas
  // priver l'e-mail de devis de sa fiche projet
  for (let essai = 0; essai < 3; essai++) {
    if (essai) await new Promise((ok) => setTimeout(ok, 800 * essai));
    const arret = new AbortController();
    const minuteur = setTimeout(() => arret.abort(), 12_000);
    try {
      const r = await fetch('/api/fiche', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        signal: arret.signal,
      });
      const d = (await r.json().catch(() => ({}))) as { id?: string };
      if (r.ok && d.id) return { lien: `${origine}/fiche/${d.id}`, fiche: true, id: d.id };
      // projet refusé (illisible), trop de demandes ou stockage absent : inutile de réessayer
      if (r.status === 400 || r.status === 429 || r.status === 503) break;
      console.warn(`[fiche] essai ${essai + 1} : HTTP ${r.status}`);
    } catch (e) {
      console.warn(`[fiche] essai ${essai + 1} impossible`, e);
    } finally {
      clearTimeout(minuteur);
    }
  }
  return { lien: lienDuCode(origine, code), fiche: false };
}

/** Projet contenu dans l'ancre de l'adresse, ou null */
export async function lireProjetDeLAdresse(ancre: string): Promise<ProjetPartage | null> {
  const i = ancre.indexOf(ANCRE);
  if (i < 0) return null;
  const code = decodeURIComponent(ancre.slice(i + ANCRE.length).split('&')[0]);
  try {
    let octets: Uint8Array = depuisBase64(code.slice(1));
    if (code[0] === 'd') octets = await transformer(octets, new DecompressionStream('deflate-raw'));
    else if (code[0] !== 'j') return null;
    const brut = JSON.parse(new TextDecoder().decode(octets));
    const versions: VersionProjet[] = (Array.isArray(brut?.versions) ? brut.versions : [])
      .filter((v: unknown) => v && typeof v === 'object')
      .map((v: Record<string, unknown>, k: number) => ({
        n: typeof v.n === 'number' ? v.n : k + 1,
        auteur: typeof v.auteur === 'string' ? v.auteur.slice(0, 40) : '',
        date: typeof v.date === 'string' ? v.date : '',
        note: typeof v.note === 'string' ? v.note.slice(0, 300) : undefined,
        articles: nettoyerListe(v.articles),
      }));
    if (!versions.length) return null;
    return {
      surface: typeof brut.surface === 'number' && brut.surface > 5 && brut.surface < 1000 ? brut.surface : 42,
      type: typeof brut.type === 'string' ? brut.type.slice(0, 40) : undefined,
      plan: brut.plan ? relirePlan(brut.plan) : null,
      versions,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Comparaison de deux versions
// ---------------------------------------------------------------------------

const nomDe = (a: ArticleProjet) => MEUBLE_PAR_ID[a.meubleId]?.nom ?? a.meubleId;
const memesPoses = (a: ArticleProjet, b: ArticleProjet) => JSON.stringify(a.poses ?? []) === JSON.stringify(b.poses ?? []);

/** Différences entre deux listes de meubles, en phrases courtes (de « avant » vers « apres ») */
export function comparerVersions(avant: ArticleProjet[], apres: ArticleProjet[]): { ajouts: string[]; retraits: string[]; changements: string[] } {
  const ajouts: string[] = [];
  const retraits: string[] = [];
  const changements: string[] = [];
  const parUid = new Map(avant.map((a) => [a.uid, a]));
  const vus = new Set<string>();
  for (const b of apres) {
    const a = parUid.get(b.uid);
    if (!a) {
      ajouts.push(`${nomDe(b)}${b.quantite > 1 ? ` × ${b.quantite}` : ''}`);
      continue;
    }
    vus.add(a.uid);
    const detail: string[] = [];
    if (a.quantite !== b.quantite) detail.push(`quantité ${a.quantite} → ${b.quantite}`);
    for (const cle of Array.from(new Set([...Object.keys(a.options), ...Object.keys(b.options)]))) {
      if (a.options[cle] !== b.options[cle]) detail.push(`${a.options[cle] ?? '—'} → ${b.options[cle] ?? '—'}`);
    }
    if (a.piece !== b.piece) detail.push('changé de pièce');
    else if (!memesPoses(a, b)) detail.push('déplacé');
    if ((a.precisions ?? '') !== (b.precisions ?? '')) detail.push('précisions modifiées');
    if ((a.photos ?? []).join() !== (b.photos ?? []).join()) detail.push((b.photos?.length ?? 0) > (a.photos?.length ?? 0) ? "photo d'inspiration ajoutée" : "photos d'inspiration modifiées");
    if (detail.length) changements.push(`${nomDe(b)} : ${detail.join(', ')}`);
  }
  for (const a of avant) if (!vus.has(a.uid)) retraits.push(`${nomDe(a)}${a.quantite > 1 ? ` × ${a.quantite}` : ''}`);
  return { ajouts, retraits, changements };
}
