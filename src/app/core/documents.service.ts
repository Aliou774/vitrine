import { Injectable, inject, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import {
  Bytes,
  Firestore,
  collection,
  collectionData,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';
import { Observable, combineLatest, map } from 'rxjs';
import { DocCategory, VaultDocument } from './models';

export interface UploadMeta {
  title: string;
  category: DocCategory;
  type: string;
  issuer?: string;
  issuedOn?: string;
}

/**
 * Les PDF sont stockés DANS Firestore (forfait gratuit Spark, sans Firebase Storage) :
 *   documents/{id}                 → métadonnées (titre, type, taille…)
 *   documents/{id}/chunks/{n}      → le fichier découpé en morceaux de 900 Ko
 * (un document Firestore est limité à 1 Mo).
 */
const CHUNK_SIZE = 900_000;

@Injectable({ providedIn: 'root' })
export class DocumentsService {
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);

  private ctx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  /**
   * Liste les documents d'une catégorie (tri côté client : pas d'index composite nécessaire).
   * Pour un visiteur, la requête DOIT filtrer sur category == 'public' pour satisfaire les règles.
   */
  list(category: DocCategory): Observable<VaultDocument[]> {
    return this.ctx(() =>
      collectionData(query(collection(this.fs, 'documents'), where('category', '==', category)), {
        idField: 'id',
      }) as Observable<VaultDocument[]>,
    ).pipe(
      map((docs) =>
        [...docs].sort((a, b) => (b.uploadedAt?.toMillis() ?? Date.now()) - (a.uploadedAt?.toMillis() ?? Date.now())),
      ),
    );
  }

  /** Publiques = documents publics + documents privés publiés (deux requêtes compatibles avec les règles) */
  listPublic(): Observable<VaultDocument[]> {
    const shared = this.ctx(() =>
      collectionData(query(collection(this.fs, 'documents'), where('shared', '==', true)), { idField: 'id' }) as Observable<VaultDocument[]>,
    );
    return combineLatest([this.list('public'), shared]).pipe(
      map(([pub, sh]) => {
        const ids = new Set(pub.map((d) => d.id));
        return [...pub, ...sh.filter((d) => !ids.has(d.id))].sort(
          (a, b) => (b.uploadedAt?.toMillis() ?? Date.now()) - (a.uploadedAt?.toMillis() ?? Date.now()),
        );
      }),
    );
  }

  setShared(d: VaultDocument, shared: boolean) {
    return this.ctx(() => updateDoc(doc(this.fs, 'documents', d.id), { shared }));
  }

  /** Découpe le PDF en morceaux, les enregistre, puis crée la fiche. onProgress reçoit 0 → 100. */
  async upload(file: File, meta: UploadMeta, onProgress: (pct: number) => void): Promise<void> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const total = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));
    const docRef = this.ctx(() => doc(collection(this.fs, 'documents')));

    try {
      for (let i = 0; i < total; i++) {
        const part = bytes.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        await this.ctx(() =>
          setDoc(doc(this.fs, 'documents', docRef.id, 'chunks', String(i).padStart(4, '0')), {
            i,
            data: Bytes.fromUint8Array(part),
          }),
        );
        onProgress(Math.round(((i + 1) / (total + 1)) * 100));
      }
      // la fiche est écrite en dernier : un envoi interrompu reste invisible
      await this.ctx(() =>
        setDoc(docRef, {
          title: meta.title.trim(),
          category: meta.category,
          type: meta.type,
          issuer: meta.issuer?.trim() || null,
          issuedOn: meta.issuedOn || null,
          fileName: file.name,
          size: file.size,
          chunkCount: total,
          uploadedAt: serverTimestamp(),
        }),
      );
      onProgress(100);
    } catch (e) {
      await this.deleteChunks(docRef.id).catch(() => undefined);
      throw e;
    }
  }

  /** Recompose le PDF à partir de ses morceaux (les règles Firestore sont vérifiées à la lecture). */
  async fetchBlob(d: VaultDocument): Promise<Blob> {
    const snap = await this.ctx(() =>
      getDocs(query(collection(this.fs, 'documents', d.id, 'chunks'), orderBy('i'))),
    );
    if (snap.empty) throw Object.assign(new Error('Fichier introuvable'), { code: 'not-found' });
    const parts = snap.docs.map((c) => (c.get('data') as Bytes).toUint8Array() as BlobPart);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async download(d: VaultDocument) {
    const blob = await this.fetchBlob(d);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = d.fileName.toLowerCase().endsWith('.pdf') ? d.fileName : `${d.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async remove(d: VaultDocument) {
    await this.deleteChunks(d.id);
    const batch = this.ctx(() => writeBatch(this.fs));
    batch.delete(this.ctx(() => doc(this.fs, 'documents', d.id)));
    await batch.commit();
  }

  private async deleteChunks(id: string) {
    const snap = await this.ctx(() => getDocs(collection(this.fs, 'documents', id, 'chunks')));
    // un lot = 500 opérations max
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = this.ctx(() => writeBatch(this.fs));
      snap.docs.slice(i, i + 400).forEach((c) => batch.delete(c.ref));
      await batch.commit();
    }
  }
}
