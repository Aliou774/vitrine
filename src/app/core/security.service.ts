import { Injectable, inject, signal, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Firestore, deleteDoc, doc, getDoc, serverTimestamp, setDoc } from '@angular/fire/firestore';
import { hashSecret, newRecoveryKey, normalizeRecoveryKey, randomHex } from './crypto';

export type LockState = 'unknown' | 'setup' | 'locked' | 'unlocked';

const UNLOCK_HOURS = 12;

/**
 * Code secret de l'administrateur (2e facteur après le mot de passe).
 *
 *  codeSalts/{uid} → { salt }                         lisible par l'admin
 *  codes/{uid}     → { hash, recoveryHash, … }        illisible par tous (read: false)
 *  unlock/{uid}    → { proof, authTime, at }          preuve liée à LA session en cours
 *
 * Les règles Firestore comparent la preuve au hachage enregistré et n'accordent les droits
 * d'administration qu'à une session déverrouillée (même auth_time, moins de 12 h).
 * Un mot de passe seul ne donne donc accès à aucune donnée.
 */
@Injectable({ providedIn: 'root' })
export class SecurityService {
  private auth = inject(Auth);
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);

  readonly state = signal<LockState>('unknown');

  private ctx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  private uid(): string {
    const u = this.auth.currentUser;
    if (!u || u.isAnonymous) throw { code: 'not-signed-in' };
    return u.uid;
  }

  private async authTime(): Promise<number> {
    const r = await this.auth.currentUser!.getIdTokenResult();
    return Math.floor(new Date(r.authTime).getTime() / 1000);
  }

  private async salt(uid: string): Promise<string | null> {
    const s = await this.ctx(() => getDoc(doc(this.fs, 'codeSalts', uid)));
    return s.exists() ? (s.get('salt') as string) : null;
  }

  /** Détermine l'état : code à créer, session verrouillée ou déjà déverrouillée */
  async refresh(): Promise<LockState> {
    try {
      const uid = this.uid();
      if (!(await this.salt(uid))) return this.set('setup');
      try {
        const u = await this.ctx(() => getDoc(doc(this.fs, 'unlock', uid)));
        const at = u.get('at')?.toMillis?.() ?? 0;
        const fresh = Date.now() - at < UNLOCK_HOURS * 3_600_000;
        return this.set(u.exists() && u.get('authTime') === (await this.authTime()) && fresh ? 'unlocked' : 'locked');
      } catch {
        return this.set('locked'); // lecture refusée : session différente
      }
    } catch {
      return this.set('unknown');
    }
  }

  /** Vérifie le code : l'écriture n'est acceptée par les règles que si le hachage correspond */
  async unlock(code: string): Promise<void> {
    const uid = this.uid();
    const salt = await this.salt(uid);
    if (!salt) throw { code: 'no-code' };
    const proof = await hashSecret(code, salt);
    const authTime = await this.authTime();
    try {
      await this.ctx(() => setDoc(doc(this.fs, 'unlock', uid), { proof, authTime, at: serverTimestamp() }));
    } catch {
      throw { code: 'bad-code' };
    }
    this.state.set('unlocked');
  }

  /** Première configuration : crée le code et renvoie la clé de secours (affichée une seule fois) */
  async setup(code: string): Promise<string> {
    const uid = this.uid();
    const salt = randomHex(16);
    const recovery = newRecoveryKey();
    await this.ctx(() => setDoc(doc(this.fs, 'codeSalts', uid), { salt }));
    const recoveryKey = await this.writeCodes(uid, salt, code, recovery, null);
    // la session qui vient de créer le code est déverrouillée directement
    await this.unlock(code);
    return recoveryKey;
  }

  /** Code oublié : la clé de secours permet d'en définir un nouveau (et génère une nouvelle clé) */
  async recover(recoveryKey: string, newCode: string): Promise<string> {
    const uid = this.uid();
    const salt = await this.salt(uid);
    if (!salt) throw { code: 'no-code' };
    const proof = await hashSecret(normalizeRecoveryKey(recoveryKey), salt);
    try {
      return await this.writeCodes(uid, salt, newCode, newRecoveryKey(), proof);
    } catch {
      throw { code: 'bad-recovery' };
    }
  }

  /** Session déverrouillée : changer le code (la clé de secours est renouvelée) */
  async change(newCode: string): Promise<string> {
    const uid = this.uid();
    const salt = (await this.salt(uid))!;
    return this.writeCodes(uid, salt, newCode, newRecoveryKey(), null);
  }

  private async writeCodes(uid: string, salt: string, code: string, recovery: string, recoveryProof: string | null) {
    const hash = await hashSecret(code, salt);
    const recoveryHash = await hashSecret(normalizeRecoveryKey(recovery), salt);
    const data: Record<string, unknown> = { hash, recoveryHash, updatedAt: serverTimestamp() };
    if (recoveryProof) data['recoveryProof'] = recoveryProof;
    await this.ctx(() => setDoc(doc(this.fs, 'codes', uid), data));
    return recovery;
  }

  /** À la déconnexion : supprime la preuve de déverrouillage */
  async lock() {
    try {
      const uid = this.uid();
      await this.ctx(() => deleteDoc(doc(this.fs, 'unlock', uid)));
    } catch {}
    this.state.set('unknown');
  }

  private set(s: LockState) {
    this.state.set(s);
    return s;
  }
}

export function codeIssue(code: string): string | null {
  if (code.length < 6) return 'Le code doit contenir au moins 6 caractères.';
  if (/^(\d)\1+$/.test(code) || ['123456', '1234567', '12345678', '000000', 'azerty', 'password'].includes(code.toLowerCase()))
    return 'Ce code est trop facile à deviner.';
  return null;
}
