import { Injectable, computed, inject, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  Auth,
  authState,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
} from '@angular/fire/auth';
import { Firestore, doc, docData, getDoc } from '@angular/fire/firestore';
import { Observable, filter, firstValueFrom, from, map, of, shareReplay, switchMap, take } from 'rxjs';
import { UserProfile } from './models';
import { SecurityService } from './security.service';


@Injectable({ providedIn: 'root' })
export class AuthService {
  private auth = inject(Auth);
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);
  private security = inject(SecurityService);

  constructor() {
    this.auth.languageCode = 'fr';
  }

  /** null = personne ; visitor = session anonyme ; admin = compte administrateur */
  readonly profile$: Observable<UserProfile | null> = authState(this.auth).pipe(
    switchMap((user) => {
      if (!user) return of(null);
      if (user.isAnonymous) {
        return of<UserProfile>({ uid: user.uid, email: '', displayName: 'Visiteur', role: 'visitor' });
      }
      return runInInjectionContext(this.injector, () =>
        docData(doc(this.fs, 'users', user.uid)) as Observable<UserProfile | undefined>,
      ).pipe(
        map(
          (p) =>
            ({
              uid: user.uid,
              email: user.email ?? '',
              displayName: p?.displayName || user.email || '',
              role: p?.role === 'admin' ? 'admin' : 'none',
            }) as UserProfile,
        ),
      );
    }),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  readonly profile = toSignal(this.profile$, { initialValue: undefined });
  readonly isAdmin = computed(() => this.profile()?.role === 'admin');
  readonly isVisitor = computed(() => this.profile()?.role === 'visitor');

  /**
   * Profil correspondant à l'utilisateur Firebase ACTUEL.
   * (Sans ce filtre, juste après une connexion, la dernière valeur mémorisée — « déconnecté » —
   * pouvait être lue et renvoyer vers la page de connexion.)
   */
  firstProfile(): Observable<UserProfile | null> {
    return from(this.auth.authStateReady()).pipe(
      switchMap(() =>
        this.profile$.pipe(
          filter((p) => p !== undefined && (p?.uid ?? null) === (this.auth.currentUser?.uid ?? null)),
          take(1),
        ),
      ),
    );
  }

  /* ------------------------------------------------------------------ admin */

  /** Connexion administrateur : e-mail + mot de passe, réservée au compte dont role == 'admin' */
  async adminLogin(email: string, password: string): Promise<void> {
    const cred = await signInWithEmailAndPassword(this.auth, email.trim().toLowerCase(), password);
    const snap = await runInInjectionContext(this.injector, () => getDoc(doc(this.fs, 'users', cred.user.uid)));
    if (!snap.exists() || snap.get('role') !== 'admin') {
      await signOut(this.auth);
      throw { code: 'not-admin' };
    }
    // attend que l'état « connecté » soit propagé avant d'ouvrir la page du code secret
    await firstValueFrom(this.firstProfile());
  }

  resetPassword(email: string) {
    return sendPasswordResetEmail(this.auth, email.trim());
  }

  /* --------------------------------------------------------------- visiteur */

  /** Session anonyme du visiteur (aucun compte à créer). Renvoie l'uid. */
  async ensureVisitor(): Promise<string> {
    const u = this.auth.currentUser ?? (await this.auth.authStateReady().then(() => this.auth.currentUser));
    if (u?.isAnonymous) return u.uid;
    if (u) await signOut(this.auth); // un admin connecté qui teste le parcours visiteur
    const cred = await signInAnonymously(this.auth);
    return cred.user.uid;
  }

  /** Déconnexion complète : preuve de déverrouillage supprimée, session fermée */
  async logout() {
    await this.security.lock();
    await signOut(this.auth);
    // attend que l'état « déconnecté » soit propagé avant toute navigation
    await firstValueFrom(this.profile$.pipe(filter((p) => p === null)));
  }
}

/** Traduit les codes d'erreur Firebase en messages lisibles */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const messages: Record<string, string> = {
    'auth/invalid-email': 'Adresse e-mail invalide.',
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
    'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
    'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
    'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
    'auth/network-request-failed': 'Problème de connexion réseau.',
    'auth/quota-exceeded': "Limite quotidienne d'envoi de liens atteinte (5 par jour sur l'offre gratuite). Réessayez demain.",
    'auth/operation-not-allowed':
      "Méthode de connexion non activée dans Firebase (Authentication → Méthodes de connexion).",
    'auth/admin-restricted-operation':
      "Connexion anonyme non activée dans Firebase (Authentication → Méthodes de connexion → Anonyme).",
    'auth/unauthorized-continue-uri':
      "Ce domaine n'est pas autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).",
    'auth/invalid-action-code': 'Ce lien a déjà été utilisé ou a expiré. Recommencez la connexion.',
    'auth/expired-action-code': 'Ce lien a expiré. Recommencez la connexion.',
    'not-admin': "Ce compte n'a pas accès à l'administration.",
    'permission-denied': "Vous n'avez pas les droits pour cette action.",
  };
  return messages[code] ?? 'Une erreur est survenue. Réessayez.';
}
