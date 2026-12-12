// Catalogue du configurateur « Composer mon projet » (components/composer/).
// Ce sont des souhaits envoyés avec la demande de devis : les meubles sont ensuite chinés
// en seconde main au plus près de ces choix. Volontairement simple : peu d'options par meuble,
// calquées sur les critères des annonces de seconde main (type, matière, couleur, taille),
// pour que le client aille vite et que la liste serve directement de filtre de recherche.
// Pas d'électroménager ni rien qui demande des travaux ou du perçage (étagère murale,
// suspension, miroir à fixer, détecteur de fumée…) : les fondateurs ne le font pas. Aucun prix ici (aucun tarif validé par les fondateurs).
// Pour ajouter un meuble : l'ajouter dans MEUBLES ; s'il doit apparaître sur le plan 3D,
// lui donner un dessin dans lib/modeles3d.ts (même id), sinon il figure seulement dans la liste.

export type ZoneId = 'salon' | 'repas' | 'cuisine' | 'chambre' | 'bureau' | 'sdb' | 'entree' | 'exterieur' | 'maison';

export const ZONES: { id: ZoneId; nom: string }[] = [
  { id: 'salon', nom: 'Salon' },
  { id: 'repas', nom: 'Coin repas' },
  { id: 'cuisine', nom: 'Cuisine' },
  { id: 'chambre', nom: 'Chambre' },
  { id: 'bureau', nom: 'Bureau' },
  { id: 'sdb', nom: 'Salle de bains' },
  { id: 'entree', nom: 'Entrée' },
  { id: 'exterieur', nom: 'Balcon & terrasse' },
  { id: 'maison', nom: 'Linge & maison' },
];

export interface OptionMeuble {
  id: string;
  label: string;
  /** « couleur » : pastilles de couleur ; « choix » : boutons */
  type: 'choix' | 'couleur';
  valeurs: string[];
  defaut: string;
}

export interface Meuble {
  id: string;
  nom: string;
  zone: ZoneId;
  options: OptionMeuble[];
  /** Phrase d'aide affichée dans la fiche */
  aide?: string;
  /** Quantité proposée à l'ajout (chaises : 4) */
  quantiteDefaut?: number;
}

// ---------------------------------------------------------------------------
// Teintes : chaque libellé de couleur, de matière ou de finition a sa couleur sur le plan
// ---------------------------------------------------------------------------

export const TEINTES: Record<string, string> = {
  Blanc: '#F2EFE8', 'Blanc cassé': '#EEE8DC', Crème: '#EDE3CF', Beige: '#D9C6A5', Lin: '#D8CBB3', Taupe: '#9E8F7E',
  'Gris clair': '#C8C6C1', Gris: '#9C9A96', Anthracite: '#4B4D50', Noir: '#2A2A2C',
  'Bleu ciel': '#A9C6DB', 'Bleu canard': '#1F5C63', 'Bleu nuit': '#22304F',
  'Vert sauge': '#A3B18A', 'Vert olive': '#7C7B46', 'Vert forêt': '#2F4A36',
  Terracotta: '#C55D45', Rouille: '#A4512F', Moutarde: '#D2A03B', 'Rose poudré': '#DDB1A7', Bordeaux: '#6E2433',
  Camel: '#B07A45', Cognac: '#9A5A2C', Chocolat: '#5A3A28',
  'Bois clair': '#D9B98A', Chêne: '#C09462', Noyer: '#7A5134', 'Bois foncé': '#4E3424', 'Bois massif clair': '#D3AE7C',
  'Bois naturel': '#C9A06E', Teck: '#A8743F', Bambou: '#D8C08A', Cannage: '#CFAE73', Osier: '#C2A066', Jute: '#C8AE7F',
  'Métal noir': '#2E2E30', Métal: '#8C8E91', Inox: '#B9BCBF', Laiton: '#C9A54C', Chromé: '#C7CACD',
  Verre: '#CFE2E4', Marbre: '#E9E5DF', Travertin: '#DCCDB4', 'Blanc laqué': '#F4F2EC', Céramique: '#E4D7C5', Papier: '#F1ECE0',
  Transparent: '#DCE8EA',
  // couleurs « larges » des annonces de seconde main
  Marron: '#9A6B45', Bleu: '#3E5F8A', Vert: '#5E7F5A', Jaune: '#D9B24A', Orange: '#D9803F', Rouge: '#B03A32',
  Rose: '#DDA7A0', Violet: '#6E4F7E', Doré: '#C9A54C', Argenté: '#B9BCBF',
  Bois: '#C09462', Rotin: '#C9A46A',
};

