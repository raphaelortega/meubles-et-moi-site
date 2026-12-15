// Mise en page de l'e-mail récapitulatif envoyé au client après sa demande de devis
// (app/api/recap/route.ts) : version HTML aux couleurs du site et version texte.

import { resumeOptions } from './projet';
import type { GroupePiece } from './fiche';
import { MEUBLE_PAR_ID } from '@/data/catalogue';

const echapper = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const VERT = '#063B39';
const TERRACOTTA = '#C55D45';
const FOND = '#FAF8F5';

export interface DonneesRecap {
  prenom: string;
  lienFiche: string;
  lien3d: string;
  type?: string;
  surface: number;
  nbArticles: number;
  groupes: GroupePiece[];
}

export function composerRecap({ prenom, lienFiche, lien3d, type, surface, nbArticles: n, groupes }: DonneesRecap): { html: string; texte: string } {
  const bouton = (href: string, texte: string, couleur: string) =>
    `<a href="${echapper(href)}" style="display:inline-block;background:${couleur};color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:999px;margin:4px 4px;">${texte}</a>`;

  const tableaux = groupes
    .map(
      (g) => `
      <tr><td style="padding:18px 0 6px;">
        <div style="background:${VERT};color:#ffffff;font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;padding:8px 14px;border-radius:12px 12px 0 0;">${echapper(g.nom)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e2da;border-top:none;border-radius:0 0 12px 12px;border-collapse:separate;">
          ${g.articles
            .map((a, k) => {
              const nom = MEUBLE_PAR_ID[a.meubleId]?.nom ?? a.meubleId;
              const opts = resumeOptions(a);
              const photos = (a.photos ?? [])
                .filter((u) => /^https:\/\//.test(u))
                .map(
                  (u) =>
                    `<a href="${echapper(u)}"><img src="${echapper(u)}" width="64" height="64" alt="Photo d’inspiration" style="width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #e7e2da;margin:6px 6px 0 0;"></a>`
                )
                .join('');
              return `<tr><td style="padding:10px 14px;${k ? 'border-top:1px solid #f0ece5;' : ''}font-size:14px;color:${VERT};">
                <strong>${echapper(nom)}</strong> <span style="color:${TERRACOTTA};font-weight:700;">×${a.quantite}</span>
                ${opts ? `<div style="color:#5b6f6d;font-size:13px;margin-top:2px;">${echapper(opts)}</div>` : ''}
                ${a.precisions.trim() ? `<div style="color:#5b6f6d;font-size:13px;font-style:italic;margin-top:2px;">« ${echapper(a.precisions.trim())} »</div>` : ''}
                ${photos ? `<div>${photos}</div>` : ''}
              </td></tr>`;
            })
            .join('')}
        </table>
      </td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${FOND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${VERT};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FOND};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:24px;border:1px solid #e7e2da;">
  <tr><td style="background:${VERT};border-radius:24px 24px 0 0;padding:26px 28px;color:#ffffff;">
    <div style="font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#f3c9bd;">Récapitulatif de votre projet</div>
    <div style="font-size:22px;font-weight:800;margin-top:6px;">Meubles&amp;moi</div>
  </td></tr>
  <tr><td style="padding:26px 28px 8px;font-size:15px;line-height:1.6;">
    <p style="margin:0 0 12px;">Bonjour${prenom ? ` ${echapper(prenom)}` : ''},</p>
    <p style="margin:0 0 12px;">Merci pour votre demande, nous l’avons bien reçue. Votre devis arrive par e-mail sous 24 h.</p>
    <p style="margin:0 0 12px;">Voici le récapitulatif de votre projet${type ? ` (${echapper(type)}, ${surface} m²` : ` (${surface} m²`}, ${n} article${n > 1 ? 's' : ''}). Gardez cet e-mail : il vous permet de retrouver votre projet à tout moment, et de rouvrir votre simulation 3D pour la modifier.</p>
  </td></tr>
  <tr><td align="center" style="padding:6px 20px 10px;">
    ${bouton(lien3d, 'Ouvrir et modifier ma simulation 3D', TERRACOTTA)}
    ${bouton(lienFiche, 'Voir ma fiche projet', VERT)}
  </td></tr>
  <tr><td style="padding:0 28px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${tableaux || `<tr><td style="padding:12px 0;font-size:14px;">Aucun meuble sélectionné : nous en parlerons ensemble.</td></tr>`}</table>
  </td></tr>
  <tr><td style="padding:18px 28px 26px;font-size:13px;line-height:1.6;color:#5b6f6d;">
    Vous souhaitez changer quelque chose ? Ouvrez votre simulation 3D, faites vos modifications puis renvoyez votre demande depuis le site, ou répondez simplement à cet e-mail.
  </td></tr>
  <tr><td style="background:${FOND};border-radius:0 0 24px 24px;padding:16px 28px;font-size:11px;line-height:1.5;color:#7c8b89;text-align:center;">
    Vous recevez cet e-mail car vous avez fait une demande de devis sur meubles-et-moi.fr.<br>
    La fiche projet est supprimée automatiquement un an après sa création.
  </td></tr>
</table></td></tr></table></body></html>`;

  const texte = [
    `Bonjour${prenom ? ` ${prenom}` : ''},`,
    '',
    'Merci pour votre demande, nous l’avons bien reçue. Votre devis arrive par e-mail sous 24 h.',
    '',
    `Votre fiche projet : ${lienFiche}`,
    `Votre simulation 3D (à rouvrir et modifier) : ${lien3d}`,
    '',
    ...groupes.flatMap((g) => [
      g.nom.toUpperCase(),
      ...g.articles.map((a) => {
        const opts = resumeOptions(a);
        return `• ${MEUBLE_PAR_ID[a.meubleId]?.nom ?? a.meubleId} ×${a.quantite}${opts ? ` — ${opts}` : ''}${a.precisions.trim() ? ` — « ${a.precisions.trim()} »` : ''}`;
      }),
      '',
    ]),
    'Meubles&moi',
  ].join('\n');

  return { html, texte };
}
