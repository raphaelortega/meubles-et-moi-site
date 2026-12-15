'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ArrowRight,
  ArrowLeft,
  Sofa,
  Phone,
  PhoneCall,
  Monitor,
  Save,
  RotateCcw,
} from 'lucide-react';
import { submitLead } from '@/lib/supabase';
import { getAttributionSummary } from '@/lib/attribution';
import { LeadFormData } from '@/types';
import { ComposerProjet } from '@/components/composer/ComposerProjet';
import { ArticleProjet, Piece3D, planLogement } from '@/lib/plan3d';
import { decrirePlan, relirePlan } from '@/lib/planImporte';
import { formaterListe, nettoyerListe, nombreArticles } from '@/lib/projet';
import { codeDuProjet, lienDuCode, lienFicheOuProjet, ProjetPartage, VersionProjet } from '@/lib/partage';

// Liste de meubles en cours, gardée dans le navigateur du visiteur pour ne pas la perdre en fermant la fenêtre
const CLE_PROJET = 'mm_projet_meubles';
const CLE_PLAN = 'mm_plan_importe';
const CLE_VERSIONS = 'mm_versions_projet';
/** Brouillon du reste de la demande : surface, ambiance, équipements, étape (jamais les coordonnées) */
const CLE_BROUILLON = 'mm_brouillon_devis';
const ETAPES = ['Logement', 'Meubles', 'Coordonnées'] as const;

// Correspondance surface → type de logement (aucun prix : aucun tarif n'est validé par les fondateurs)
export interface TrancheLogement {
  surfaceRange: string;
  typeLabel: string;
}

export const TRANCHES_LOGEMENT: TrancheLogement[] = [
  { surfaceRange: '15–20 m²', typeLabel: 'Studio' },
  { surfaceRange: '20–30 m²', typeLabel: 'Studio / T1' },
  { surfaceRange: '30–40 m²', typeLabel: 'T1 bis / petit T2' },
  { surfaceRange: '40–50 m²', typeLabel: 'T2' },
  { surfaceRange: '50–65 m²', typeLabel: 'T2 bis / T3' },
  { surfaceRange: '65–80 m²', typeLabel: 'T3 / T3 bis' },
  { surfaceRange: '80–100 m²', typeLabel: 'T4' },
  { surfaceRange: '100–120 m²', typeLabel: 'T4 bis / T5' },
];

export const getTrancheLogement = (m2: number): TrancheLogement => {
  if (m2 < 20) return TRANCHES_LOGEMENT[0];
  if (m2 < 30) return TRANCHES_LOGEMENT[1];
  if (m2 < 40) return TRANCHES_LOGEMENT[2];
  if (m2 < 50) return TRANCHES_LOGEMENT[3];
  if (m2 < 65) return TRANCHES_LOGEMENT[4];
  if (m2 < 80) return TRANCHES_LOGEMENT[5];
  if (m2 < 100) return TRANCHES_LOGEMENT[6];
  return TRANCHES_LOGEMENT[7];
};

// Type de bien et surface sont indépendants : un T2 peut faire 15 m² comme 100 m²
const PROPERTY_OPTIONS = [
  { label: 'Studio', value: 'Studio' },
  { label: 'T1', value: 'T1' },
  { label: 'T2', value: 'T2' },
  { label: 'T3', value: 'T3' },
  { label: 'T4', value: 'T4' },
  { label: 'T5 et plus', value: 'T5' },
];

/** Type de bien relu (brouillon, lien de partage, anciens libellés « T2 bis / T3 »…), sinon déduit de la surface */
export const normaliserType = (type: unknown, surface: number): string => {
  if (typeof type === 'string') {
    if (PROPERTY_OPTIONS.some((o) => o.value === type)) return type;
    const anciens: Record<string, string> = {
      'Studio / T1': 'T1', 'T1 bis / petit T2': 'T2', 'T2 bis / T3': 'T3', 'T3 / T3 bis': 'T3', 'T4 bis / T5': 'T5',
    };
    if (anciens[type]) return anciens[type];
  }
  return normaliserType(getTrancheLogement(surface).typeLabel, 0);
};

const AMBIANCE_SUGGESTIONS = [
  'Vintage chaleureux & bois chiné',
  'Scandinave épuré & lin naturel',
  'Contemporain chic & laiton',
  'Esprit atelier / industriel rétro',
  'Bohème chic & rotin',
];

// 1. ENDPOINTS D'ENVOI FORMSPREE CONNECTÉS (Notification simultanée des deux associés)
const envEndpoints = process.env.NEXT_PUBLIC_FORMSPREE_URLS
  ? process.env.NEXT_PUBLIC_FORMSPREE_URLS.split(',').map((u) => u.trim()).filter(Boolean)
  : null;

export const FORMSPREE_ENDPOINTS: string[] = envEndpoints && envEndpoints.length > 0
  ? envEndpoints
  : [
      'https://formspree.io/f/xwlpkbqg', // r.ortega@meubles-et-moi.fr
      'https://formspree.io/f/mwlpkbwj', // associé (m.aucourt@meubles-et-moi.fr)
    ];

export const FORMSPREE_ENDPOINT = FORMSPREE_ENDPOINTS[0];

// Réponses proposées à « Comment nous avez-vous connus ? » (champ facultatif)
const CONNU_PAR_OPTIONS = ['Google', 'Instagram', 'LinkedIn', 'Bouche-à-oreille', 'Agence ou partenaire immobilier', 'Autre'];

export interface SimulatorData {
  type?: string;
  surface?: number;
  cp?: string;
  loyerNu?: string | number;
  loyerMeuble?: string | number;
  utmSource?: string;
  prenom?: string;
}