/** Couleur d'un libellé (couleur, matière, finition) ou valeur par défaut */
export const teinte = (libelle: string | undefined, defaut: string) => (libelle && TEINTES[libelle]) || defaut;

// ---------------------------------------------------------------------------
// Options réutilisables
// ---------------------------------------------------------------------------

const choix = (id: string, label: string, valeurs: string[], defaut = valeurs[0]): OptionMeuble => ({ id, label, type: 'choix', valeurs, defaut });
const couleur = (id: string, label: string, valeurs: string[], defaut = valeurs[0]): OptionMeuble => ({ id, label, type: 'couleur', valeurs, defaut });

// Couleurs : seulement celles qu'on trouve facilement en seconde main, par type de meuble
// (libellés des grandes familles de couleurs des sites d'annonces).
const C_BOIS = ['Marron', 'Beige', 'Blanc', 'Noir', 'Gris'];
const C_METAL = ['Noir', 'Blanc', 'Argenté', 'Doré'];
const C_CANAPE = ['Gris', 'Beige', 'Blanc', 'Noir', 'Marron', 'Bleu', 'Vert'];
const C_TEXTILE = ['Blanc', 'Beige', 'Gris', 'Marron', 'Noir'];
const C_LINGE = ['Blanc', 'Beige', 'Gris'];
const C_LUMINAIRE = ['Blanc', 'Noir', 'Beige', 'Doré'];

const TAILLES_LIT = ['90 × 190 (1 pers.)', '140 × 190', '160 × 200', '180 × 200'];
const PERSONNES = ['2 personnes', '4 personnes', '6 personnes'];

const couleurs = (defaut = 'Marron', valeurs = C_BOIS) => couleur('couleur', 'Couleur', valeurs, defaut);
const matiere = (valeurs: string[], defaut = valeurs[0]) => choix('matiere', 'Matière', valeurs, defaut);
const taille = (valeurs: string[], defaut = valeurs[0], label = 'Taille') => choix('taille', label, valeurs, defaut);

