import type { Metadata } from 'next';
import Link from 'next/link';
import { PageLegale, SectionLegale } from '@/components/PageLegale';
import { GererCookiesLien } from '@/components/ConsentementCookies';

// « Importer mon plan » (configurateur) : actif sauf si NEXT_PUBLIC_IMPORT_PLAN vaut « non »
const IMPORT_PLAN = process.env.NEXT_PUBLIC_IMPORT_PLAN !== 'non';

export const metadata: Metadata = {
  title: 'Politique de confidentialité',
  description:
    'Données collectées par le site Meubles&moi (formulaire d’estimation, mesure d’audience, pixel Meta), leur utilisation et vos droits.',
  alternates: { canonical: 'https://www.meubles-et-moi.fr/politique-de-confidentialite' },
};

const lienClass = 'text-[#C55D45] font-semibold hover:text-[#063B39] transition-colors';

// Rédigée à partir du comportement réel du code (components/QuoteModal.tsx, lib/supabase.ts,
// lib/attribution.ts, components/ConsentementCookies.tsx, app/layout.tsx). À mettre à jour à chaque
// nouvel outil, champ de formulaire ou service tiers.
export default function PolitiqueConfidentialitePage() {
  return (
    <PageLegale
      titre="Politique de confidentialité"
      intro="Ce que le site collecte, pourquoi, avec qui c’est partagé, et comment exercer vos droits."
    >
      <SectionLegale titre="Responsable du traitement">
        <p>
          Maxence Aucourt, entrepreneur individuel (EI), nom commercial Meubles&amp;moi, SIREN 944 056 746, 4 rue des Écoles,
          69540 Irigny.
        </p>
        <p>
          Contact pour toute question sur vos données :{' '}
          <a href="mailto:r.ortega@meubles-et-moi.fr" className={lienClass}>
            r.ortega@meubles-et-moi.fr
          </a>
          .
        </p>
      </SectionLegale>

      <SectionLegale titre="1. Le formulaire d’estimation">
        <p>Quand vous demandez une estimation, nous recevons :</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>votre projet : type de bien, surface, équipements déjà présents, ambiance souhaitée, liste des meubles souhaités et leurs options ;</li>
          <li>vos coordonnées : prénom, téléphone et e-mail (obligatoires), quartier ou ville ;</li>
          <li>la réponse facultative à « Comment nous avez-vous connus ? » ;</li>
          <li>
            la provenance de votre visite (voir la section 3) et, si vous êtes arrivé par un lien pré-rempli, les
            informations contenues dans ce lien (type de bien, surface, code postal, loyers, prénom, source).
          </li>
        </ul>
        <p>
          <strong>Utilisation :</strong> répondre à votre demande et vous envoyer un devis. Ces données ne sont ni vendues
          ni utilisées pour de la prospection sans rapport avec votre demande.
        </p>
        <p>
          <strong>Destinataires :</strong> la demande est transmise par e-mail aux deux fondateurs, Raphaël Ortega et
          Maxence Aucourt, via Formspree (formspree.io), un service américain. Elle n’est pas enregistrée dans une base de
          données du site. Une copie technique reste dans le stockage local de votre navigateur.
        </p>
        <p>
          <strong>Durée de conservation :</strong>
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>demandes de devis non suivies d’une commande : 3 ans après le dernier contact ;</li>
          <li>données clients et factures : 10 ans (obligations comptables).</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="2. Mesure d’audience et performance">
        <p>
          Le site utilise <strong>Vercel Web Analytics</strong> pour compter les pages vues de façon agrégée, et{' '}
          <strong>Vercel Speed Insights</strong> pour mesurer la vitesse d’affichage. Ces outils ne déposent pas de cookie
          et ne servent pas à la publicité. Ils restent actifs sans votre consentement.
        </p>
      </SectionLegale>

      <SectionLegale titre="3. Provenance des visites">
        <p>
          Pour savoir comment vous nous avez trouvés, le site mémorise dans votre navigateur (stockage local, pas de
          cookie) : la source de la visite (par exemple Google, LinkedIn, Instagram ou accès direct), le nom du site
          précédent, la première page vue, les éventuels paramètres de campagne (utm) et la date.
        </p>
        <p>
          La première provenance est conservée 90 jours, celle de la visite en cours jusqu’à la fermeture de l’onglet. Ces
          informations ne quittent votre navigateur que si vous envoyez une demande d’estimation : elles sont alors jointes
          à votre demande. Elles ne servent pas à la publicité.
        </p>
        <p>
          La liste de meubles que vous composez dans « Estimer mon projet » est aussi gardée dans votre navigateur, pour
          ne pas la perdre si vous fermez la fenêtre. Elle n’est envoyée qu’avec votre demande, et elle est effacée de
          votre navigateur une fois la demande envoyée.
        </p>
        {IMPORT_PLAN && <p>
          <strong>Plan de votre logement :</strong> si vous utilisez « Importer mon plan », le fichier (image ou PDF) est
          envoyé, par l’intermédiaire de notre hébergeur Vercel, à Anthropic, société américaine qui fournit le modèle d’intelligence artificielle Claude, dont le service d’analyse lit le plan pour en déduire les pièces et
          leurs dimensions approximatives. Le fichier n’est pas conservé par Meubles&amp;moi et n’est pas joint à votre
          demande. Seule la liste des pièces reproduites (noms et dimensions approximatives) est gardée dans votre navigateur,
          puis envoyée avec votre demande si vous la validez. Évitez d’importer un plan qui comporte votre nom ou votre adresse.
        </p>}
        <p>
          <strong>Photos d’inspiration :</strong> si vous ajoutez une photo à un meuble de votre projet, elle est réduite
          dans votre navigateur puis enregistrée chez notre hébergeur Vercel (stockage Vercel Blob, situé à Paris). Elle
          reçoit une adresse web longue et impossible à deviner, qui figure dans votre demande et dans le lien de partage
          de votre projet : toute personne qui possède cette adresse peut voir la photo. N’envoyez pas de photo où
          apparaissent des personnes ou des informations personnelles. Chaque photo est supprimée automatiquement un an
          après son envoi, et vous pouvez nous demander de la supprimer plus tôt, à tout moment (section 7, « Vos droits »).
        </p>
        <p>
          <strong>Fiche projet :</strong> quand vous envoyez votre demande ou que vous partagez votre projet, la liste de vos
          meubles (avec vos choix, vos précisions et vos photos d’inspiration) est enregistrée au même endroit sous forme
          de fiche, à une adresse impossible à deviner : toute personne qui possède ce lien peut la consulter. Elle
          contient le prénom indiqué pour la version du projet, mais ni votre nom, ni votre téléphone, ni votre e-mail.
          Elle est supprimée automatiquement un an après sa création, ou plus tôt sur simple demande.
        </p>
        <p>
          <strong>Brouillon :</strong> votre projet en cours (meubles, plan, surface, ambiance) est enregistré dans votre
          navigateur, sur votre appareil uniquement, pour que vous le retrouviez en revenant sur le site. Vos coordonnées n’y
          sont pas gardées. Le bouton « Recommencer » l’efface.
        </p>
      </SectionLegale>

      <SectionLegale titre="4. Pixel Meta (publicité)">
        <p>
          Avec votre accord seulement, le site charge le pixel Meta (identifiant 2203263483553018), l’outil de mesure de
          Meta Platforms (Facebook, Instagram). Il enregistre les pages vues et l’envoi d’une demande d’estimation, pour
          mesurer l’efficacité de nos publicités sur Facebook et Instagram. Meta peut déposer ses propres cookies et
          transférer des données hors de l’Union européenne.
        </p>
        <p>
          Si vous refusez, le pixel n’est pas chargé. Votre choix est conservé 6 mois dans votre navigateur, et vous pouvez
          le modifier à tout moment avec le lien « Gérer les cookies » en bas de chaque page, ou ici :{' '}
          <GererCookiesLien className={lienClass} />.
        </p>
      </SectionLegale>

      <SectionLegale titre="5. Autres éléments techniques">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            Les polices de caractères sont chargées depuis Google Fonts : votre navigateur contacte alors les serveurs de
            Google, qui reçoivent votre adresse IP.
          </li>
          <li>
            Le site mémorise pendant la visite que la fenêtre « Et si on estimait votre projet ? » a déjà été affichée, pour
            ne pas la montrer deux fois.
          </li>
          <li>Le site est hébergé par Vercel Inc., aux États-Unis (voir les <Link href="/mentions-legales" className={lienClass}>mentions légales</Link>).</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="6. Transferts hors de l’Union européenne">
        <p>Certaines données sont traitées par des prestataires établis aux États-Unis, donc hors de l’Union européenne :</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Formspree, qui achemine les demandes d’estimation (section 1) ;</li>
          <li>Vercel Inc., qui héberge le site, conserve les photos d’inspiration que vous ajoutez (section 3) et fournit la mesure d’audience et de performance (section 2) ;</li>
          {IMPORT_PLAN && <li>Anthropic, uniquement si vous importez le plan de votre logement (section 3) ;</li>}
          <li>Meta Platforms, uniquement si vous acceptez le pixel Meta (section 4) ;</li>
          <li>Google, pour le chargement des polices de caractères (section 5).</li>
        </ul>
      </SectionLegale>

      <SectionLegale titre="7. Vos droits">
        <p>
          Vous pouvez demander à accéder à vos données, les rectifier, les effacer ou vous opposer à leur utilisation. Écrivez
          à{' '}
          <a href="mailto:r.ortega@meubles-et-moi.fr" className={lienClass}>
            r.ortega@meubles-et-moi.fr
          </a>
          . Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (cnil.fr).
        </p>
      </SectionLegale>
    </PageLegale>
  );
}
