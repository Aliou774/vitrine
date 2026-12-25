import { Injectable, inject, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import {
  Bytes,
  Firestore,
  addDoc,
  collection,
  collectionData,
  doc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';
import { Observable, map } from 'rxjs';
import { Album, MediaItem } from '../core/models';
import { PreparedMedia } from './media-utils';

const CHUNK = 900_000;

const byDate = (a: Album, b: Album) => (b.date || '').localeCompare(a.date || '') || (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
const byOrder = (a: MediaItem, b: MediaItem) => a.order - b.order;

/**
 * Galerie sans Firebase Storage :
 *   albums/{id}                      dossier d'un événement
 *   media/{id}                       fiche photo/vidéo + miniature
 *   media/{id}/chunks/{n}            fichier découpé en morceaux de 900 Ko
 */
@Injectable({ providedIn: 'root' })
export class GalleryService {
  private fs = inject(Firestore);
  private injector = inject(EnvironmentInjector);

  private ctx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  /* ---------------------------------------------------------- dossiers */

  /** Admin : tous les dossiers ; visiteur : seulement les publics */
  albums(publicOnly: boolean): Observable<Album[]> {
    const col = collection(this.fs, 'albums');
    const q = publicOnly ? query(col, where('visibility', '==', 'public')) : col;
    return this.ctx(() => collectionData(q, { idField: 'id' }) as Observable<Album[]>).pipe(map((l) => [...l].sort(byDate)));
  }

  createAlbum(a: Pick<Album, 'title' | 'date' | 'place' | 'description' | 'visibility'>) {
    return this.ctx(() =>
      addDoc(collection(this.fs, 'albums'), {
        ...a,
        title: a.title.trim(),
        place: a.place.trim(),
        description: a.description.trim(),
        photoCount: 0,
        videoCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  }

  /** Met à jour le dossier ; si la visibilité change, elle est recopiée sur chaque média */
  async updateAlbum(a: Album, patch: Partial<Pick<Album, 'title' | 'date' | 'place' | 'description' | 'visibility'>>) {
    await this.ctx(() => updateDoc(doc(this.fs, 'albums', a.id), { ...patch, updatedAt: serverTimestamp() }));
    if (patch.visibility && patch.visibility !== a.visibility) {
      const items = await this.ctx(() => getDocs(query(collection(this.fs, 'media'), where('albumId', '==', a.id))));
      await this.batched(items.docs.map((d) => (b) => b.update(d.ref, { public: patch.visibility === 'public' })));
    }
  }

  async deleteAlbum(a: Album) {
    const items = await this.ctx(() => getDocs(query(collection(this.fs, 'media'), where('albumId', '==', a.id))));
    for (const d of items.docs) await this.deleteChunks(d.id);
    await this.batched([
      ...items.docs.map((d) => (b: ReturnType<typeof writeBatch>) => b.delete(d.ref)),
      (b) => b.delete(doc(this.fs, 'albums', a.id)),
    ]);
  }

  setCover(a: Album, m: MediaItem) {
    return this.ctx(() => updateDoc(doc(this.fs, 'albums', a.id), { coverId: m.id, coverThumb: m.thumb }));
  }

  /* ------------------------------------------------------------- médias */

  media(albumId: string, publicOnly: boolean): Observable<MediaItem[]> {
    const col = collection(this.fs, 'media');
    const q = publicOnly
      ? query(col, where('albumId', '==', albumId), where('public', '==', true))
      : query(col, where('albumId', '==', albumId));
    return this.ctx(() => collectionData(q, { idField: 'id' }) as Observable<MediaItem[]>).pipe(map((l) => [...l].sort(byOrder)));
  }

  /** Envoie le fichier en morceaux, puis crée la fiche (invisible tant que l'envoi n'est pas fini) */
  async upload(a: Album, p: PreparedMedia, order: number, onProgress: (pct: number) => void): Promise<void> {
    const ref = this.ctx(() => doc(collection(this.fs, 'media')));
    const bytes = new Uint8Array(await p.blob.arrayBuffer());
    const total = Math.max(1, Math.ceil(bytes.length / CHUNK));
    try {
      for (let i = 0; i < total; i++) {
        await this.ctx(() =>
          setDoc(doc(this.fs, 'media', ref.id, 'chunks', String(i).padStart(4, '0')), {
            i,
            data: Bytes.fromUint8Array(bytes.subarray(i * CHUNK, (i + 1) * CHUNK)),
          }),
        );
        onProgress(Math.round(((i + 1) / (total + 1)) * 100));
      }
      const item: Omit<MediaItem, 'id'> = {
        albumId: a.id,
        kind: p.kind,
        public: a.visibility === 'public',
        caption: '',
        order,
        mime: p.mime,
        size: bytes.length,
        width: p.width,
        height: p.height,
        thumb: p.thumb,
        chunkCount: total,
        ...(p.duration ? { duration: p.duration } : {}),
      };
      await this.ctx(() => setDoc(ref, { ...item, createdAt: serverTimestamp() }));
      const patch: Record<string, unknown> = {
        [p.kind === 'photo' ? 'photoCount' : 'videoCount']: increment(1),
        updatedAt: serverTimestamp(),
      };
      if (!a.coverId) {
        patch['coverId'] = ref.id;
        patch['coverThumb'] = p.thumb;
        a.coverId = ref.id; // les envois suivants du même lot ne remplacent pas la couverture
      }
      await this.ctx(() => updateDoc(doc(this.fs, 'albums', a.id), patch));
      onProgress(100);
    } catch (e) {
      await this.deleteChunks(ref.id).catch(() => undefined);
      throw e;
    }
  }

  updateCaption(m: MediaItem, caption: string) {
    return this.ctx(() => updateDoc(doc(this.fs, 'media', m.id), { caption: caption.trim() }));
  }

  /** Échange la position de deux médias */
  swap(a: MediaItem, b: MediaItem) {
    return this.batched([
      (w) => w.update(doc(this.fs, 'media', a.id), { order: b.order }),
      (w) => w.update(doc(this.fs, 'media', b.id), { order: a.order }),
    ]);
  }

  async deleteMedia(a: Album, m: MediaItem, next?: MediaItem) {
    await this.deleteChunks(m.id);
    const patch: Record<string, unknown> = {
      [m.kind === 'photo' ? 'photoCount' : 'videoCount']: increment(-1),
      updatedAt: serverTimestamp(),
    };
    if (a.coverId === m.id) {
      patch['coverId'] = next?.id ?? null;
      patch['coverThumb'] = next?.thumb ?? null;
    }
    await this.batched([
      (b) => b.delete(doc(this.fs, 'media', m.id)),
      (b) => b.update(doc(this.fs, 'albums', a.id), patch),
    ]);
  }

  /** Recompose le fichier (les règles sont vérifiées à la lecture) */
  async fetchBlob(m: MediaItem): Promise<Blob> {
    const snap = await this.ctx(() => getDocs(query(collection(this.fs, 'media', m.id, 'chunks'), orderBy('i'))));
    const parts = snap.docs.map((c) => (c.get('data') as Bytes).toUint8Array() as BlobPart);
    return new Blob(parts, { type: m.mime });
  }

  private async deleteChunks(id: string) {
    const snap = await this.ctx(() => getDocs(collection(this.fs, 'media', id, 'chunks')));
    await this.batched(snap.docs.map((c) => (b) => b.delete(c.ref)));
  }

  private async batched(ops: ((b: ReturnType<typeof writeBatch>) => void)[]) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = this.ctx(() => writeBatch(this.fs));
      ops.slice(i, i + 400).forEach((op) => op(b));
      await b.commit();
    }
  }
}
