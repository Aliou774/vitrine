import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { SecurityService } from './security.service';

/**
 * Administration : compte admin ET session déverrouillée par le code secret.
 * (Les règles Firestore imposent la même condition côté serveur.)
 */
export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const security = inject(SecurityService);
  const router = inject(Router);
  const p = await firstValueFrom(auth.firstProfile());
  if (p?.role !== 'admin') {
    if (p?.role === 'none') await auth.logout();
    return router.parseUrl('/connexion');
  }
  const state = security.state() === 'unlocked' ? 'unlocked' : await security.refresh();
  return state === 'unlocked' ? true : router.parseUrl('/verification');
};

/** Page du code secret : uniquement après le mot de passe */
export const verifyGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const p = await firstValueFrom(auth.firstProfile());
  return p?.role === 'admin' ? true : router.parseUrl('/connexion');
};

/** Page de connexion : un admin déjà déverrouillé va directement au tableau de bord */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const security = inject(SecurityService);
  const router = inject(Router);
  const p = await firstValueFrom(auth.firstProfile());
  if (p?.role === 'admin') {
    const state = await security.refresh();
    return router.parseUrl(state === 'unlocked' ? '/admin' : '/verification');
  }
  if (p?.role === 'none') await auth.logout();
  return true;
};
