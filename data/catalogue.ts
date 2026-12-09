// Catalogue du configurateur « Composer mon projet » (components/composer/).
// Ce sont des souhaits envoyés avec la demande de devis : les meubles sont ensuite chinés
// en seconde main au plus près de ces choix. Aucun prix ici (aucun tarif validé par les fondateurs).
// Pour ajouter un meuble : l'ajouter dans MEUBLES ; s'il doit apparaître sur le plan 3D,
// lui donner un dessin dans lib/modeles3d.ts (même id), sinon il figure seulement dans la liste.

export type ZoneId = 'salon' | 'repas' | 'cuisine' | 'chambre' | 'bureau' | 'sdb' | 'entree' | 'maison';

export const ZONES: { id: ZoneId; nom: string }[] = [
  { id: 'salon', nom: 'Salon' },
  { id: 'repas', nom: 'Coin repas' },
  { id: 'cuisine', nom: 'Cuisine' },
  { id: 'chambre', nom: 'Chambre' },
  { id: 'bureau', nom: 'Bureau' },
  { id: 'sdb', nom: 'Salle de bains' },
  { id: 'entree', nom: 'Entrée' },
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
  'Bois naturel': '#C9A06E', Teck: '#A8743F', Bambou: '#D8C08A', Rotin: '#C9A46A', Cannage: '#CFAE73', Osier: '#C2A066', Jute: '#C8AE7F',
  'Métal noir': '#2E2E30', Métal: '#8C8E91', Inox: '#B9BCBF', Laiton: '#C9A54C', Chromé: '#C7CACD',
  Verre: '#CFE2E4', Marbre: '#E9E5DF', Travertin: '#DCCDB4', 'Blanc laqué': '#F4F2EC', Céramique: '#E4D7C5', Papier: '#F1ECE0',
  Transparent: '#DCE8EA',
};

/** Couleur d'un libellé (couleur, matière, finition) ou valeur par défaut */
export const teinte = (libelle: string | undefined, defaut: string) => (libelle && TEINTES[libelle]) || defaut;

// ---------------------------------------------------------------------------
// Options réutilisables
// ---------------------------------------------------------------------------

const choix = (id: string, label: string, valeurs: string[], defaut = valeurs[0]): OptionMeuble => ({ id, label, type: 'choix', valeurs, defaut });
const couleur = (id: string, label: string, valeurs: string[], defaut = valeurs[0]): OptionMeuble => ({ id, label, type: 'couleur', valeurs, defaut });

const COULEURS_TISSU = ['Gris clair', 'Gris', 'Anthracite', 'Beige', 'Crème', 'Blanc cassé', 'Taupe', 'Bleu nuit', 'Bleu canard', 'Vert sauge', 'Vert forêt', 'Terracotta', 'Moutarde', 'Rose poudré', 'Bordeaux', 'Camel', 'Noir'];
const COULEURS_CUIR = ['Cognac', 'Camel', 'Chocolat', 'Noir', 'Beige', 'Gris'];
const FINITIONS_BOIS = ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Blanc', 'Noir'];
const FINITIONS_MEUBLE = ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Blanc', 'Noir', 'Métal noir', 'Rotin'];
const COULEURS_LINGE = ['Blanc', 'Lin', 'Gris clair', 'Beige', 'Vert sauge', 'Terracotta', 'Bleu nuit', 'Rose poudré', 'Moutarde'];
const COULEURS_ELECTRO = ['Blanc', 'Inox', 'Noir'];
const COULEURS_LUMINAIRE = ['Blanc', 'Noir', 'Laiton', 'Rotin', 'Lin', 'Céramique', 'Terracotta', 'Vert sauge'];
const STYLES = ['Peu importe', 'Scandinave', 'Vintage', 'Contemporain', 'Industriel', 'Bohème', 'Classique'];
const TAILLES_LIT = ['90 × 190 (1 pers.)', '140 × 190', '160 × 200', '180 × 200'];
const PERSONNES = ['2 personnes', '4 personnes', '6 personnes', '8 personnes'];