const M_BOIS = ['Bois', 'Métal', 'Rotin'];
const M_TABLE = ['Bois', 'Verre', 'Métal', 'Marbre'];
// Mobilier d'extérieur : matières et couleurs courantes en seconde main
const M_JARDIN = ['Métal', 'Bois', 'Résine', 'Rotin'];
const C_JARDIN = ['Noir', 'Blanc', 'Gris', 'Marron', 'Vert'];
const M_ASSISE = ['Tissu', 'Velours', 'Cuir', 'Simili cuir'];

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export const MEUBLES: Meuble[] = [
  // ----- Salon -----
  {
    id: 'canape', nom: 'Canapé', zone: 'salon',
    options: [
      choix('places', 'Nombre de places', ['2 places', '3 places', '4 places et +'], '3 places'),
      choix('forme', 'Type', ['Droit', "D'angle", 'Convertible']),
      matiere(M_ASSISE),
      couleurs('Gris', C_CANAPE),
    ],
  },
  { id: 'fauteuil', nom: 'Fauteuil', zone: 'salon', options: [matiere([...M_ASSISE, 'Rotin']), couleurs('Beige', C_CANAPE)] },
  { id: 'pouf', nom: 'Pouf', zone: 'salon', options: [matiere(['Tissu', 'Cuir', 'Rotin']), couleurs('Beige', C_TEXTILE)] },
  { id: 'table-basse', nom: 'Table basse', zone: 'salon', options: [choix('forme', 'Forme', ['Rectangulaire', 'Ronde']), matiere(M_TABLE), couleurs()] },
  { id: 'table-appoint', nom: "Table d'appoint", zone: 'salon', options: [matiere(M_TABLE), couleurs()] },
  { id: 'meuble-tv', nom: 'Meuble TV', zone: 'salon', options: [taille(['≈ 1 m', '≈ 1,5 m', '≈ 2 m'], '≈ 1,5 m', 'Longueur'), matiere(['Bois', 'Métal']), couleurs()] },
  { id: 'television', nom: 'Télévision', zone: 'salon', options: [taille(['32 pouces', '43 pouces', '50 pouces', '55 pouces et +'], '43 pouces', "Taille d'écran")] },
  { id: 'bibliotheque', nom: 'Bibliothèque / étagère', zone: 'salon', options: [choix('hauteur', 'Hauteur', ['Basse (≈ 1 m)', 'Haute (≈ 2 m)'], 'Haute (≈ 2 m)'), matiere(['Bois', 'Métal']), couleurs()] },
  { id: 'buffet', nom: 'Buffet / enfilade', zone: 'salon', options: [matiere(['Bois', 'Métal']), couleurs()] },
  { id: 'console', nom: 'Console', zone: 'salon', options: [matiere(['Bois', 'Métal', 'Verre']), couleurs()] },
  { id: 'tapis-salon', nom: 'Tapis', zone: 'salon', options: [taille(['Petit (≈ 120 × 170)', 'Moyen (≈ 160 × 230)', 'Grand (≈ 200 × 300)'], 'Moyen (≈ 160 × 230)'), couleurs('Beige', C_TEXTILE)] },
  { id: 'lampadaire', nom: 'Lampadaire', zone: 'salon', options: [couleurs('Beige', C_LUMINAIRE)] },
  { id: 'lampe-poser', nom: 'Lampe à poser', zone: 'salon', options: [couleurs('Blanc', C_LUMINAIRE)] },
  { id: 'plante', nom: "Plante d'intérieur", zone: 'salon', options: [taille(['Petite', 'Moyenne', 'Grande'], 'Moyenne'), choix('type', 'Type', ['Naturelle', 'Artificielle'])] },
  { id: 'rideaux', nom: 'Rideaux / voilages', zone: 'salon', aide: 'À suspendre sur les tringles ou rails déjà en place (nous ne perçons pas). Indiquez le nombre de fenêtres dans « Précisions » si vous le connaissez.', options: [choix('type', 'Type', ['Voilage', 'Rideaux occultants']), couleurs('Beige', C_LINGE)] },
  { id: 'coussins-plaid', nom: 'Coussins & plaid', zone: 'salon', options: [couleurs('Beige', C_CANAPE)] },
  { id: 'deco', nom: 'Objets déco (vases, bougeoirs…)', zone: 'salon', options: [] },

  // ----- Coin repas -----
  {
    id: 'table-manger', nom: 'Table à manger', zone: 'repas',
    options: [choix('places', 'Nombre de places', ['2 places', '4 places', '6 places', '8 places'], '4 places'), choix('forme', 'Forme', ['Rectangulaire', 'Ronde']), matiere(M_TABLE), couleurs()],
  },
  { id: 'chaise', nom: 'Chaise', zone: 'repas', quantiteDefaut: 4, options: [matiere(['Bois', 'Métal', 'Plastique', 'Tissu', 'Rotin']), couleurs()] },
  { id: 'tabouret-bar', nom: 'Tabouret de bar', zone: 'repas', quantiteDefaut: 2, options: [matiere(['Bois', 'Métal', 'Plastique']), couleurs('Noir', C_METAL)] },
  { id: 'banc', nom: 'Banc', zone: 'repas', options: [matiere(['Bois', 'Métal']), couleurs()] },
  { id: 'vaisselier', nom: 'Vaisselier / meuble haut', zone: 'repas', options: [matiere(['Bois', 'Métal']), couleurs()] },

  // ----- Cuisine (pas d'électroménager) -----
  { id: 'ilot', nom: 'Îlot / desserte de cuisine', zone: 'cuisine', options: [matiere(M_BOIS), couleurs()] },
  { id: 'poubelle', nom: 'Poubelle de cuisine', zone: 'cuisine', options: [couleurs('Argenté', ['Argenté', 'Blanc', 'Noir'])] },

  // ----- Chambre -----
  { id: 'lit', nom: 'Lit', zone: 'chambre', options: [taille(TAILLES_LIT, '140 × 190'), matiere(['Bois', 'Métal', 'Tissu']), couleurs()] },
  { id: 'matelas', nom: 'Matelas', zone: 'chambre', options: [taille(TAILLES_LIT, '140 × 190')] },
  { id: 'sommier', nom: 'Sommier', zone: 'chambre', options: [taille(TAILLES_LIT, '140 × 190')] },
  { id: 'linge-lit', nom: 'Linge de lit (couette, oreillers, housses)', zone: 'chambre', options: [taille(TAILLES_LIT, '140 × 190'), couleurs('Blanc', C_LINGE)] },
  { id: 'chevet', nom: 'Table de chevet', zone: 'chambre', quantiteDefaut: 2, options: [matiere(M_BOIS), couleurs()] },
  { id: 'lampe-chevet', nom: 'Lampe de chevet', zone: 'chambre', quantiteDefaut: 2, options: [couleurs('Doré', C_LUMINAIRE)] },
  { id: 'armoire', nom: 'Armoire / penderie', zone: 'chambre', options: [taille(['2 portes (≈ 1 m)', '3 portes (≈ 1,5 m)', 'Dressing ouvert']), matiere(['Bois', 'Métal']), couleurs('Blanc')] },
  { id: 'commode', nom: 'Commode', zone: 'chambre', options: [matiere(M_BOIS), couleurs()] },
  { id: 'portant', nom: 'Portant à vêtements', zone: 'chambre', options: [couleurs('Noir', C_METAL)] },
  { id: 'miroir-pied', nom: 'Miroir sur pied', zone: 'chambre', options: [couleur('cadre', 'Cadre', ['Marron', 'Noir', 'Doré', 'Blanc'])] },
  { id: 'coiffeuse', nom: 'Coiffeuse', zone: 'chambre', options: [couleurs('Blanc')] },
  { id: 'tapis-chambre', nom: 'Tapis de chambre', zone: 'chambre', options: [taille(['Descente de lit (≈ 60 × 110)', 'Moyen (≈ 160 × 230)'], 'Moyen (≈ 160 × 230)'), couleurs('Beige', C_TEXTILE)] },
  { id: 'rideaux-occultants', nom: 'Rideaux occultants', zone: 'chambre', aide: 'À suspendre sur les tringles ou rails déjà en place (nous ne perçons pas).', options: [couleurs('Gris', C_LINGE)] },
  { id: 'lit-parapluie', nom: 'Lit bébé / parapluie', zone: 'chambre', options: [] },

  // ----- Bureau -----
  { id: 'bureau', nom: 'Bureau', zone: 'bureau', options: [taille(['Compact (≈ 1 m)', 'Standard (≈ 1,2 m)', 'Grand (≈ 1,4 m)'], 'Standard (≈ 1,2 m)'), matiere(['Bois', 'Métal', 'Verre']), couleurs()] },
  { id: 'chaise-bureau', nom: 'Chaise de bureau', zone: 'bureau', options: [couleurs('Noir', ['Noir', 'Gris', 'Blanc', 'Beige', 'Marron'])] },
  { id: 'lampe-bureau', nom: 'Lampe de bureau', zone: 'bureau', options: [couleurs('Noir', C_LUMINAIRE)] },
  { id: 'caisson', nom: 'Caisson de rangement', zone: 'bureau', options: [couleurs('Blanc')] },
  { id: 'etagere-bureau', nom: 'Étagère de bureau', zone: 'bureau', options: [matiere(['Bois', 'Métal']), couleurs()] },

  // ----- Salle de bains -----
  { id: 'colonne-sdb', nom: 'Colonne / étagère de rangement', zone: 'sdb', options: [couleurs('Beige', C_BOIS)] },
  { id: 'panier-linge', nom: 'Panier à linge', zone: 'sdb', options: [couleurs('Beige', ['Beige', 'Marron', 'Blanc', 'Gris'])] },
  { id: 'tapis-bain', nom: 'Tapis de bain', zone: 'sdb', options: [couleurs('Blanc', C_LINGE)] },
  { id: 'etendoir', nom: 'Étendoir à linge', zone: 'sdb', options: [] },

  // ----- Entrée -----
  { id: 'meuble-chaussures', nom: 'Meuble à chaussures', zone: 'entree', options: [matiere(['Bois', 'Métal']), couleurs('Blanc')] },
  { id: 'porte-manteau', nom: 'Porte-manteau sur pied', zone: 'entree', options: [couleurs()] },
  { id: 'vide-poche', nom: 'Vide-poche & boîte à clés', zone: 'entree', options: [] },

  // ----- Balcon & terrasse -----
  {
    id: 'table-jardin', nom: 'Table de jardin', zone: 'exterieur',
    options: [choix('places', 'Nombre de places', ['2 places', '4 places', '6 places'], '2 places'), choix('forme', 'Forme', ['Ronde', 'Rectangulaire']), matiere(['Métal', 'Bois', 'Résine']), couleurs('Noir', C_JARDIN)],
  },
  { id: 'chaise-jardin', nom: 'Chaise de jardin', zone: 'exterieur', quantiteDefaut: 2, options: [choix('type', 'Type', ['Classique', 'Pliante']), matiere(['Métal', 'Bois', 'Résine']), couleurs('Noir', C_JARDIN)] },
  { id: 'fauteuil-jardin', nom: 'Fauteuil de jardin', zone: 'exterieur', options: [matiere(M_JARDIN), couleurs('Marron', C_JARDIN)] },
  { id: 'canape-jardin', nom: 'Canapé / banquette de jardin', zone: 'exterieur', options: [choix('places', 'Nombre de places', ['2 places', '3 places']), matiere(M_JARDIN), couleurs('Gris', C_JARDIN)] },
  { id: 'table-basse-jardin', nom: 'Table basse de jardin', zone: 'exterieur', options: [matiere(['Métal', 'Bois', 'Résine']), couleurs('Marron', C_JARDIN)] },
  { id: 'transat', nom: 'Transat / bain de soleil', zone: 'exterieur', options: [choix('type', 'Type', ['Transat pliant', 'Bain de soleil']), couleurs('Beige', ['Beige', 'Blanc', 'Gris', 'Noir', 'Marron'])] },
  { id: 'parasol', nom: 'Parasol avec pied', zone: 'exterieur', aide: 'Posé sur un pied lesté, sans fixation.', options: [couleurs('Beige', ['Beige', 'Blanc', 'Gris', 'Vert', 'Terracotta'])] },
  { id: 'jardiniere', nom: "Jardinière / plantes d'extérieur", zone: 'exterieur', options: [taille(['Petite', 'Grande'], 'Grande'), couleurs('Gris', ['Gris', 'Noir', 'Blanc', 'Terracotta', 'Marron'])] },
  { id: 'tapis-exterieur', nom: "Tapis d'extérieur", zone: 'exterieur', options: [taille(['Petit (≈ 120 × 170)', 'Moyen (≈ 160 × 230)'], 'Petit (≈ 120 × 170)'), couleurs('Gris', C_TEXTILE)] },

  // ----- Linge & maison (listés, pas dessinés sur le plan) -----
  { id: 'vaisselle', nom: 'Vaisselle (assiettes, bols)', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes')] },
  { id: 'verres-tasses', nom: 'Verres & tasses', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes')] },
  { id: 'couverts', nom: 'Couverts', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes')] },
  { id: 'ustensiles', nom: 'Casseroles, poêles & ustensiles', zone: 'maison', options: [choix('compatibilite', 'Compatibles', ['Induction', 'Tous feux'])] },
  { id: 'linge-cuisine', nom: 'Torchons & linge de table', zone: 'maison', options: [] },
  { id: 'linge-toilette', nom: 'Linge de toilette (serviettes)', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '2 personnes')] },
  { id: 'oreillers-couettes', nom: 'Couettes & oreillers supplémentaires', zone: 'maison', options: [taille(TAILLES_LIT, '140 × 190')] },
  { id: 'kit-entretien', nom: "Kit d'entretien (balai, serpillière, seau)", zone: 'maison', options: [] },
  { id: 'boite-outils', nom: 'Petite boîte à outils', zone: 'maison', options: [] },
];

export const MEUBLE_PAR_ID: Record<string, Meuble> = Object.fromEntries(MEUBLES.map((m) => [m.id, m]));

// ---------------------------------------------------------------------------
// Liste minimale d'un logement loué meublé (décret n° 2015-981 du 31 juillet 2015)
// ---------------------------------------------------------------------------
// Le décret impose : literie avec couette ou couverture, occultation des fenêtres des chambres,
// plaques de cuisson, four ou micro-ondes, réfrigérateur avec compartiment congélation,
// vaisselle et ustensiles de cuisine, table et sièges, étagères de rangement, luminaires,
// matériel d'entretien ménager.
// ---------------------------------------------------------------------------
// Liste minimale d'un logement loué meublé (décret n° 2015-981 du 31 juillet 2015), hors électroménager
// ---------------------------------------------------------------------------
// Le décret impose aussi plaques de cuisson, four ou micro-ondes et réfrigérateur avec
// compartiment congélation : Meubles&moi ne fournit pas l'électroménager, ils ne sont donc pas ajoutés.
export const MINIMUM_MEUBLE: { id: string; parChambre?: boolean; quantite?: number }[] = [
  { id: 'lit', parChambre: true },
  { id: 'matelas', parChambre: true },
  { id: 'linge-lit', parChambre: true },
  { id: 'rideaux-occultants', parChambre: true },
  { id: 'vaisselle' },
  { id: 'verres-tasses' },
  { id: 'couverts' },
  { id: 'ustensiles' },
  { id: 'table-manger' },
  { id: 'chaise', quantite: 4 },
  { id: 'bibliotheque' },
  { id: 'lampadaire' },
  { id: 'lampe-chevet', parChambre: true, quantite: 2 },
  { id: 'kit-entretien' },
];