export const mapSimulatorType = (type?: string): string => {
  if (!type) return 'T2';
  const t = type.trim().toUpperCase();
  if (t === 'STUDIO') return 'Studio';
  if (['T1', 'T2', 'T3', 'T4'].includes(t)) return t;
  if (t === 'T5' || t === 'T6') return 'T5';
  return 'T2';
};

interface QuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSurface?: number;
  defaultType?: string;
  simulatorData?: SimulatorData | null;
  /** Projet reçu par un lien de partage : il s'ouvre à l'étape des meubles */
  projetPartage?: ProjetPartage | null;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  isOpen,
  onClose,
  defaultSurface = 42,
  defaultType = 'T2',
  simulatorData = null,
  projetPartage = null,
}) => {
  const [surface, setSurface] = useState<number>(defaultSurface);
  const [propertyType, setPropertyType] = useState<string>(defaultType);
  const [ambianceDescription, setAmbianceDescription] = useState<string>('');
  
  const [formData, setFormData] = useState({
    prenom: '',
    nom: '',
    email: '',
    telephone: '',
    ville: 'Lyon',
    connu_par: '',
    date_souhaitee: 'Dans le mois',
    hasEquipments: false,
    equipmentsDetails: '',
    message: '',
  });

  const [etape, setEtape] = useState<1 | 2 | 3>(1);
  const [articles, setArticles] = useState<ArticleProjet[]>([]);
  const [planImporte, setPlanImporte] = useState<Piece3D[] | null>(null);
  /** Versions partagées du projet en cours (liens créés avec « Partager ») */
  const [versions, setVersions] = useState<VersionProjet[]>([]);
  /** Le brouillon a été relu : l'enregistrement peut commencer (sinon il écraserait le brouillon par un projet vide) */
  const [projetCharge, setProjetCharge] = useState(false);
  /** Surface relue dans le brouillon : la surface par défaut ne doit pas la remplacer */
  const surfaceBrouillon = useRef<number | null>(null);
  const typeBrouillon = useRef<string | null>(null);

  useEffect(() => {
    try {
      const brut = window.localStorage.getItem(CLE_PROJET);
      if (brut) {
        setArticles(nettoyerListe(JSON.parse(brut)));
      }
      const plan = window.localStorage.getItem(CLE_PLAN);
      if (plan) setPlanImporte(relirePlan(JSON.parse(plan)));
      const vs = window.localStorage.getItem(CLE_VERSIONS);
      if (vs) setVersions(JSON.parse(vs));
      const b = JSON.parse(window.localStorage.getItem(CLE_BROUILLON) ?? 'null') as Record<string, unknown> | null;
      if (b && typeof b === 'object') {
        if (typeof b.surface === 'number' && b.surface >= 10 && b.surface <= 300) {
          surfaceBrouillon.current = b.surface;
          setSurface(b.surface);
        }
        if (typeof b.ambiance === 'string') setAmbianceDescription(b.ambiance.slice(0, 2000));
        if (typeof b.hasEquipments === 'boolean' || typeof b.equipmentsDetails === 'string') {
          setFormData((f) => ({
            ...f,
            hasEquipments: b.hasEquipments === true,
            equipmentsDetails: typeof b.equipmentsDetails === 'string' ? b.equipmentsDetails.slice(0, 2000) : '',
          }));
        }
        const typeLu = normaliserType(b.type, typeof b.surface === 'number' ? b.surface : defaultSurface);
        typeBrouillon.current = typeLu;
        setPropertyType(typeLu);
        if (b.etape === 2 || b.etape === 3) setEtape(b.etape);
      }
    } catch {
      // stockage indisponible : la liste vaut pour la visite en cours
    }
    setProjetCharge(true);
  }, []);

  useEffect(() => {
    if (!projetCharge) return;
    try {
      window.localStorage.setItem(CLE_PROJET, JSON.stringify(articles));
      if (planImporte) window.localStorage.setItem(CLE_PLAN, JSON.stringify(planImporte));
      else window.localStorage.removeItem(CLE_PLAN);
      window.localStorage.setItem(CLE_VERSIONS, JSON.stringify(versions));
      window.localStorage.setItem(
        CLE_BROUILLON,
        JSON.stringify({
          surface,
          type: propertyType,
          ambiance: ambianceDescription,
          hasEquipments: formData.hasEquipments,
          equipmentsDetails: formData.equipmentsDetails,
          etape,
          date: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }
  }, [projetCharge, articles, planImporte, versions, surface, propertyType, ambianceDescription, formData.hasEquipments, formData.equipmentsDetails, etape]);

  /** Efface le brouillon (meubles, plan, versions, ambiance, équipements) et repart de l'étape 1 */
  const recommencer = () => {
    if (!window.confirm('Effacer votre projet en cours (meubles, plan et ambiance) et recommencer à zéro ?')) return;
    setArticles([]);
    setPlanImporte(null);
    setVersions([]);
    setAmbianceDescription('');
    setFormData((f) => ({ ...f, hasEquipments: false, equipmentsDetails: '' }));
    setEtape(1);
  };

  // projet ouvert depuis un lien de partage : il remplace le projet en cours, à sa dernière version
  useEffect(() => {
    if (!projetPartage) return;
    const derniere = projetPartage.versions[projetPartage.versions.length - 1];
    setSurface(projetPartage.surface);
    setPropertyType(normaliserType(projetPartage.type, projetPartage.surface));
    setPlanImporte(projetPartage.plan);
    setArticles(derniere.articles);
    setVersions(projetPartage.versions);
    setEtape(2);
  }, [projetPartage]);

  const creerLien = async (auteur: string, note: string) => {
    const n = (versions[versions.length - 1]?.n ?? 0) + 1;
    const suite = [...versions, { n, auteur, date: new Date().toISOString(), note: note || undefined, articles }];
    const code = await codeDuProjet({ surface, type: propertyType, plan: planImporte, versions: suite });
    const { lien } = await lienFicheOuProjet(code);
    setVersions(suite);
    return lien;
  };

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  /** Liens du projet envoyé avec la demande, montrés sur l'écran de confirmation */
  const [projetEnvoye, setProjetEnvoye] = useState<{ fiche: string; simulation: string } | null>(null);
  /** E-mail récapitulatif au client : en cours d'envoi, envoyé, ou indisponible (null) */
  const [recap, setRecap] = useState<'envoi' | 'envoye' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const leadTrackedRef = useRef(false);

  // Déclenchement garanti de l'événement Lead après confirmation d'envoi
  useEffect(() => {
    if (success) {
      if (!leadTrackedRef.current) {
        leadTrackedRef.current = true;
        if (typeof window !== 'undefined' && window.fbq) {
          window.fbq('track', 'Lead');
        }
      }
    } else {
      leadTrackedRef.current = false;
    }
  }, [success]);

  const piecesPlan = React.useMemo(() => planImporte ?? planLogement(propertyType), [planImporte, propertyType]);
  const totalArticles = nombreArticles(articles);

  useEffect(() => {
    if (simulatorData) {
      if (simulatorData.surface && !isNaN(Number(simulatorData.surface))) {
        setSurface(Number(simulatorData.surface));
      }
      if (simulatorData.type) {
        setPropertyType(mapSimulatorType(simulatorData.type));
      }

      setFormData((prev) => ({
        ...prev,
        ville: simulatorData.cp ? simulatorData.cp : prev.ville,
        prenom: simulatorData.prenom ? simulatorData.prenom : prev.prenom,
      }));
    } else {
      if (defaultSurface && surfaceBrouillon.current === null) setSurface(defaultSurface);
      if (defaultType && typeBrouillon.current === null) setPropertyType(normaliserType(defaultType, defaultSurface));
    }
  }, [simulatorData, defaultSurface, defaultType]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const handleSelectPropertyType = (typeVal: string) => setPropertyType(typeVal);

  const handleAddAmbianceTag = (tag: string) => {
    setAmbianceDescription((prev) => {
      if (!prev.trim()) return tag;
      if (prev.includes(tag)) return prev;
      return `${prev.trim()}, ${tag.toLowerCase()}`;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    if (!formData.prenom || !formData.telephone || !formData.email) {
      setErrorMessage('Merci de renseigner votre prénom, téléphone et email.');
      setLoading(false);
      return;
    }

    // lien vers la simulation 3D, joint à la demande (version suivante, au nom du client),
    // et fiche projet (tableau + photos) à une adresse courte pour l'e-mail
    let lienProjet = '';
    let lienFiche = '';
    let idFiche = '';
    let versionsEnvoyees: VersionProjet[] | null = null;
    if (articles.length) {
      try {
        const n = (versions[versions.length - 1]?.n ?? 0) + 1;
        versionsEnvoyees = [...versions, { n, auteur: formData.prenom.trim(), date: new Date().toISOString(), note: 'Version envoyée avec la demande de devis', articles }];
        const code = await codeDuProjet({ surface, type: propertyType, plan: planImporte, versions: versionsEnvoyees });
        lienProjet = lienDuCode(window.location.origin, code);
        const resultat = await lienFicheOuProjet(code);
        if (resultat.fiche) {
          lienFiche = resultat.lien;
          idFiche = resultat.id ?? '';
        }
      } catch {
        // le devis part sans le lien
      }
    }

    // 2. PAYLOAD COMPLET À ENVOYER (en POST JSON)
    const payload = {
      type_bien: propertyType,
      surface_m2: `${surface} m²`,
      equipement_existant_coche: formData.hasEquipments ? 'oui' : 'non',
      equipement_existant_detail: formData.hasEquipments
        ? (formData.equipmentsDetails.trim() || 'Non précisé')
        : 'Aucun',
      ambiance_souhaitee: ambianceDescription.trim() || 'Non renseignée',
      prenom: formData.prenom.trim(),
      telephone: formData.telephone.trim(),
      email: formData.email.trim(),
      quartier_ville: formData.ville.trim() || 'Lyon',
      connu_par: formData.connu_par || 'Non renseigné',
      liste_meubles:
        (lienFiche ? `📋 FICHE PROJET (tableau des meubles, photos et simulation 3D) :\n${lienFiche}\n\n` : '') +
        (planImporte ? `PLAN ENVOYÉ PAR LE CLIENT (reproduction approximative) : ${decrirePlan(planImporte)}\n\n` : '') +
        formaterListe(articles, piecesPlan, Boolean(lienFiche)) +
        (!lienFiche && lienProjet ? `\n\n⚠️ Fiche projet indisponible : photos et simulation 3D ci-dessous.\n🔗 SIMULATION 3D (ouvrir le lien pour voir et modifier le projet) :\n${lienProjet}` : ''),
      nombre_articles: totalArticles,
    };

    const attribution = getAttributionSummary();
    const provenanceSection = `\n\n🧭 PROVENANCE DU CONTACT
• Arrivé via        : ${attribution.provenance}${attribution.premiere_visite ? `\n• Première visite   : ${attribution.premiere_visite}` : ''}
• Site précédent    : ${attribution.site_precedent}
• Page d'arrivée    : ${attribution.page_arrivee}${attribution.campagne ? `\n• Campagne (UTM)    : ${attribution.campagne}` : ''}`;

    const nomComplet = `${payload.prenom} ${formData.nom?.trim() || ''}`.trim();
    const dateSouhaitee = formData.date_souhaitee || 'Dans le mois';

    const hasSimulatorData = Boolean(
      simulatorData &&
        (simulatorData.loyerNu ||
          simulatorData.loyerMeuble ||
          simulatorData.cp ||
          simulatorData.utmSource)
    );

    const simulatorSection = hasSimulatorData
      ? `\n\n📊 DONNÉES PRÉ-REMPLIES PAR LE LIEN (LMNP)
• Code postal renseigné : ${simulatorData?.cp || payload.quartier_ville}
• Loyer estimé en nu    : ${simulatorData?.loyerNu ? `${simulatorData.loyerNu} € / mois` : 'Non renseigné'}
• Loyer estimé en meublé: ${simulatorData?.loyerMeuble ? `${simulatorData.loyerMeuble} € / mois` : 'Non renseigné'}
• Source de provenance  : ${simulatorData?.utmSource || 'lien pré-rempli'}`
      : '';

    // Synthèse soignée et chaleureuse pour le corps de l'e-mail Formspree
    const messageBriefing = `🌿 NOUVELLE ESTIMATION DE PROJET — MEUBLES&MOI LYON
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

👤 PROSPECT
• Nom complet      : ${nomComplet}
• Téléphone direct : ${payload.telephone}
• Adresse e-mail   : ${payload.email}
• Ville / Quartier : ${payload.quartier_ville}
• Nous a connus via : ${payload.connu_par}

🏡 PROJET D'AMÉNAGEMENT
• Typologie        : ${payload.type_bien}
• Surface exacte   : ${payload.surface_m2}
• Date souhaitée   : ${dateSouhaitee}

✨ AMBIANCE RECHERCHÉE
${payload.ambiance_souhaitee}

🛋️ MEUBLES SOUHAITÉS (${payload.nombre_articles} article${payload.nombre_articles > 1 ? 's' : ''}, plan ${payload.type_bien})
${payload.liste_meubles}

🍳 ÉQUIPEMENTS DÉJÀ EN PLACE (À DÉDUIRE DU DEVIS)
${payload.equipement_existant_detail}${simulatorSection}${provenanceSection}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💡 Action recommandée : Recontacter ${payload.prenom} au ${payload.telephone} sous 24 h.
Meubles&moi • Mobilier durable & sélection soignée`;

    try {
      const requestHeaders = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };

      const requestBody = JSON.stringify({
        _subject: `🌿 Meubles&moi • Nouveau devis : ${nomComplet} — ${payload.type_bien} (${payload.surface_m2})${hasSimulatorData ? ' [Lien pré-rempli]' : ''}`,
        _replyto: payload.email,
        message: messageBriefing,
        "👤 Prospect": nomComplet,
        "📞 Téléphone": payload.telephone,
        "✉️ E-mail": payload.email,
        "📍 Secteur": payload.quartier_ville,
        "📣 Comment nous avez-vous connus": payload.connu_par,
        "🏡 Type de bien": payload.type_bien,
        "📐 Surface": payload.surface_m2,
        "✨ Ambiance souhaitée": payload.ambiance_souhaitee,
        "🛋️ Meubles souhaités": payload.liste_meubles,
        "🛋️ Nombre d'articles": payload.nombre_articles,
        "🍳 Équipements en place": payload.equipement_existant_detail,
        "📅 Date souhaitée": dateSouhaitee,
        "🧭 Provenance": attribution.provenance,
        ...(attribution.premiere_visite ? { "🧭 Première visite": attribution.premiere_visite } : {}),
        ...(hasSimulatorData
          ? {
              "📊 Loyer nu estimé": simulatorData?.loyerNu ? `${simulatorData.loyerNu} € / mois` : 'Non renseigné',
              "📊 Loyer meublé estimé": simulatorData?.loyerMeuble ? `${simulatorData.loyerMeuble} € / mois` : 'Non renseigné',
              "🏷️ Source": simulatorData?.utmSource || 'lien pré-rempli',
              code_postal: simulatorData?.cp || '',
              loyer_nu: simulatorData?.loyerNu || '',
              loyer_meuble: simulatorData?.loyerMeuble || '',
              utm_source: simulatorData?.utmSource || 'lien pré-rempli',
            }
          : {}),
        // Variables pour template HTML Formspree
        prenom: payload.prenom,
        nom: formData.nom?.trim() || '',
        telephone: payload.telephone,
        email: payload.email,
        ville: payload.quartier_ville,
        quartier_ville: payload.quartier_ville,
        connu_par: payload.connu_par,
        type_bien: payload.type_bien,
        surface_m2: payload.surface_m2,
        ambiance_souhaitee: payload.ambiance_souhaitee,
        equipement_existant_detail: payload.equipement_existant_detail,
        liste_meubles: payload.liste_meubles,
        nombre_articles: payload.nombre_articles,
        date_souhaitee: dateSouhaitee,
        provenance: attribution.provenance,
        provenance_premiere_visite: attribution.premiere_visite,
        provenance_site_precedent: attribution.site_precedent,
        provenance_page_arrivee: attribution.page_arrivee,
        provenance_campagne: attribution.campagne,
      });

      // Envoi simultané aux deux associés via leurs endpoints Formspree respectifs
      const responses = await Promise.allSettled(
        FORMSPREE_ENDPOINTS.map((endpoint) =>
          fetch(endpoint, {
            method: 'POST',
            headers: requestHeaders,
            body: requestBody,
          })
        )
      );

      const hasSuccess = responses.some(
        (res) => res.status === 'fulfilled' && res.value.ok
      );

      if (hasSuccess) {
        // le projet reste enregistré sur l'appareil (brouillon), avec la version envoyée dans son
        // historique : le client peut le rouvrir, le modifier et nous le renvoyer
        if (versionsEnvoyees) setVersions(versionsEnvoyees);
        setProjetEnvoye({ fiche: lienFiche, simulation: lienProjet });
        setRecap(idFiche ? 'envoi' : null);
        setSuccess(true);
        setEtape(1);
        if (idFiche) {
          fetch('/api/recap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: idFiche, email: payload.email }),
          })
            .then((r) => setRecap(r.ok ? 'envoye' : null))
            .catch(() => setRecap(null));
        }
        if (typeof window !== 'undefined' && window.fbq) {
          leadTrackedRef.current = true;
          window.fbq('track', 'Lead');
        }
        try {
          submitLead({
            prenom: payload.prenom,
            nom: formData.nom?.trim() || '',
            email: payload.email,
            telephone: payload.telephone,
            ville: payload.quartier_ville,
            type_bien: `${payload.type_bien} (${surface} m²)`,
            surface_m2: surface,
            date_souhaitee: formData.date_souhaitee,
            pack_selectionne: `${payload.type_bien} (${surface} m²)`,
            message: `Meubles (${payload.nombre_articles}): ${payload.liste_meubles.replace(/\n+/g, ' ').slice(0, 1500)} | Ambiance: ${payload.ambiance_souhaitee} | Équipements: ${payload.equipement_existant_detail} | Connu via: ${payload.connu_par} | Provenance: ${attribution.provenance}${hasSimulatorData ? ` | Lien pré-rempli (CP: ${simulatorData?.cp || 'N/A'}, Loyer nu: ${simulatorData?.loyerNu || 'N/A'}€, Meublé: ${simulatorData?.loyerMeuble || 'N/A'}€, Source: ${simulatorData?.utmSource || 'lien pré-rempli'})` : ''}`,
          }, { skipEmailNotification: true }).catch(() => {});
        } catch {
          // ignore
        }
      } else {
        let formspreeError = "Une erreur est survenue lors de l'envoi de votre demande.";
        for (const res of responses) {
          if (res.status === 'fulfilled' && !res.value.ok) {
            const errorData = await res.value.json().catch(() => null);
            if (errorData?.errors?.length) {
              formspreeError = errorData.errors.map((err: any) => err.message).join(', ');
              break;
            } else if (errorData?.error) {
              formspreeError = errorData.error;
              break;
            }
          }
        }
        setErrorMessage(formspreeError);
      }
    } catch (err: any) {
      console.error('[Formspree] Erreur réseau:', err);
      setErrorMessage(
        err?.message ||
          "Erreur réseau : impossible de joindre le serveur d'envoi. Veuillez vérifier votre connexion et réessayer."
      );
    } finally {
      setLoading(false);
    }
  };

  const grand = etape === 2 && !success;
  const indicateur = (
    <ol className="flex items-center gap-1.5 text-[11px] font-bold" aria-label="Étapes de la demande">
      {ETAPES.map((nom, k) => {
        const n = k + 1;
        const actif = n === etape;
        return (
          <li key={nom} className="flex items-center gap-1.5" aria-current={actif ? 'step' : undefined}>
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${actif ? 'bg-[#C55D45] text-white' : n < etape ? 'bg-[#063B39] text-white' : 'bg-stone-200 text-[#063B39]/60'}`}>
              {n}
            </span>
            <span className={actif ? 'text-[#063B39]' : 'hidden sm:inline text-[#063B39]/50'}>{nom}</span>
            {n < ETAPES.length && <span className="w-3 sm:w-5 h-px bg-stone-300" />}
          </li>
        );
      })}
    </ol>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto ${grand ? 'p-0 sm:p-4' : 'p-4 sm:p-6'}`}>
          {/* Backdrop avec flou */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#063B39]/70 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full bg-white shadow-lift border border-[#063B39]/10 overflow-hidden z-10 flex flex-col transition-[max-width] duration-300 ${
              grand ? 'max-w-6xl h-[100dvh] sm:h-[92vh] rounded-none sm:rounded-3xl' : 'max-w-2xl my-6 max-h-[90vh] rounded-3xl sm:rounded-4xl'
            }`}
          >
            {/* Bouton fermeture */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 sm:top-5 sm:right-5 p-2 rounded-full text-[#063B39]/60 hover:text-[#063B39] hover:bg-[#063B39]/5 transition-colors z-20 cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>

            {success ? (
              <div className="p-8 sm:p-12 text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#063B39]">
                  Demande bien reçue, {formData.prenom} !
                </h3>
                <p className="text-sm sm:text-base text-[#063B39]/80 max-w-md mx-auto leading-relaxed">
                  Votre devis arrive par e-mail sous 24 h.
                </p>
                {projetEnvoye && (projetEnvoye.fiche || projetEnvoye.simulation) && (
                  <div className="max-w-md mx-auto rounded-3xl bg-[#FAF8F5] border border-stone-200/80 p-5 space-y-3 text-left">
                    <p className="text-sm font-bold text-[#063B39] flex items-center gap-2">
                      <Save className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      Votre projet est enregistré
                    </p>
                    <p className="text-xs sm:text-sm text-[#063B39]/75 leading-relaxed">
                      {recap === 'envoye'
                        ? 'Nous venons de vous envoyer par e-mail le récapitulatif de votre projet (meubles par pièce, photos et simulation 3D).'
                        : recap === 'envoi'
                          ? 'Envoi du récapitulatif de votre projet par e-mail…'
                          : 'Gardez ce lien pour retrouver votre projet.'}{' '}
                      Il reste aussi sur cet appareil : vous pouvez le rouvrir et le modifier à tout moment.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      {projetEnvoye.fiche && (
                        <a
                          href={projetEnvoye.fiche}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 text-center px-4 py-2.5 rounded-full text-xs font-bold bg-white border border-[#063B39]/15 text-[#063B39] hover:bg-[#063B39]/5"
                        >
                          Voir ma fiche projet
                        </a>
                      )}
                      {projetEnvoye.simulation && (
                        <a
                          href={projetEnvoye.simulation}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 text-center px-4 py-2.5 rounded-full text-xs font-bold bg-[#C55D45] hover:bg-[#B04F38] text-white"
                        >
                          Ma simulation 3D
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <div className="pt-4">
                  <button
                    onClick={() => {
                      setSuccess(false);
                      onClose();
                    }}
                    className="px-8 py-3.5 rounded-full text-xs font-bold uppercase tracking-wider bg-[#063B39] text-white hover:bg-[#063B39]/90 transition-all cursor-pointer shadow-md"
                  >
                    Fermer cette fenêtre
                  </button>
                </div>
              </div>
            ) : etape === 2 ? (
              <>
                {/* Étape 2 : composition du projet, meuble par meuble */}
                <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 pr-14 sm:pr-16 border-b border-stone-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[#063B39] tracking-tight">
                      Composez votre projet, meuble par meuble
                    </h2>
                    <p className="text-[11px] sm:text-xs text-[#063B39]/65 mt-0.5">
                      {propertyType} • {surface} m². Plus votre liste est précise, plus notre sélection vous ressemblera.
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-emerald-700 mt-0.5 flex items-center gap-1">
                      <Save className="w-3 h-3" aria-hidden="true" />
                      Brouillon enregistré automatiquement sur cet appareil
                    </p>
                  </div>
                  {indicateur}
                </div>
                <div className="flex-1 min-h-0 min-w-0">
                  <ComposerProjet
                    typeLogement={propertyType}
                    articles={articles}
                    onChange={setArticles}
                    planImporte={planImporte}
                    onPlanImporte={(p) => {
                      setPlanImporte(p);
                      // un autre plan, c'est un autre projet : l'historique repart de zéro
                      setVersions([]);
                    }}
                    partage={{ versions, creerLien, onRestaurer: (a) => setArticles(nettoyerListe(a)) }}
                  />
                </div>
                <div className="shrink-0 px-3 sm:px-6 pt-[7px] pb-[max(7px,env(safe-area-inset-bottom))] sm:py-3 border-t border-stone-200/80 flex items-center justify-between gap-3 bg-white">
                  <button
                    type="button"
                    onClick={() => setEtape(1)}
                    className="h-10 sm:h-auto px-3 sm:px-4 sm:py-3 rounded-full text-xs font-bold text-[#063B39]/70 hover:text-[#063B39] hover:bg-[#FAF8F5] flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" /> Retour
                  </button>
                  <span className="hidden md:block text-xs text-[#063B39]/60 text-center">
                    {totalArticles === 0
                      ? 'Vous pouvez aussi passer cette étape et en parler avec nous.'
                      : `${totalArticles} article${totalArticles > 1 ? 's' : ''} dans votre projet`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEtape(3)}
                    className="h-10 sm:h-auto px-5 sm:px-6 sm:py-3 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-glow-terracotta transition-colors"
                  >
                    {totalArticles === 0 ? 'Passer cette étape' : `Continuer (${totalArticles})`}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
              <div className="min-h-0 overflow-y-auto px-5 py-6 sm:p-8 space-y-5">
                <div className="pr-10">{indicateur}</div>
                {/* En-tête */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <img
                      src="/logo.png"
                      alt="Meubles&moi - Aménagement clé en main"
                      className="w-5 h-5 rounded-full object-cover shrink-0 shadow-xs"
                    />
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C55D45]/10 text-[#C55D45] text-[11px] font-extrabold uppercase tracking-wider">
                      <Sparkles className="w-3 h-3" />
                      <span>Estimation gratuite • Devis sous 24 h</span>
                    </div>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#063B39] tracking-tight">
                    Estimer mon projet d’ameublement
                  </h2>
                  <p className="text-xs sm:text-sm text-[#063B39]/70 mt-1">
                    Décrivez votre logement et vos envies : nous vous envoyons un devis personnalisé sous 24 h.
                  </p>
                </div>

                {simulatorData && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-start gap-3 text-[#063B39]">
                    <div className="w-7 h-7 rounded-xl bg-emerald-600/10 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-emerald-900">
                        Informations de votre lien importées
                      </p>
                      <p className="text-emerald-800/90 mt-0.5 leading-relaxed">
                        Logement : <span className="font-semibold">{simulatorData.type || propertyType} ({surface} m²)</span>
                        {simulatorData.cp && <span> • Secteur : <span className="font-semibold">{simulatorData.cp}</span></span>}
                        {(simulatorData.loyerNu || simulatorData.loyerMeuble) && (
                          <span>
                            {' '}• Loyers : {simulatorData.loyerNu ? <span className="font-semibold">{simulatorData.loyerNu} € (nu)</span> : null}
                            {simulatorData.loyerNu && simulatorData.loyerMeuble ? ' / ' : ''}
                            {simulatorData.loyerMeuble ? <span className="font-semibold">{simulatorData.loyerMeuble} € (meublé)</span> : null}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}


                {etape === 1 && totalArticles > 0 && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center gap-3 text-[#063B39]">
                    <div className="flex items-start gap-2.5 flex-1 text-xs">
                      <Save className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <p>
                        <span className="font-bold">Votre projet en cours est enregistré</span> : {totalArticles} article{totalArticles > 1 ? 's' : ''}
                        {planImporte ? ', avec votre plan' : ''}. Vous pouvez le reprendre où vous l’aviez laissé.
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEtape(2)}
                        className="px-3.5 py-2 rounded-full bg-[#063B39] text-white text-xs font-bold hover:bg-[#063B39]/90 flex items-center gap-1.5"
                      >
                        Reprendre mes meubles <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={recommencer}
                        className="px-3 py-2 rounded-full border border-[#063B39]/20 bg-white text-xs font-bold hover:bg-[#FAF8F5] flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Recommencer
                      </button>
                    </div>
                  </div>
                )}

                {etape === 1 ? (
                  <div className="space-y-5">
                  {/* 1. Sélecteur Type de bien & Surface synchronisés */}
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200/80 space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                      <div>
                        <label className="block text-xs font-bold text-[#063B39] mb-1.5">
                          Type de bien
                        </label>
                        <select
                          value={propertyType}
                          onChange={(e) => handleSelectPropertyType(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                        >
                          {PROPERTY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-1.5">
                          <label className="text-xs font-bold text-[#063B39]">
                            Surface exacte
                          </label>
                          <span className="text-xs font-extrabold text-[#C55D45] bg-[#C55D45]/10 px-2.5 py-0.5 rounded-full">
                            {surface} m²
                          </span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={200}
                          step={1}
                          value={surface}
                          onChange={(e) => setSurface(Number(e.target.value))}
                          className="w-full accent-[#C55D45] cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Électroménager / rangements déjà présents (influence à la baisse) */}
                    <div className="pt-1">
                      <label className="flex items-center gap-2.5 text-xs text-[#063B39]/85 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.hasEquipments}
                          onChange={(e) => setFormData({ ...formData, hasEquipments: e.target.checked })}
                          className="rounded border-stone-300 text-[#C55D45] focus:ring-[#C55D45] w-4 h-4"
                        />
                        <span className="font-medium">
                          J’ai déjà l’électroménager ou des rangements intégrés <span className="text-[#C55D45] font-semibold">(nous en tenons compte dans le devis)</span>
                        </span>
                      </label>

                      {/* Petite note qui s'ouvre quand la case est cochée */}
                      <AnimatePresence>
                        {formData.hasEquipments && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden pt-2.5 pl-6 space-y-1"
                          >
                            <label className="block text-[11px] font-bold text-[#063B39]/80">
                              Précisez ce que vous avez déjà :
                            </label>
                            <textarea
                              rows={2}
                              value={formData.equipmentsDetails}
                              onChange={(e) => setFormData({ ...formData, equipmentsDetails: e.target.value })}
                              placeholder="Ex : Réfrigérateur, plaques induction, grand dressing intégré dans la chambre, machine à laver..."
                              className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] placeholder-[#063B39]/40 focus:border-[#C55D45] outline-none transition-colors resize-none leading-relaxed"
                            />
                            <p className="text-[10px] text-[#063B39]/60">
                              💡 Ces éléments seront automatiquement déduits du chiffrage pour ajuster votre devis au plus juste.
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>


                  {/* 3. Ambiance souhaitée : Saisie libre en quelques lignes par l'utilisateur */}
                  <div>
                    <div className="flex justify-between items-baseline mb-1.5">
                      <label className="text-xs font-bold text-[#063B39]">
                        Ambiance souhaitée
                      </label>
                      <span className="text-[11px] text-[#063B39]/60">
                        Exprimez librement vos envies
                      </span>
                    </div>
                    
                    <textarea
                      rows={3}
                      value={ambianceDescription}
                      onChange={(e) => setAmbianceDescription(e.target.value)}
                      placeholder="Décrivez en quelques lignes l’ambiance que vous souhaitez (ex : esprit vintage chaleureux avec du chêne massif et touches terracotta, style scandinave épuré et lin clair, ambiance contemporaine sobre...)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-xs font-medium text-[#063B39] placeholder-[#063B39]/40 focus:border-[#C55D45] focus:bg-white outline-none transition-colors resize-none leading-relaxed"
                    />

                    {/* Suggestions d'inspiration à cliquer pour enrichir rapidement */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="text-[10px] text-[#063B39]/60 font-medium mr-1">Idées d’ambiance :</span>
                      {AMBIANCE_SUGGESTIONS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleAddAmbianceTag(tag)}
                          className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-stone-100 text-[#063B39]/80 hover:bg-[#C55D45]/10 hover:text-[#C55D45] border border-stone-200/60 transition-colors cursor-pointer"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  </div>


                    <div className="pt-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => setEtape(2)}
                        className="hidden sm:flex w-full py-3.5 sm:py-4 px-6 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white font-display font-bold text-xs uppercase tracking-wider items-center justify-center gap-2 shadow-glow-terracotta transition-colors cursor-pointer"
                      >
                        <Sofa className="w-4 h-4" />
                        <span>Choisir mes meubles</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <p className="text-center text-[11px] text-[#063B39]/60">
                        Canapé, lit, table, couleurs, matières… et votre appartement se meuble sous vos yeux.
                      </p>
                    </div>

                    {/* Alternative bien visible : ne pas composer sa liste et parler directement avec nous */}
                    <div className="flex items-center gap-3 pt-1" aria-hidden="true">
                      <span className="h-px flex-1 bg-stone-200" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#063B39]/50">ou</span>
                      <span className="h-px flex-1 bg-stone-200" />
                    </div>
                    <div className="rounded-3xl border-2 border-[#063B39]/15 bg-[#063B39]/[0.04] p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <span className="shrink-0 w-10 h-10 rounded-full bg-[#063B39] text-white flex items-center justify-center">
                          <PhoneCall className="w-5 h-5" />
                        </span>
                        <div>
                          <p className="font-display font-bold text-sm sm:text-base text-[#063B39]">Pas envie de choisir vos meubles&nbsp;?</p>
                          <p className="text-xs text-[#063B39]/70 mt-0.5 leading-relaxed">
                            Parlez-en directement avec nous : on vous pose les bonnes questions et on s’occupe du reste.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEtape(3)}
                        className="mt-4 w-full py-3.5 px-6 rounded-full bg-[#063B39] hover:bg-[#0A4D4A] text-white font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <PhoneCall className="w-4 h-4" />
                        <span>Être rappelé<span className="hidden sm:inline">, sans choisir mes meubles</span></span>
                      </button>
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <a
                          href="tel:0783276352"
                          className="py-2.5 px-3 rounded-full border border-[#063B39]/20 bg-white hover:border-[#063B39]/40 text-[#063B39] font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#C55D45]" />
                          <span>07 83 27 63 52</span>
                        </a>
                        <a
                          href="tel:0782622129"
                          className="py-2.5 px-3 rounded-full border border-[#063B39]/20 bg-white hover:border-[#063B39]/40 text-[#063B39] font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#C55D45]" />
                          <span>07 82 62 21 29</span>
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Récapitulatif du projet */}
                    <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200/80 flex items-start justify-between gap-3">
                      <div className="text-xs text-[#063B39]">
                        <p className="font-bold">
                          Votre projet : {propertyType} • {surface} m²
                        </p>
                        <p className="text-[#063B39]/65 mt-0.5">
                          {totalArticles > 0
                            ? `${totalArticles} article${totalArticles > 1 ? 's' : ''} dans votre liste de meubles`
                            : 'Pas de liste de meubles : nous en parlerons ensemble.'}
                        </p>
                      </div>
                      <button type="button" onClick={() => setEtape(2)} className="shrink-0 text-xs font-bold text-[#C55D45] underline underline-offset-4">
                        {totalArticles > 0 ? 'Modifier' : 'Composer ma liste'}
                      </button>
                    </div>

                  {/* 4. Coordonnées de contact */}
                  <div className="space-y-3 pt-1">
                    <span className="text-xs font-bold text-[#063B39] block">
                      Vos coordonnées pour recevoir l’estimation
                    </span>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#063B39]/80 mb-1">
                          Votre prénom *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Camille"
                          value={formData.prenom}
                          onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#063B39]/80 mb-1">
                          Téléphone *
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="06 12 34 56 78"
                          value={formData.telephone}
                          onChange={(e) => setFormData({ ...formData, telephone: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#063B39]/80 mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="camille@exemple.fr"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#063B39]/80 mb-1">
                          Quartier ou Ville
                        </label>
                        <input
                          type="text"
                          placeholder="Ex : Lyon 4, Villeurbanne..."
                          value={formData.ville}
                          onChange={(e) => setFormData({ ...formData, ville: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="connu-par" className="block text-[11px] font-semibold text-[#063B39]/80 mb-1">
                        Comment nous avez-vous connus ? <span className="font-normal text-[#063B39]/50">(facultatif)</span>
                      </label>
                      <select
                        id="connu-par"
                        value={formData.connu_par}
                        onChange={(e) => setFormData({ ...formData, connu_par: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium text-[#063B39] focus:border-[#C55D45] outline-none transition-colors"
                      >
                        <option value="">Choisir…</option>
                        {CONNU_PAR_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>


                  {/* 5. Bouton CTA */}
                  <div className="pt-2">
                    <motion.button
                      whileHover={{ scale: loading ? 1 : 1.01 }}
                      whileTap={{ scale: loading ? 1 : 0.99 }}
                      type="submit"
                      disabled={loading}
                      className="w-full py-3.5 sm:py-4 px-6 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-glow-terracotta transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Envoi de votre demande en cours...</span>
                        </>
                      ) : (
                        <>
                          <span>Recevoir mon devis personnalisé sous 24 h</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>

                    {/* Erreur réseau sous le bouton */}
                    {errorMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5 text-left"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                        <span className="font-medium leading-relaxed">{errorMessage}</span>
                      </motion.div>
                    )}

                    <p className="text-center text-[11px] text-[#063B39]/60 mt-2">
                      🔒 Sans engagement • Accompagnement sur-mesure par Raphaël et Maxence, à Lyon
                    </p>
                  </div>

                    <button
                      type="button"
                      onClick={() => setEtape(totalArticles > 0 ? 2 : 1)}
                      className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-[#063B39]/55 hover:text-[#063B39]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Retour
                    </button>
                  </form>
                )}
              </div>
              {etape === 1 && (
                /* Sur téléphone : le bouton principal reste visible en bas de la fenêtre, sans avoir à descendre */
                <div className="sm:hidden shrink-0 px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] border-t border-stone-200/80 bg-white space-y-2">
                  <p className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-stone-200/80 text-[11px] leading-snug text-[#063B39]/75">
                    <Monitor className="w-3.5 h-3.5 shrink-0 text-[#063B39]/60" aria-hidden="true" />
                    <span>Pour une meilleure expérience, nous vous conseillons d’utiliser un ordinateur.</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setEtape(2)}
                    className="w-full py-3.5 px-6 rounded-full bg-[#C55D45] hover:bg-[#B04F38] text-white font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-glow-terracotta transition-colors cursor-pointer"
                  >
                    <Sofa className="w-4 h-4" />
                    <span>Choisir mes meubles</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
