import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';

// Photos d'inspiration jointes aux meubles du projet (stockage Vercel Blob, région Paris).
// La photo est déjà réduite dans le navigateur (≈ 1600 px, JPEG) : on n'accepte que de petites images.
// chaque photo est supprimée automatiquement un an après son envoi
const DUREE_JOURS = 365;
const TAILLE_MAX = 3 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// garde-fou simple contre les envois en masse (par instance de fonction)
const envois = new Map<string, number[]>();
const PAR_HEURE = 40;

function signatureImage(o: Uint8Array): string | null {
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';
  if (o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return 'image/png';
  if (o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46 && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50) return 'image/webp';
  return null;
}

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ erreur: "L'envoi de photos n'est pas disponible pour le moment." }, { status: 503 });
  }
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'inconnu';
  const maintenant = Date.now();
  const recents = (envois.get(ip) ?? []).filter((t) => maintenant - t < 3600_000);
  if (recents.length >= PAR_HEURE) {
    return NextResponse.json({ erreur: 'Trop de photos envoyées, réessayez un peu plus tard.' }, { status: 429 });
  }

  let fichier: File | null = null;
  try {
    const form = await request.formData();
    const f = form.get('photo');
    fichier = f instanceof File ? f : null;
  } catch {
    fichier = null;
  }
  if (!fichier) return NextResponse.json({ erreur: 'Aucune photo reçue.' }, { status: 400 });
  if (fichier.size > TAILLE_MAX) return NextResponse.json({ erreur: 'Photo trop lourde (3 Mo maximum).' }, { status: 413 });

  const octets = new Uint8Array(await fichier.arrayBuffer());
  const type = signatureImage(octets);
  if (!type) return NextResponse.json({ erreur: 'Format non reconnu : envoyez une photo JPG, PNG ou WebP.' }, { status: 415 });

  recents.push(maintenant);
  envois.set(ip, recents);

  const mois = new Date().toISOString().slice(0, 7);
  try {
    const blob = await put(`inspirations/${mois}/photo.${TYPES[type]}`, Buffer.from(octets), {
      access: 'public',
      addRandomSuffix: true,
      contentType: type,
      ttlDays: DUREE_JOURS,
    });
    return NextResponse.json({ url: blob.url });
  } catch (e) {
    console.error('Envoi de photo impossible', e);
    return NextResponse.json({ erreur: "La photo n'a pas pu être enregistrée. Réessayez." }, { status: 502 });
  }
}
