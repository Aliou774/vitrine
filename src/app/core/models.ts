import { Timestamp } from '@angular/fire/firestore';

/** admin = compte e-mail ; visitor = session anonyme d'un visiteur ; none = compte sans rôle */
export type Role = 'admin' | 'visitor' | 'none';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  organization?: string;
  role: Role;
  createdAt?: Timestamp;
}

/** private = coffre administratif (admin seul) ; public = vitrine du CV (sur ticket) */
export type DocCategory = 'private' | 'public';

export interface DocType {
  value: string;
  label: string;
}

export const PRIVATE_TYPES: DocType[] = [
  { value: 'bulletin', label: 'Bulletin de notes' },
  { value: 'nationalite', label: 'Certificat de nationalité' },
  { value: 'naissance', label: 'Extrait de naissance' },
  { value: 'cni', label: "Carte d'identité nationale" },
  { value: 'passeport', label: 'Passeport' },
  { value: 'residence', label: 'Certificat de résidence' },
  { value: 'autre-admin', label: 'Autre document administratif' },
];

export const PUBLIC_TYPES: DocType[] = [
  { value: 'diplome', label: 'Diplôme' },
  { value: 'certificat', label: 'Certificat' },
  { value: 'attestation', label: 'Attestation' },
  { value: 'recommandation', label: 'Lettre de recommandation' },
  { value: 'autre-cv', label: 'Autre' },
];

export function typeLabel(value: string): string {
  return [...PRIVATE_TYPES, ...PUBLIC_TYPES].find((t) => t.value === value)?.label ?? value;
}

export interface VaultDocument {
  id: string;
  title: string;
  category: DocCategory;
  type: string;
  issuer?: string;
  issuedOn?: string; // AAAA-MM-JJ
  fileName: string;
  chunkCount: number;
  size: number;
  uploadedAt?: Timestamp;
  /** document privé publié aussi dans Publiques */
  shared?: boolean;
}

export type TicketStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface Ticket {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  organization?: string;
  reason: string;
  /** secret aléatoire : inclus dans le lien envoyé au visiteur à la validation */
  key: string;
  status: TicketStatus;
  durationHours?: number;
  createdAt?: Timestamp;
  decidedAt?: Timestamp;
  expiresAt?: Timestamp;
}

/**
 * access/{uid} — relie une session visiteur (anonyme) à un droit d'accès :
 *  kind 'ticket' → ref = id du ticket ; kind 'share' → ref = id du lien de partage.
 * Créé par le visiteur avec la clé secrète reçue ; vérifié par les règles à chaque lecture.
 */
export interface AccessGrant {
  id?: string;
  kind: 'ticket' | 'share';
  ref: string;
  key: string;
  claimedAt?: Timestamp;
}

/** shares/{id} — lien de partage d'un CV (QR code), sans demande de ticket */
export interface Share {
  id: string;
  label: string;
  cvId: string;
  key: string;
  active: boolean;
  expiresAt: Timestamp;
  createdAt?: Timestamp;
}

/* ------------------------------------------------------------------ CV */

export interface CvExperience {
  role: string;
  company: string;
  location: string;
  start: string;
  end: string;
  description: string;
}
export interface CvEducation {
  degree: string;
  school: string;
  location: string;
  start: string;
  end: string;
  details: string;
}
export interface CvSkill {
  name: string;
  level: number; // 1 → 5
}
export interface CvLanguage {
  name: string;
  level: string;
}
export interface CvCertification {
  name: string;
  issuer: string;
  year: string;
}
export interface CvProject {
  name: string;
  description: string;
  link: string;
}

export interface CvData {
  firstName: string;
  lastName: string;
  title: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  linkedin: string;
  github: string;
  summary: string;
  experiences: CvExperience[];
  education: CvEducation[];
  skills: CvSkill[];
  languages: CvLanguage[];
  certifications: CvCertification[];
  projects: CvProject[];
  interests: string;
}

/** cvs/{id} — un CV par cible (étiquette : ARTP, génie civil, développeur…) */
export interface Cv {
  id: string;
  label: string;
  template: string;
  accent: string;
  photo: string; // data URL JPEG redimensionnée (pas de Storage)
  data: CvData;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/* --------------------------------------------------------------- Galerie */

/** albums/{id} — un dossier par événement (formation, soutenance, JOJ, forum…) */
export interface Album {
  id: string;
  title: string;
  date: string; // AAAA-MM-JJ
  place: string;
  description: string;
  visibility: 'public' | 'private';
  coverId?: string;
  coverThumb?: string; // miniature JPEG (data URL)
  photoCount: number;
  videoCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/**
 * media/{id} — photo ou vidéo d'un dossier. Le fichier est stocké en morceaux de 900 Ko
 * dans media/{id}/chunks/{n} ; `public` reprend la visibilité du dossier (requis par les règles).
 */
export interface MediaItem {
  id: string;
  albumId: string;
  kind: 'photo' | 'video';
  public: boolean;
  caption: string;
  order: number;
  mime: string;
  size: number;
  width: number;
  height: number;
  duration?: number;
  thumb: string;
  chunkCount: number;
  createdAt?: Timestamp;
}

export function emptyCvData(): CvData {
  return {
    firstName: '',
    lastName: '',
    title: '',
    email: '',
    phone: '',
    address: '',
    website: '',
    linkedin: '',
    github: '',
    summary: '',
    experiences: [],
    education: [],
    skills: [],
    languages: [],
    certifications: [],
    projects: [],
    interests: '',
  };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}
