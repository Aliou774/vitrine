import { Injectable, inject, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  collectionData,
  deleteDoc,
  doc,
  docData,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';
import { AccessGrant, Cv, CvData, Share, emptyCvData } from './models';
import { randomKey } from './crypto';
import { environment } from '../../environments/environment';

const byUpdated = <T extends { updatedAt?: Timestamp; createdAt?: Timestamp }>(a: T, b: T) =>
  ((b.updatedAt ?? b.createdAt)?.toMillis() ?? Date.now()) - ((a.updatedAt ?? a.createdAt)?.toMillis() ?? Date.now());

/** CV (cvs), liens de partage (shares) et accès cumulés (access) */
@Injectable({ providedIn: 'root' })
export class CvService {
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);

  private ctx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  /* -------------------------------------------------------------- CV */

  list(): Observable<Cv[]> {
    return this.ctx(() => collectionData(collection(this.fs, 'cvs'), { idField: 'id' }) as Observable<Cv[]>).pipe(
      map((l) => [...l].sort(byUpdated)),
    );
  }

  watch(id: string): Observable<Cv | undefined> {
    return this.ctx(() => docData(doc(this.fs, 'cvs', id), { idField: 'id' }) as Observable<Cv | undefined>);
  }

  async get(id: string): Promise<Cv | null> {
    const s = await this.ctx(() => getDoc(doc(this.fs, 'cvs', id)));
    return s.exists() ? ({ id: s.id, ...s.data() } as Cv) : null;
  }

  async create(label: string, from?: Cv): Promise<string> {
    const data: Omit<Cv, 'id'> = from
      ? { label, template: from.template, accent: from.accent, photo: from.photo, data: JSON.parse(JSON.stringify(from.data)) }
      : {
          label,
          template: 'dakar',
          accent: 'navy',
          photo: '',
          data: {
            ...emptyCvData(),
            firstName: environment.brand.owner.split(' ').slice(0, -1).join(' '),
            lastName: environment.brand.owner.split(' ').slice(-1)[0],
            email: environment.adminEmail,
          },
        };
    const ref = await this.ctx(() =>
      addDoc(collection(this.fs, 'cvs'), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    );
    return ref.id;
  }

  save(cv: Cv) {
    const { id, createdAt: _c, updatedAt: _u, ...rest } = cv;
    return this.ctx(() => setDoc(doc(this.fs, 'cvs', id), { ...rest, updatedAt: serverTimestamp() }, { merge: true }));
  }

  remove(id: string) {
    return this.ctx(() => deleteDoc(doc(this.fs, 'cvs', id)));
  }

  /* ---------------------------------------------------------- partage */

  shares(): Observable<Share[]> {
    return this.ctx(() => collectionData(collection(this.fs, 'shares'), { idField: 'id' }) as Observable<Share[]>).pipe(
      map((l) => [...l].sort(byUpdated)),
    );
  }

  watchShare(id: string): Observable<Share | undefined> {
    return this.ctx(() => docData(doc(this.fs, 'shares', id), { idField: 'id' }) as Observable<Share | undefined>);
  }

  /** days = 0 → sans limite (10 ans) */
  createShare(label: string, cvId: string, days: number) {
    const ms = (days > 0 ? days : 3650) * 86_400_000;
    return this.ctx(() =>
      addDoc(collection(this.fs, 'shares'), {
        label: label.trim(),
        cvId,
        key: randomKey(24),
        active: true,
        expiresAt: Timestamp.fromMillis(Date.now() + ms),
        createdAt: serverTimestamp(),
      }),
    );
  }

  setShareActive(s: Share, active: boolean) {
    return this.ctx(() => updateDoc(doc(this.fs, 'shares', s.id), { active }));
  }

  removeShare(s: Share) {
    return this.ctx(() => deleteDoc(doc(this.fs, 'shares', s.id)));
  }

  shareUrl(s: Pick<Share, 'id' | 'key'>) {
    const origin = (environment.publicUrl || location.origin).replace(/\/$/, '');
    return `${origin}/cv/${s.id}?k=${encodeURIComponent(s.key)}`;
  }

  /** Visiteur : relie sa session anonyme au lien de partage (vérifié par les règles) */
  claimShare(uid: string, shareId: string, key: string) {
    return this.ctx(() =>
      setDoc(doc(this.fs, 'access', uid), { kind: 'share', ref: shareId, key, claimedAt: serverTimestamp() }),
    );
  }

  /* ------------------------------------------------------- accès (admin) */

  accesses(): Observable<AccessGrant[]> {
    return this.ctx(
      () => collectionData(collection(this.fs, 'access'), { idField: 'id' }) as Observable<AccessGrant[]>,
    ).pipe(map((l) => [...l].sort((a, b) => (b.claimedAt?.toMillis() ?? 0) - (a.claimedAt?.toMillis() ?? 0))));
  }

  removeAccess(id: string) {
    return this.ctx(() => deleteDoc(doc(this.fs, 'access', id)));
  }
}

export type { CvData };
