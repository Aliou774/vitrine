import { Injectable, inject, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  collectionData,
  deleteDoc,
  doc,
  docData,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';
import { AccessGrant, Ticket } from './models';
import { NotifyResult, NotifyService } from './notify.service';

const byNewest = (a: Ticket, b: Ticket) =>
  (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now());

/** Clé secrète du ticket (192 bits), placée dans le lien envoyé au visiteur */
function newKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface TicketRequest {
  displayName: string;
  email: string;
  organization: string;
  reason: string;
}

@Injectable({ providedIn: 'root' })
export class TicketsService {
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);
  private notify = inject(NotifyService);

  private ctx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  /* --------------------------------------------------------------- visiteur */

  /** Crée la demande (session anonyme `uid`) et prévient l'administrateur par e-mail */
  async request(uid: string, r: TicketRequest): Promise<{ id: string; mail: NotifyResult }> {
    const data = {
      uid,
      displayName: r.displayName.trim(),
      email: r.email.trim().toLowerCase(),
      organization: r.organization.trim(),
      reason: r.reason.trim(),
      key: newKey(),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
    };
    const ref = await this.ctx(() => addDoc(collection(this.fs, 'tickets'), data));
    const mail = await this.notify.newRequest();
    return { id: ref.id, mail };
  }

  ticket(id: string): Observable<Ticket | undefined> {
    return this.ctx(() => docData(doc(this.fs, 'tickets', id), { idField: 'id' }) as Observable<Ticket | undefined>);
  }

  myAccess(uid: string): Observable<AccessGrant | undefined> {
    return this.ctx(() => docData(doc(this.fs, 'access', uid)) as Observable<AccessGrant | undefined>);
  }

  /** Relie la session du visiteur à un ticket validé (vérifié par les règles grâce à la clé) */
  claim(uid: string, ticketId: string, key: string) {
    return this.ctx(() =>
      setDoc(doc(this.fs, 'access', uid), { kind: 'ticket', ref: ticketId, key, claimedAt: serverTimestamp() }),
    );
  }

  /* ------------------------------------------------------------------ admin */

  all(): Observable<Ticket[]> {
    return this.ctx(
      () => collectionData(collection(this.fs, 'tickets'), { idField: 'id' }) as Observable<Ticket[]>,
    ).pipe(map((t) => [...t].sort(byNewest)));
  }

  /** Approuve (ou prolonge) pour N heures et envoie le lien d'accès au visiteur */
  async approve(t: Ticket, hours: number): Promise<NotifyResult> {
    const expires = new Date(Date.now() + hours * 3_600_000);
    await this.ctx(() =>
      updateDoc(doc(this.fs, 'tickets', t.id), {
        status: 'approved',
        durationHours: hours,
        decidedAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(expires),
      }),
    );
    return this.notify.approved(t);
  }

  /** Refus (sans e-mail, pour préserver le quota quotidien) */
  reject(t: Ticket) {
    return this.ctx(() => updateDoc(doc(this.fs, 'tickets', t.id), { status: 'rejected', decidedAt: serverTimestamp() }));
  }

  /** Coupe l'accès immédiatement (les règles vérifient le statut du ticket à chaque lecture) */
  revoke(t: Ticket) {
    return this.ctx(() => updateDoc(doc(this.fs, 'tickets', t.id), { status: 'revoked', decidedAt: serverTimestamp() }));
  }

  remove(t: Ticket) {
    return this.ctx(() => deleteDoc(doc(this.fs, 'tickets', t.id)));
  }
}

export function isActive(t: Pick<Ticket, 'status' | 'expiresAt'>, now = Date.now()): boolean {
  return t.status === 'approved' && !!t.expiresAt && t.expiresAt.toMillis() > now;
}

export function remaining(ms: number): string {
  if (ms <= 0) return 'expiré';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d} j ${h} h ${m} min`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  return `${m} min ${String(sec).padStart(2, '0')} s`;
}