const style = (defaut = 'Peu importe') => choix('style', 'Style', STYLES, defaut);

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export const MEUBLES: Meuble[] = [
  // ----- Salon -----
  {
    id: 'canape', nom: 'Canapé', zone: 'salon',
    options: [
      choix('places', 'Nombre de places', ['2 places', '3 places', '4 places'], '3 places'),
      choix('forme', 'Forme', ['Droit', "D'angle", 'Méridienne']),
      choix('convertible', 'Convertible', ['Non', "Oui, couchage d'appoint", 'Oui, couchage quotidien']),
      choix('matiere', 'Matière', ['Tissu', 'Velours', 'Lin', 'Bouclette', 'Cuir', 'Simili cuir']),
      couleur('couleur', 'Couleur', [...COULEURS_TISSU, 'Cognac', 'Chocolat'], 'Gris clair'),
      choix('pieds', 'Pieds', ['Bois clair', 'Bois foncé', 'Métal noir', 'Laiton']),
      style(),
    ],
  },
  {
    id: 'fauteuil', nom: 'Fauteuil', zone: 'salon',
    options: [
      choix('type', 'Type', ['Scandinave', 'Club', 'Crapaud', 'En rotin', 'Lounge', 'Relax / inclinable']),
      choix('matiere', 'Matière', ['Tissu', 'Velours', 'Bouclette', 'Cuir', 'Rotin']),
      couleur('couleur', 'Couleur', [...COULEURS_TISSU, ...COULEURS_CUIR.filter((c) => !COULEURS_TISSU.includes(c)), 'Rotin'], 'Moutarde'),
    ],
  },
  {
    id: 'pouf', nom: 'Pouf', zone: 'salon',
    options: [
      choix('forme', 'Forme', ['Rond', 'Carré']),
      choix('matiere', 'Matière', ['Tissu', 'Velours', 'Cuir', 'Tricot', 'Rotin', 'Jute']),
      couleur('couleur', 'Couleur', [...COULEURS_TISSU, 'Cognac', 'Jute'], 'Beige'),
    ],
  },
  {
    id: 'table-basse', nom: 'Table basse', zone: 'salon',
    options: [
      choix('forme', 'Forme', ['Rectangulaire', 'Ronde', 'Carrée', 'Gigogne (2 tables)']),
      couleur('matiere', 'Matière', ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Verre', 'Marbre', 'Travertin', 'Métal noir', 'Rotin', 'Blanc']),
      choix('rangement', 'Rangement', ['Sans', 'Avec plateau inférieur', 'Avec tiroir / coffre']),
      style(),
    ],
  },
  {
    id: 'table-appoint', nom: "Table d'appoint", zone: 'salon',
    options: [
      choix('forme', 'Forme', ['Ronde', 'Carrée']),
      couleur('matiere', 'Matière', ['Bois clair', 'Chêne', 'Noyer', 'Métal noir', 'Laiton', 'Marbre', 'Rotin', 'Blanc']),
    ],
  },
  {
    id: 'meuble-tv', nom: 'Meuble TV', zone: 'salon',
    options: [
      choix('longueur', 'Longueur', ['≈ 1 m', '≈ 1,5 m', '≈ 2 m'], '≈ 1,5 m'),
      couleur('finition', 'Finition', FINITIONS_MEUBLE),
      choix('rangement', 'Rangement', ['Niches ouvertes', 'Portes', 'Tiroirs', 'Mixte']),
      style(),
    ],
  },
  {
    id: 'television', nom: 'Télévision', zone: 'salon',
    options: [
      choix('taille', "Taille d'écran", ['32 pouces', '43 pouces', '50 pouces', '55 pouces', '65 pouces'], '43 pouces'),
      choix('support', 'Installation', ['Posée sur un meuble', 'Fixée au mur']),
      choix('type', 'Type', ['Smart TV (applis intégrées)', 'TV simple']),
    ],
  },
  {
    id: 'bibliotheque', nom: 'Bibliothèque / étagère', zone: 'salon',
    options: [
      choix('hauteur', 'Hauteur', ['Basse (≈ 1 m)', 'Haute (≈ 2 m)'], 'Haute (≈ 2 m)'),
      choix('largeur', 'Largeur', ['Étroite (≈ 80 cm)', 'Large (≈ 1,4 m)']),
      couleur('finition', 'Finition', FINITIONS_MEUBLE),
      choix('type', 'Type', ['Ouverte', 'Avec portes en bas', 'À casiers']),
    ],
  },
  {
    id: 'etagere-murale', nom: 'Étagère murale', zone: 'salon',
    options: [couleur('finition', 'Finition', FINITIONS_BOIS), choix('longueur', 'Longueur', ['≈ 60 cm', '≈ 80 cm', '≈ 1,2 m'], '≈ 80 cm')],
  },
  {
    id: 'buffet', nom: 'Buffet / enfilade', zone: 'salon',
    options: [
      choix('longueur', 'Longueur', ['≈ 1,2 m', '≈ 1,6 m', '≈ 2 m'], '≈ 1,6 m'),
      couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Noyer'),
      style('Vintage'),
    ],
  },
  {
    id: 'console', nom: 'Console', zone: 'salon',
    options: [couleur('finition', 'Finition', [...FINITIONS_MEUBLE, 'Laiton', 'Marbre']), style()],
  },
  {
    id: 'tapis-salon', nom: 'Tapis', zone: 'salon',
    options: [
      choix('taille', 'Taille', ['Petit (120 × 170)', 'Moyen (160 × 230)', 'Grand (200 × 300)'], 'Moyen (160 × 230)'),
      choix('forme', 'Forme', ['Rectangulaire', 'Rond']),
      choix('motif', 'Motif', ['Uni', 'Berbère', 'Géométrique', 'Jute naturelle', 'Persan / vintage', 'Rayé']),
      couleur('couleur', 'Couleur dominante', ['Crème', 'Beige', 'Jute', 'Gris clair', 'Gris', 'Terracotta', 'Bleu nuit', 'Vert sauge', 'Rouille', 'Bordeaux']),
    ],
  },
  {
    id: 'lampadaire', nom: 'Lampadaire', zone: 'salon',
    options: [choix('type', 'Type', ['Droit avec abat-jour', 'Arc', 'Trépied', 'Liseuse', 'Colonne en papier']), couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Lin')],
  },
  {
    id: 'lampe-poser', nom: 'Lampe à poser', zone: 'salon',
    options: [choix('type', 'Type', ['Pied céramique', 'Champignon', 'Laiton', 'Rotin', 'Verre']), couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Céramique')],
  },
  {
    id: 'suspension-salon', nom: 'Suspension / plafonnier', zone: 'salon',
    options: [choix('type', 'Type', ['Rotin', 'Globe en verre', 'Métal', 'Papier', 'Lustre vintage', 'Plafonnier']), couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Rotin')],
  },
  {
    id: 'plante', nom: "Plante d'intérieur", zone: 'salon',
    options: [choix('taille', 'Taille', ['Petite', 'Moyenne', 'Grande'], 'Moyenne'), choix('type', 'Type', ['Naturelle', 'Artificielle']), choix('pot', 'Cache-pot', ['Terracotta', 'Blanc', 'Rotin', 'Noir'])],
  },
  {
    id: 'miroir', nom: 'Miroir mural', zone: 'salon',
    options: [choix('forme', 'Forme', ['Rond', 'Rectangulaire', 'Arche', 'Soleil']), couleur('cadre', 'Cadre', ['Laiton', 'Bois clair', 'Noir', 'Rotin', 'Chromé']), choix('taille', 'Taille', ['Petit (≈ 50 cm)', 'Moyen (≈ 80 cm)', 'Grand (≈ 1,2 m)'], 'Moyen (≈ 80 cm)')],
  },
  {
    id: 'rideaux', nom: 'Rideaux / voilages', zone: 'salon',
    aide: 'Indiquez le nombre de fenêtres dans « Précisions » si vous le connaissez.',
    options: [choix('type', 'Type', ['Voilage', 'Rideaux occultants', 'Rideaux en lin', 'Store']), couleur('couleur', 'Couleur', COULEURS_LINGE, 'Lin')],
  },
  {
    id: 'coussins-plaid', nom: 'Coussins & plaid', zone: 'salon',
    options: [couleur('couleur', 'Couleur', COULEURS_TISSU, 'Terracotta'), choix('motif', 'Motif', ['Uni', 'Vichy', 'Rayé', 'Motifs', 'Mélange'])],
  },
  {
    id: 'cadres', nom: 'Cadres & affiches', zone: 'salon',
    options: [choix('theme', 'Thème', ['Peu importe', 'Photographie', 'Illustrations', 'Abstrait', 'Lyon / Paris', 'Botanique']), couleur('cadre', 'Cadre', ['Noir', 'Bois clair', 'Blanc', 'Laiton'])],
    quantiteDefaut: 2,
  },
  {
    id: 'deco', nom: 'Objets déco (vases, bougeoirs…)', zone: 'salon',
    options: [choix('ambiance', 'Ambiance', ['Peu importe', 'Céramique artisanale', 'Verre coloré', 'Laiton', 'Bois & naturel'])],
  },

  // ----- Coin repas -----
  {
    id: 'table-manger', nom: 'Table à manger', zone: 'repas',
    options: [
      choix('places', 'Nombre de places', ['2 places', '4 places', '6 places', '8 places'], '4 places'),
      choix('forme', 'Forme', ['Rectangulaire', 'Ronde', 'Carrée']),
      choix('extensible', 'Extensible', ['Non', 'Oui (rallonge)']),
      couleur('matiere', 'Plateau', ['Bois massif clair', 'Chêne', 'Noyer', 'Bois foncé', 'Blanc', 'Noir', 'Verre', 'Marbre', 'Travertin']),
      style(),
    ],
  },
  {
    id: 'chaise', nom: 'Chaise', zone: 'repas', quantiteDefaut: 4,
    options: [
      choix('type', 'Type', ['Scandinave', 'Bistrot', 'Coque', 'Cannée / paillée', 'Tapissée', 'Industrielle', 'Pliante']),
      couleur('matiere', 'Matière / couleur', ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Blanc', 'Noir', 'Métal noir', 'Cannage', 'Gris', 'Vert sauge', 'Terracotta', 'Moutarde', 'Bleu nuit', 'Transparent']),
      choix('assorties', 'Assortiment', ['Toutes identiques', 'Dépareillées (esprit vintage)']),
    ],
  },
  {
    id: 'tabouret-bar', nom: 'Tabouret de bar', zone: 'repas', quantiteDefaut: 2,
    options: [choix('hauteur', 'Hauteur', ['Bar (≈ 75 cm)', 'Plan de travail (≈ 65 cm)']), couleur('matiere', 'Matière / couleur', ['Bois clair', 'Noyer', 'Métal noir', 'Cannage', 'Blanc', 'Gris', 'Cognac']), choix('dossier', 'Dossier', ['Sans dossier', 'Avec dossier'])],
  },
  {
    id: 'banc', nom: 'Banc', zone: 'repas',
    options: [choix('longueur', 'Longueur', ['≈ 1 m', '≈ 1,4 m', '≈ 1,8 m'], '≈ 1,4 m'), couleur('matiere', 'Matière', ['Bois clair', 'Chêne', 'Noyer', 'Métal noir', 'Blanc'])],
  },
  {
    id: 'suspension-repas', nom: 'Suspension au-dessus de la table', zone: 'repas',
    options: [choix('type', 'Type', ['Rotin', 'Globe en verre', 'Métal', 'Papier', 'Lustre vintage', 'Barre de spots']), couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Noir')],
  },
  {
    id: 'vaisselier', nom: 'Vaisselier / meuble haut', zone: 'repas',
    options: [couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Chêne'), choix('vitrine', 'Portes', ['Vitrées', 'Pleines']), style('Vintage')],
  },

  // ----- Cuisine -----
  {
    id: 'refrigerateur', nom: 'Réfrigérateur', zone: 'cuisine',
    options: [choix('type', 'Type', ['Combiné avec congélateur', 'Table top (sous plan)', 'Américain', 'Encastrable']), couleur('couleur', 'Couleur', COULEURS_ELECTRO)],
  },
  {
    id: 'congelateur', nom: 'Congélateur', zone: 'cuisine',
    options: [choix('type', 'Type', ['Table top (tiroirs)', 'Armoire', 'Coffre']), couleur('couleur', 'Couleur', COULEURS_ELECTRO)],
  },
  {
    id: 'plaques', nom: 'Plaques de cuisson', zone: 'cuisine',
    options: [choix('type', 'Type', ['Induction', 'Vitrocéramique', 'Gaz']), choix('feux', 'Feux', ['2 feux', '3 feux', '4 feux'], '4 feux'), choix('pose', 'Pose', ['Encastrées', 'Posables'])],
  },
  {
    id: 'four', nom: 'Four', zone: 'cuisine',
    options: [choix('type', 'Type', ['Encastrable', 'Posable (mini-four)', 'Combiné micro-ondes']), couleur('couleur', 'Couleur', COULEURS_ELECTRO, 'Noir')],
  },
  {
    id: 'micro-ondes', nom: 'Micro-ondes', zone: 'cuisine',
    options: [choix('type', 'Type', ['Simple', 'Grill', 'Combiné (four)']), couleur('couleur', 'Couleur', COULEURS_ELECTRO)],
  },
  { id: 'hotte', nom: 'Hotte', zone: 'cuisine', options: [choix('type', 'Type', ['Décorative', 'Casquette', 'Intégrée']), couleur('couleur', 'Couleur', COULEURS_ELECTRO, 'Inox')] },
  {
    id: 'lave-vaisselle', nom: 'Lave-vaisselle', zone: 'cuisine',
    options: [choix('taille', 'Taille', ['60 cm', '45 cm (compact)', 'Posable (mini)']), choix('pose', 'Pose', ['Encastrable', 'Pose libre'])],
  },
  { id: 'cafetiere', nom: 'Machine à café', zone: 'cuisine', options: [choix('type', 'Type', ['Filtre', 'Expresso broyeur', 'Capsules', 'Italienne'])] },
  { id: 'bouilloire', nom: 'Bouilloire', zone: 'cuisine', options: [couleur('couleur', 'Couleur', ['Blanc', 'Inox', 'Noir', 'Crème', 'Vert sauge'])] },
  { id: 'grille-pain', nom: 'Grille-pain', zone: 'cuisine', options: [couleur('couleur', 'Couleur', ['Blanc', 'Inox', 'Noir', 'Crème'])] },
  { id: 'petit-electro', nom: 'Robot / mixeur', zone: 'cuisine', options: [choix('type', 'Type', ['Mixeur plongeant', 'Blender', 'Robot multifonction', 'Batteur'])] },
  { id: 'poubelle', nom: 'Poubelle de cuisine', zone: 'cuisine', options: [choix('tri', 'Tri', ['Simple', 'Double tri']), couleur('couleur', 'Couleur', ['Inox', 'Blanc', 'Noir'])] },
  { id: 'ilot', nom: 'Îlot / desserte de cuisine', zone: 'cuisine', options: [choix('type', 'Type', ['Desserte à roulettes', 'Petit îlot', 'Étagère de rangement']), couleur('finition', 'Finition', FINITIONS_MEUBLE)] },

  // ----- Chambre -----
  {
    id: 'lit', nom: 'Lit', zone: 'chambre',
    options: [
      choix('taille', 'Taille', TAILLES_LIT, '140 × 190'),
      choix('type', 'Type', ['Lit classique', 'Lit coffre (rangement)', 'Lit escamotable', 'Mezzanine', 'Banquette / gigogne']),
      choix('tete', 'Tête de lit', ['Bois', 'Tissu', 'Cannage', 'Métal', 'Sans']),
      couleur('finition', 'Finition', ['Bois clair', 'Chêne', 'Noyer', 'Bois foncé', 'Blanc', 'Noir', 'Gris clair', 'Beige', 'Vert sauge', 'Bleu nuit']),
    ],
  },
  {
    id: 'matelas', nom: 'Matelas', zone: 'chambre',
    options: [choix('taille', 'Taille', TAILLES_LIT, '140 × 190'), choix('fermete', 'Fermeté', ['Équilibré', 'Ferme', 'Souple']), choix('type', 'Type', ['Mousse', 'Ressorts', 'Latex', 'Peu importe'], 'Peu importe')],
  },
  { id: 'sommier', nom: 'Sommier', zone: 'chambre', options: [choix('taille', 'Taille', TAILLES_LIT, '140 × 190'), choix('type', 'Type', ['À lattes', 'Tapissier', 'Avec pieds'])] },
  {
    id: 'linge-lit', nom: 'Linge de lit (couette, oreillers, housses)', zone: 'chambre',
    options: [choix('taille', 'Taille', TAILLES_LIT, '140 × 190'), couleur('couleur', 'Couleur', COULEURS_LINGE), choix('matiere', 'Matière', ['Coton', 'Lin lavé', 'Percale', 'Gaze de coton'])],
  },
  {
    id: 'chevet', nom: 'Table de chevet', zone: 'chambre', quantiteDefaut: 2,
    options: [choix('type', 'Type', ['Sur pieds', 'Avec tiroir', 'Suspendue', 'Tabouret', 'En rotin']), couleur('finition', 'Finition', FINITIONS_MEUBLE)],
  },
  {
    id: 'lampe-chevet', nom: 'Lampe de chevet', zone: 'chambre', quantiteDefaut: 2,
    options: [choix('type', 'Type', ['À poser', 'Applique murale', 'Baladeuse']), couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Laiton')],
  },
  {
    id: 'armoire', nom: 'Armoire / penderie', zone: 'chambre',
    options: [choix('taille', 'Taille', ['2 portes (≈ 1 m)', '3 portes (≈ 1,5 m)', 'Dressing ouvert']), choix('portes', 'Portes', ['Battantes', 'Coulissantes', 'Avec miroir']), couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Blanc'), style()],
  },
  {
    id: 'commode', nom: 'Commode', zone: 'chambre',
    options: [choix('tiroirs', 'Tiroirs', ['3 tiroirs', '4 tiroirs', '6 tiroirs (large)']), couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Chêne'), style('Vintage')],
  },
  { id: 'portant', nom: 'Portant à vêtements', zone: 'chambre', options: [couleur('matiere', 'Matière', ['Métal noir', 'Bois clair', 'Laiton', 'Chromé'])] },
  { id: 'miroir-pied', nom: 'Miroir sur pied', zone: 'chambre', options: [couleur('cadre', 'Cadre', ['Bois clair', 'Noir', 'Laiton', 'Blanc', 'Rotin'])] },
  { id: 'coiffeuse', nom: 'Coiffeuse', zone: 'chambre', options: [couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Blanc')] },
  {
    id: 'tapis-chambre', nom: 'Tapis de chambre', zone: 'chambre',
    options: [choix('taille', 'Taille', ['Descente de lit (60 × 110)', 'Moyen (160 × 230)', 'Grand (200 × 300)'], 'Moyen (160 × 230)'), couleur('couleur', 'Couleur', ['Crème', 'Beige', 'Jute', 'Gris clair', 'Terracotta', 'Vert sauge', 'Bleu nuit', 'Rose poudré'])],
  },
  { id: 'rideaux-occultants', nom: 'Rideaux occultants', zone: 'chambre', options: [couleur('couleur', 'Couleur', COULEURS_LINGE, 'Gris clair'), choix('type', 'Type', ['Rideaux', 'Store occultant', 'Rideaux + voilage'])] },
  { id: 'lit-parapluie', nom: 'Lit bébé / parapluie', zone: 'chambre', options: [choix('type', 'Type', ['Lit parapluie', 'Lit bébé à barreaux'])] },

  // ----- Bureau -----
  {
    id: 'bureau', nom: 'Bureau', zone: 'bureau',
    options: [choix('taille', 'Taille', ['Compact (≈ 1 m)', 'Standard (≈ 1,2 m)', 'Grand (≈ 1,4 m)'], 'Standard (≈ 1,2 m)'), choix('type', 'Type', ['Plateau sur pieds', 'Avec tiroirs', 'Secrétaire', 'Assis-debout']), couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Chêne')],
  },
  {
    id: 'chaise-bureau', nom: 'Chaise de bureau', zone: 'bureau',
    options: [choix('type', 'Type', ['Ergonomique à roulettes', 'Chaise classique', 'Tabouret ergonomique']), couleur('couleur', 'Couleur', ['Noir', 'Gris', 'Blanc', 'Beige', 'Cognac', 'Vert sauge'])],
  },
  { id: 'lampe-bureau', nom: 'Lampe de bureau', zone: 'bureau', options: [couleur('couleur', 'Couleur', COULEURS_LUMINAIRE, 'Noir'), choix('type', 'Type', ['Architecte', 'Champignon', 'Banquier'])] },
  { id: 'caisson', nom: 'Caisson de rangement', zone: 'bureau', options: [couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Blanc'), choix('roulettes', 'Roulettes', ['Avec', 'Sans'])] },
  { id: 'etagere-bureau', nom: 'Étagère de bureau', zone: 'bureau', options: [couleur('finition', 'Finition', FINITIONS_MEUBLE), choix('hauteur', 'Hauteur', ['Basse (≈ 1 m)', 'Haute (≈ 2 m)'])] },

  // ----- Salle de bains -----
  { id: 'lave-linge', nom: 'Lave-linge', zone: 'sdb', options: [choix('chargement', 'Chargement', ['Frontal', 'Par le dessus']), choix('capacite', 'Capacité', ['7 kg', '8 kg', '9 kg et plus'], '8 kg')] },
  { id: 'seche-linge', nom: 'Sèche-linge', zone: 'sdb', options: [choix('type', 'Type', ['Pompe à chaleur', 'Condensation', 'Lavante-séchante (2 en 1)'])] },
  { id: 'meuble-vasque', nom: 'Meuble sous-vasque', zone: 'sdb', options: [couleur('finition', 'Finition', ['Bois clair', 'Chêne', 'Blanc', 'Noir', 'Teck'])] },
  { id: 'colonne-sdb', nom: 'Colonne / étagère de rangement', zone: 'sdb', options: [couleur('finition', 'Finition', ['Bois clair', 'Bambou', 'Blanc', 'Noir', 'Teck'])] },
  { id: 'miroir-sdb', nom: 'Miroir de salle de bains', zone: 'sdb', options: [choix('forme', 'Forme', ['Rond', 'Rectangulaire', 'Armoire de toilette']), choix('eclairage', 'Éclairage', ['Sans', 'Avec éclairage intégré'])] },
  { id: 'panier-linge', nom: 'Panier à linge', zone: 'sdb', options: [couleur('matiere', 'Matière', ['Osier', 'Rotin', 'Bambou', 'Blanc', 'Gris'])] },
  { id: 'tapis-bain', nom: 'Tapis de bain', zone: 'sdb', options: [couleur('couleur', 'Couleur', COULEURS_LINGE)] },
  { id: 'etendoir', nom: 'Étendoir à linge', zone: 'sdb', options: [choix('type', 'Type', ['Sur pieds', 'Mural', 'Tour'])] },

  // ----- Entrée -----
  { id: 'meuble-chaussures', nom: 'Meuble à chaussures', zone: 'entree', options: [couleur('finition', 'Finition', FINITIONS_MEUBLE, 'Blanc'), choix('type', 'Type', ['Fermé', 'Ouvert', 'Banc à chaussures'])] },
  { id: 'porte-manteau', nom: 'Porte-manteau', zone: 'entree', options: [choix('type', 'Type', ['Sur pied', 'Mural (patères)']), couleur('matiere', 'Matière', ['Bois clair', 'Noyer', 'Métal noir', 'Laiton'])] },
  { id: 'miroir-entree', nom: "Miroir d'entrée", zone: 'entree', options: [choix('forme', 'Forme', ['Rond', 'Rectangulaire', 'Pleine hauteur']), couleur('cadre', 'Cadre', ['Laiton', 'Noir', 'Bois clair', 'Chromé'])] },
  { id: 'vide-poche', nom: 'Vide-poche & boîte à clés', zone: 'entree', options: [choix('ambiance', 'Matière', ['Céramique', 'Bois', 'Laiton', 'Peu importe'])] },

  // ----- Linge & maison (listés, pas dessinés sur le plan) -----
  { id: 'vaisselle', nom: 'Vaisselle (assiettes, bols)', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes'), choix('style', 'Style', ['Blanc classique', 'Grès coloré', 'Vintage dépareillé', 'Peu importe'])] },
  { id: 'verres-tasses', nom: 'Verres & tasses', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes')] },
  { id: 'couverts', nom: 'Couverts', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '4 personnes'), choix('finition', 'Finition', ['Inox', 'Doré', 'Noir', 'Manche bois'])] },
  { id: 'ustensiles', nom: 'Casseroles, poêles & ustensiles', zone: 'maison', options: [choix('compatibilite', 'Compatibles', ['Induction', 'Tous feux'])] },
  { id: 'linge-cuisine', nom: 'Torchons & linge de table', zone: 'maison', options: [couleur('couleur', 'Couleur', COULEURS_LINGE)] },
  { id: 'linge-toilette', nom: 'Linge de toilette (serviettes)', zone: 'maison', options: [choix('personnes', 'Pour', PERSONNES, '2 personnes'), couleur('couleur', 'Couleur', COULEURS_LINGE)] },
  { id: 'oreillers-couettes', nom: 'Couettes & oreillers supplémentaires', zone: 'maison', options: [choix('taille', 'Taille', TAILLES_LIT, '140 × 190')] },
  { id: 'aspirateur', nom: 'Aspirateur', zone: 'maison', options: [choix('type', 'Type', ['Balai sans fil', 'Traîneau', 'Robot'])] },
  { id: 'kit-entretien', nom: "Kit d'entretien (balai, serpillière, seau)", zone: 'maison', options: [] },
  { id: 'fer-repasser', nom: 'Fer & planche à repasser', zone: 'maison', options: [choix('type', 'Type', ['Fer + planche', 'Défroisseur vapeur'])] },
  { id: 'seche-cheveux', nom: 'Sèche-cheveux', zone: 'maison', options: [] },
  { id: 'ventilateur', nom: 'Ventilateur', zone: 'maison', options: [choix('type', 'Type', ['Sur pied', 'Colonne', 'De table'])] },
  { id: 'chauffage-appoint', nom: "Chauffage d'appoint", zone: 'maison', options: [choix('type', 'Type', ['Bain d’huile', 'Soufflant', 'Radiant'])] },
  { id: 'detecteur-fumee', nom: 'Détecteur de fumée', zone: 'maison', options: [] },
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
export const MINIMUM_MEUBLE: { id: string; parChambre?: boolean; quantite?: number }[] = [
  { id: 'lit', parChambre: true },
  { id: 'matelas', parChambre: true },
  { id: 'linge-lit', parChambre: true },
  { id: 'rideaux-occultants', parChambre: true },
  { id: 'plaques' },
  { id: 'micro-ondes' },
  { id: 'refrigerateur' },
  { id: 'vaisselle' },
  { id: 'verres-tasses' },
  { id: 'couverts' },
  { id: 'ustensiles' },
  { id: 'table-manger' },
  { id: 'chaise', quantite: 4 },
  { id: 'bibliotheque' },
  { id: 'suspension-salon' },
  { id: 'lampe-chevet', parChambre: true, quantite: 2 },
  { id: 'kit-entretien' },
  { id: 'aspirateur' },
];
