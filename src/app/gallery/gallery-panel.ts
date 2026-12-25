import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, of, switchMap } from 'rxjs';
import { Album, MediaItem, formatSize } from '../core/models';
import { ToastService } from '../core/toast.service';
import { GalleryService } from './gallery.service';
import { MediaError, formatDuration, preparePhoto, prepareVideo } from './media-utils';
import { Lightbox } from './lightbox';
import { Icon } from '../shared/icon';

interface QueueItem {
  key: number;
  name: string;
  progress: number;
  state: 'wait' | 'prep' | 'up' | 'done' | 'error';
  error?: string;
}

type AlbumForm = Pick<Album, 'title' | 'date' | 'place' | 'description' | 'visibility'>;

/** Onglet « Galerie » : dossiers par événement, photos et vidéos courtes */
@Component({
  selector: 'app-gallery-panel',
  imports: [DatePipe, FormsModule, Lightbox, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gallery-panel.html',
  styleUrl: './gallery-panel.scss',
})
export class GalleryPanel {
  private svc = inject(GalleryService);
  private toast = inject(ToastService);

  protected albums = toSignal(this.svc.albums(false).pipe(catchError(() => of([] as Album[]))));
  protected openId = signal<string | null>(null);
  protected album = computed(() => this.albums()?.find((a) => a.id === this.openId()) ?? null);

  protected items = toSignal(
    toObservable(this.openId).pipe(
      switchMap((id) => (id ? this.svc.media(id, false).pipe(catchError(() => of([] as MediaItem[]))) : of(null))),
    ),
    { initialValue: null as MediaItem[] | null },
  );

  protected totals = computed(() => {
    const l = this.albums() ?? [];
    return { photos: l.reduce((s, a) => s + (a.photoCount || 0), 0), videos: l.reduce((s, a) => s + (a.videoCount || 0), 0) };
  });
  protected albumSize = computed(() => formatSize((this.items() ?? []).reduce((s, m) => s + m.size, 0)));

  /* formulaire dossier */
  protected editing = signal<Album | 'new' | null>(null);
  protected form: AlbumForm = blankForm();
  protected saving = signal(false);
  protected toDeleteAlbum = signal<Album | null>(null);
  protected toDeleteMedia = signal<MediaItem | null>(null);

  /* envoi */
  protected queue = signal<QueueItem[]>([]);
  protected uploading = computed(() => this.queue().some((q) => q.state === 'wait' || q.state === 'prep' || q.state === 'up'));
  protected dragOver = signal(false);
  private seq = 0;

  /* visionneuse */
  protected viewIndex = signal<number | null>(null);

  protected duration = formatDuration;
  protected size = formatSize;

  /* ----------------------------------------------------------- dossiers */

  newAlbum() {
    this.form = blankForm();
    this.editing.set('new');
  }

  editAlbum(a: Album) {
    this.form = { title: a.title, date: a.date, place: a.place, description: a.description, visibility: a.visibility };
    this.editing.set(a);
  }

  async saveAlbum() {
    const e = this.editing();
    if (!e) return;
    this.saving.set(true);
    try {
      if (e === 'new') {
        const ref = await this.svc.createAlbum(this.form);
        this.openId.set(ref.id);
        this.toast.success('Dossier créé. Ajoutez vos photos et vidéos.');
      } else {
        await this.svc.updateAlbum(e, this.form);
        this.toast.success('Dossier mis à jour.');
      }
      this.editing.set(null);
    } catch {
      this.toast.error('Enregistrement impossible.');
    } finally {
      this.saving.set(false);
    }
  }

  async toggleVisibility(a: Album) {
    try {
      await this.svc.updateAlbum(a, { visibility: a.visibility === 'public' ? 'private' : 'public' });
      this.toast.success(a.visibility === 'public' ? 'Dossier rendu privé.' : 'Dossier visible dans la vitrine.');
    } catch {
      this.toast.error('Action impossible.');
    }
  }

  async deleteAlbum(a: Album) {
    this.saving.set(true);
    try {
      await this.svc.deleteAlbum(a);
      this.toDeleteAlbum.set(null);
      this.openId.set(null);
      this.toast.success('Dossier supprimé.');
    } catch {
      this.toast.error('Suppression impossible.');
    } finally {
      this.saving.set(false);
    }
  }

  /* -------------------------------------------------------------- envoi */

  onDrop(e: DragEvent) {
    e.preventDefault();
    this.dragOver.set(false);
    this.pick(e.dataTransfer?.files ?? null);
  }

  async pick(files: FileList | null) {
    const a = this.album();
    if (!a || !files?.length) return;
    const list = [...files].filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    if (list.length < files.length) this.toast.error('Seules les photos et les vidéos sont acceptées.');
    const jobs = list.map((f) => ({ f, q: { key: ++this.seq, name: f.name, progress: 0, state: 'wait' } as QueueItem }));
    this.queue.update((q) => [...q.filter((x) => x.state !== 'done'), ...jobs.map((j) => j.q)]);

    let order = Math.max(0, ...(this.items() ?? []).map((m) => m.order)) + 1;
    for (const { f, q } of jobs) {
      this.patch(q.key, { state: 'prep' });
      try {
        const prepared = f.type.startsWith('video/') ? await prepareVideo(f) : await preparePhoto(f);
        this.patch(q.key, { state: 'up' });
        await this.svc.upload(a, prepared, order++, (p) => this.patch(q.key, { progress: p }));
        this.patch(q.key, { state: 'done', progress: 100 });
      } catch (e) {
        const msg = e instanceof MediaError ? e.message : 'Envoi impossible (réseau ou droits).';
        this.patch(q.key, { state: 'error', error: msg });
      }
    }
    const ok = jobs.filter((j) => this.queue().find((x) => x.key === j.q.key)?.state === 'done').length;
    if (ok) this.toast.success(`${ok} fichier${ok > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''}.`);
    setTimeout(() => this.queue.update((q) => q.filter((x) => x.state !== 'done')), 2500);
  }

  private patch(key: number, p: Partial<QueueItem>) {
    this.queue.update((q) => q.map((x) => (x.key === key ? { ...x, ...p } : x)));
  }

  dismiss(key: number) {
    this.queue.update((q) => q.filter((x) => x.key !== key));
  }

  /* ------------------------------------------------------------- médias */

  async saveCaption(m: MediaItem, value: string) {
    if (value.trim() === (m.caption ?? '')) return;
    try {
      await this.svc.updateCaption(m, value);
    } catch {
      this.toast.error('Légende non enregistrée.');
    }
  }

  async move(i: number, d: -1 | 1) {
    const l = this.items() ?? [];
    const a = l[i];
    const b = l[i + d];
    if (!a || !b) return;
    try {
      await this.svc.swap(a, b);
    } catch {
      this.toast.error('Déplacement impossible.');
    }
  }

  async cover(m: MediaItem) {
    const a = this.album();
    if (!a) return;
    try {
      await this.svc.setCover(a, m);
      this.toast.success('Couverture du dossier modifiée.');
    } catch {
      this.toast.error('Action impossible.');
    }
  }

  async deleteMedia(m: MediaItem) {
    const a = this.album();
    if (!a) return;
    const next = (this.items() ?? []).find((x) => x.id !== m.id);
    try {
      await this.svc.deleteMedia(a, m, next);
      this.toDeleteMedia.set(null);
      this.toast.success(m.kind === 'video' ? 'Vidéo supprimée.' : 'Photo supprimée.');
    } catch {
      this.toast.error('Suppression impossible.');
    }
  }
}

function blankForm(): AlbumForm {
  return { title: '', date: new Date().toISOString().slice(0, 10), place: '', description: '', visibility: 'public' };
}
