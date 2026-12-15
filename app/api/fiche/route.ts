import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';

// Fiche projet : le projet compressé (le même que dans le lien de la simulation 3D) est rangé
// dans le stockage Vercel Blob, pour que l'e-mail de demande de devis contienne un lien court
// (/fiche/<id>) vers une page lisible : tableau des meubles, photos et bouton vers la 3D.
// Aucune donnée personnelle n'y est stockée (ni nom, ni téléphone, ni e-mail).
// Comme les photos, chaque fiche est supprimée automatiquement un an après sa création.
const DUREE_JOURS = 365;
const CODE_VALIDE = /^[dj][A-Za-z0-9_-]{10,200000}$/;

const envois = new Map<string, number[]>();
const PAR_HEURE = 20;

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ erreur: 'Stockage indisponible.' }, { status: 503 });
  }
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'inconnu';
  const maintenant = Date.now();
  const recents = (envois.get(ip) ?? []).filter((t) => maintenant - t < 3600_000);
  if (recents.length >= PAR_HEURE) {
    return NextResponse.json({ erreur: 'Trop de demandes, réessayez plus tard.' }, { status: 429 });
  }

  let code = '';
  try {
    const corps = (await request.json()) as { code?: unknown };
    code = typeof corps.code === 'string' ? corps.code : '';
  } catch {
    code = '';
  }
  if (!CODE_VALIDE.test(code)) return NextResponse.json({ erreur: 'Projet illisible.' }, { status: 400 });

  recents.push(maintenant);
  envois.set(ip, recents);

  // un second essai si le stockage ne répond pas du premier coup
  for (let essai = 1; essai <= 2; essai++) {
    try {
      const blob = await put('fiches/projet.txt', code, {
        access: 'public',
        addRandomSuffix: true,
        contentType: 'text/plain; charset=utf-8',
        ttlDays: DUREE_JOURS,
      });
      const id = /^fiches\/projet-([A-Za-z0-9]+)\.txt$/.exec(blob.pathname)?.[1];
      if (!id) throw new Error(`Adresse inattendue : ${blob.pathname}`);
      return NextResponse.json({ id });
    } catch (e) {
      console.error(`Fiche projet impossible à enregistrer (essai ${essai}/2, ${code.length} caractères)`, e);
      if (essai < 2) await new Promise((ok) => setTimeout(ok, 500));
    }
  }
  return NextResponse.json({ erreur: "La fiche n'a pas pu être enregistrée." }, { status: 502 });
}
