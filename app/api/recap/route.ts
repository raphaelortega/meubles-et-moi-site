import { NextResponse } from 'next/server';
import { lireCodeFiche, grouperParPiece } from '@/lib/fiche';
import { lireProjetDeLAdresse } from '@/lib/partage';
import { nombreArticles } from '@/lib/projet';
import { planLogement } from '@/lib/plan3d';
import { composerRecap } from '@/lib/recapEmail';

// E-mail récapitulatif envoyé au client juste après sa demande de devis : liste des meubles par
// pièce (avec ses photos d'inspiration), lien vers sa fiche projet et vers sa simulation 3D,
// qu'il peut rouvrir et modifier. Envoyé par Brevo (BREVO_API_KEY), ou Resend (RESEND_API_KEY) en secours,
// depuis EMAIL_RECAP_FROM ou EMAIL_FROM. Sans clé, rien n'est envoyé : le devis part quand même.
//
// Garde-fous contre l'envoi d'e-mails à des inconnus : le contenu vient uniquement de la fiche
// (prénom compris), la fiche doit être une version « demande de devis » de moins d'une heure,
// et chaque fiche ne déclenche qu'un e-mail.

const NOTE_DEVIS = 'Version envoyée avec la demande de devis';
const EMAIL_VALIDE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,24}$/i;
const PAR_HEURE = 5;
const envois = new Map<string, number[]>();
const fichesDejaEnvoyees = new Set<string>();

export async function POST(request: Request) {
  const cleResend = process.env.RESEND_API_KEY;
  const cleBrevo = process.env.BREVO_API_KEY;
  if (!cleResend && !cleBrevo) return NextResponse.json({ envoye: false, raison: 'aucun service d’envoi' }, { status: 503 });

  let id = '';
  let email = '';
  try {
    const corps = (await request.json()) as { id?: unknown; email?: unknown };
    id = typeof corps.id === 'string' ? corps.id : '';
    email = typeof corps.email === 'string' ? corps.email.trim() : '';
  } catch {
    // corps illisible
  }
  if (!EMAIL_VALIDE.test(email)) return NextResponse.json({ envoye: false, raison: 'e-mail invalide' }, { status: 400 });
  if (fichesDejaEnvoyees.has(id)) return NextResponse.json({ envoye: false, raison: 'déjà envoyé' }, { status: 409 });

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'inconnu';
  const maintenant = Date.now();
  const recents = (envois.get(ip) ?? []).filter((t) => maintenant - t < 3600_000);
  if (recents.length >= PAR_HEURE) return NextResponse.json({ envoye: false, raison: 'trop de demandes' }, { status: 429 });

  const code = await lireCodeFiche(id);
  const projet = code ? await lireProjetDeLAdresse(`projet=${code}`) : null;
  if (!code || !projet) return NextResponse.json({ envoye: false, raison: 'fiche introuvable' }, { status: 404 });
  const version = projet.versions[projet.versions.length - 1];
  const age = maintenant - new Date(version.date).getTime();
  if (version.note !== NOTE_DEVIS || !(age >= -300_000 && age < 3600_000)) {
    return NextResponse.json({ envoye: false, raison: 'fiche non liée à une demande récente' }, { status: 403 });
  }

  recents.push(maintenant);
  envois.set(ip, recents);
  fichesDejaEnvoyees.add(id);

  const origine = new URL(request.url).origin;
  const lienFiche = `${origine}/fiche/${id}`;
  const lien3d = `${origine}/#projet=${code}`;
  const prenom = version.auteur.trim();
  const articles = version.articles;
  const n = nombreArticles(articles);
  const groupes = grouperParPiece(articles, projet.plan ?? (projet.type ? planLogement(projet.type) : []));

  const { html, texte } = composerRecap({ prenom, lienFiche, lien3d, type: projet.type, surface: projet.surface, nbArticles: n, groupes });

  const sujet = 'Votre projet Meubles&moi : récapitulatif';
  const expediteur = process.env.EMAIL_RECAP_FROM || process.env.EMAIL_FROM || 'Meubles&moi <contact@meubles-et-moi.fr>';
  const repondreA = (process.env.NOTIFICATION_EMAILS || process.env.NOTIFICATION_EMAIL || 'r.ortega@meubles-et-moi.fr')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)[0];

  try {
    let ok = false;
    // Brevo d'abord (domaine meubles-et-moi.fr authentifié), Resend en secours
    if (cleBrevo) {
      const m = /^(.*?)\s*<([^>]+)>$/.exec(expediteur);
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': cleBrevo, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: m ? { name: m[1] || 'Meubles&moi', email: m[2] } : { name: 'Meubles&moi', email: expediteur },
          to: [{ email }],
          replyTo: { email: repondreA },
          subject: sujet,
          htmlContent: html,
          textContent: texte,
        }),
      });
      ok = r.ok;
      if (!ok) console.error('[recap] Brevo', r.status, await r.text().catch(() => ''));
    }
    if (!ok && cleResend) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cleResend}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: expediteur, to: [email], reply_to: repondreA, subject: sujet, html, text: texte }),
      });
      ok = r.ok;
      if (!ok) console.error('[recap] Resend', r.status, await r.text().catch(() => ''));
    }
    if (!ok) fichesDejaEnvoyees.delete(id);
    return NextResponse.json({ envoye: ok }, { status: ok ? 200 : 502 });
  } catch (e) {
    fichesDejaEnvoyees.delete(id);
    console.error('[recap] envoi impossible', e);
    return NextResponse.json({ envoye: false }, { status: 502 });
  }
}
