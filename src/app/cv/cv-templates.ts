export type CvSectionId =
  | 'contact'
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'certifications'
  | 'projects'
  | 'interests';

export type CvLayout = 'sidebar-left' | 'sidebar-right' | 'single' | 'banner';

export interface CvTemplate {
  id: string;
  name: string;
  description: string;
  layout: CvLayout;
  /** colonne latérale (ou colonne droite du bandeau) */
  side: CvSectionId[];
  main: CvSectionId[];
}

export const CV_TEMPLATES: CvTemplate[] = [
  {
    id: 'dakar',
    name: 'Dakar',
    description: 'Colonne marine et or, photo ronde',
    layout: 'sidebar-left',
    side: ['contact', 'skills', 'languages', 'interests'],
    main: ['summary', 'experience', 'education', 'certifications', 'projects'],
  },
  {
    id: 'classique',
    name: 'Classique',
    description: 'Sobre et académique, titres à empattements',
    layout: 'single',
    side: [],
    main: ['summary', 'experience', 'education', 'certifications', 'skills', 'languages', 'projects', 'interests'],
  },
  {
    id: 'moderne',
    name: 'Moderne',
    description: 'Bandeau coloré, deux colonnes',
    layout: 'banner',
    side: ['contact', 'education', 'skills', 'languages', 'interests'],
    main: ['summary', 'experience', 'certifications', 'projects'],
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Beaucoup d’air, filets fins',
    layout: 'single',
    side: [],
    main: ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'projects', 'interests'],
  },
  {
    id: 'chronologie',
    name: 'Chronologie',
    description: 'Parcours sur une frise verticale',
    layout: 'sidebar-right',
    side: ['contact', 'skills', 'languages', 'certifications', 'interests'],
    main: ['summary', 'experience', 'education', 'projects'],
  },
  {
    id: 'executif',
    name: 'Exécutif',
    description: 'En-tête sombre, photo carrée, très structuré',
    layout: 'banner',
    side: ['contact', 'skills', 'languages', 'certifications', 'interests'],
    main: ['summary', 'experience', 'education', 'projects'],
  },
  {
    id: 'tech',
    name: 'Tech',
    description: 'Pour développeurs : police code, barres de niveau',
    layout: 'sidebar-left',
    side: ['contact', 'skills', 'languages', 'interests'],
    main: ['summary', 'experience', 'projects', 'education', 'certifications'],
  },
  {
    id: 'elegant',
    name: 'Élégant',
    description: 'Fond ivoire, filets dorés, centré',
    layout: 'sidebar-left',
    side: ['contact', 'skills', 'languages', 'interests'],
    main: ['summary', 'experience', 'education', 'certifications', 'projects'],
  },
  {
    id: 'compact',
    name: 'Compact',
    description: 'Dense, idéal pour un long parcours',
    layout: 'sidebar-right',
    side: ['contact', 'education', 'skills', 'languages', 'certifications', 'interests'],
    main: ['summary', 'experience', 'projects'],
  },
  {
    id: 'creatif',
    name: 'Créatif',
    description: 'Forme graphique, nom en grand',
    layout: 'sidebar-right',
    side: ['contact', 'skills', 'languages', 'interests'],
    main: ['summary', 'experience', 'education', 'certifications', 'projects'],
  },
];

export interface CvAccent {
  id: string;
  name: string;
  main: string;
  second: string;
}

export const CV_ACCENTS: CvAccent[] = [
  { id: 'navy', name: 'Marine & or', main: '#0B1E4A', second: '#C9A23F' },
  { id: 'emeraude', name: 'Émeraude', main: '#0F5D4A', second: '#D4A73B' },
  { id: 'bordeaux', name: 'Bordeaux', main: '#6B1E2E', second: '#C9A27A' },
  { id: 'ardoise', name: 'Ardoise', main: '#2F3B4C', second: '#5FA8D3' },
  { id: 'royal', name: 'Bleu roi', main: '#1D4ED8', second: '#F59E0B' },
  { id: 'terracotta', name: 'Terracotta', main: '#A3472D', second: '#E9C46A' },
  { id: 'violet', name: 'Prune', main: '#4C2A85', second: '#D9A6FF' },
  { id: 'noir', name: 'Noir', main: '#151515', second: '#B08D57' },
];

export function templateOf(id: string): CvTemplate {
  return CV_TEMPLATES.find((t) => t.id === id) ?? CV_TEMPLATES[0];
}

export function accentOf(id: string): CvAccent {
  return CV_ACCENTS.find((a) => a.id === id) ?? CV_ACCENTS[0];
}

export const SECTION_TITLES: Record<CvSectionId, string> = {
  contact: 'Contact',
  summary: 'Profil',
  experience: 'Expérience professionnelle',
  education: 'Formation',
  skills: 'Compétences',
  languages: 'Langues',
  certifications: 'Certifications',
  projects: 'Projets',
  interests: 'Centres d’intérêt',
};

export const LANGUAGE_LEVELS = ['Langue maternelle', 'Bilingue', 'Courant (C1)', 'Avancé (B2)', 'Intermédiaire (B1)', 'Notions (A2)'];

export const LABEL_SUGGESTIONS = ['ARTP — Télécoms', 'Génie civil', 'Développeur', 'Génie industriel', 'Réseaux & sécurité', 'Enseignement'];
