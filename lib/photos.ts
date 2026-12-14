// Photos d'inspiration : réduites dans le navigateur avant l'envoi (plus rapide, moins de stockage)

export const PHOTOS_MAX = 3;

/** Seules les photos de notre stockage sont gardées (liens relus depuis un lien de partage ou le navigateur) */
export const estPhotoValide = (u: unknown): u is string =>
  typeof u === 'string' && /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/inspirations\/[\w./-]+$/i.test(u) && u.length < 300;

async function reduire(fichier: File, cote = 1600, qualite = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('illisible'));
      i.src = url;
    });
    const k = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('illisible');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));
    if (!blob) throw new Error('illisible');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Réduit puis envoie la photo ; renvoie son adresse, ou lève une erreur avec un message pour le visiteur */
export async function envoyerPhoto(fichier: File): Promise<string> {
  if (!fichier.type.startsWith('image/')) throw new Error('Choisissez une image (JPG, PNG…).');
  let blob: Blob;
  try {
    blob = await reduire(fichier);
  } catch {
    throw new Error("Cette image n'a pas pu être lue. Essayez une photo JPG ou PNG (ou une capture d'écran).");
  }
  const form = new FormData();
  form.append('photo', blob, 'photo.jpg');
  const r = await fetch('/api/photo', { method: 'POST', body: form });
  const data = (await r.json().catch(() => ({}))) as { url?: string; erreur?: string };
  if (!r.ok || !data.url) throw new Error(data.erreur ?? "La photo n'a pas pu être envoyée. Réessayez.");
  return data.url;
}
