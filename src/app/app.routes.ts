import { Routes } from '@angular/router';
import { adminGuard, guestGuard, verifyGuard } from './core/guards';

export const routes: Routes = [
  {
    path: '',
    title: 'Vitrine — Documents & Certifications',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'connexion',
    title: 'Connexion — Vitrine',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/auth/login').then((m) => m.Login),
  },
  {
    path: 'verification',
    title: 'Code secret — Vitrine',
    canActivate: [verifyGuard],
    loadComponent: () => import('./pages/auth/verification').then((m) => m.Verification),
  },
  {
    path: 'recuperation',
    title: 'Récupérer mon compte — Vitrine',
    loadComponent: () => import('./pages/auth/recovery').then((m) => m.Recovery),
  },
  {
    path: 'demande',
    title: 'Demande de ticket — Vitrine',
    loadComponent: () => import('./pages/visitor/request').then((m) => m.RequestTicket),
  },
  {
    path: 'visite',
    title: 'Espace visiteur — Vitrine',
    loadComponent: () => import('./pages/visitor/visitor').then((m) => m.Visitor),
  },
  {
    path: 'cv/:id',
    title: 'CV & diplômes — Vitrine',
    loadComponent: () => import('./pages/share/share-page').then((m) => m.SharePage),
  },
  {
    path: 'admin',
    title: 'Administration — Vitrine',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/admin/admin').then((m) => m.Admin),
  },
  {
    path: 'admin/cv/:id',
    title: 'Éditeur de CV — Vitrine',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/cv-editor/cv-editor').then((m) => m.CvEditor),
  },
  { path: 'espace', redirectTo: 'visite' },
  { path: 'inscription', redirectTo: 'demande' },
  { path: '**', redirectTo: '' },
];
