import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, model, output, signal } from '@angular/core';
import { MediaItem } from '../core/models';
import { GalleryService } from './gallery.service';
import { Icon } from '../shared/icon';

/** Visionneuse plein écran : photos et vidéos, flèches ← →, Échap pour fermer */
@Component({
  selector: 'app-lightbox',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closed.emit()',
    '(document:keydown.arrowleft)': 'go(-1)',
    '(document:keydown.arrowright)': 'go(1)',
  },
  template: `
    @let m = items()[index()];
    <div class="lb" (click)="closed.emit()">
      <header (click)="$event.stopPropagation()">
        <span class="pos">{{ index() + 1 }} / {{ items().length }}</span>
        <span class="title">{{ albumTitle() }}</span>
        <div class="acts">
          @if (url()) {
            <button class="b" (click)="download()" title="Télécharger" aria-label="Télécharger"><app-icon name="download" [size]="20" /></button>
          }
          <button class="b" (click)="closed.emit()" title="Fermer" aria-label="Fermer"><app-icon name="x" [size]="22" /></button>
        </div>
      </header>

      <div class="stage" (click)="$event.stopPropagation()">
        @if (items().length > 1) {
          <button class="nav prev" (click)="go(-1)" aria-label="Précédent"><app-icon name="left" [size]="28" /></button>
        }
        @if (error()) {
          <p class="err">{{ error() }}</p>
        } @else if (url()) {
          @if (m.kind === 'video') {
            <video [src]="url()" controls autoplay playsinline [poster]="m.thumb"></video>
          } @else {
            <img [src]="url()" [alt]="m.caption || ''" />
          }
        } @else {
          <div class="loading">
            <img class="ph" [src]="m.thumb" alt="" />
            <span class="spinner lg"></span>
          </div>
        }
        @if (items().length > 1) {
          <button class="nav next" (click)="go(1)" aria-label="Suivant"><app-icon name="right" [size]="28" /></button>
        }
      </div>

      @if (m.caption) { <p class="caption" (click)="$event.stopPropagation()">{{ m.caption }}</p> }
    </div>
  `,
  styles: `
    .lb { position: fixed; inset: 0; height: 100dvh; z-index: 150; background: rgba(5, 12, 30, .94); display: flex; flex-direction: column; animation: fade .15s ease-out; }
    header { display: flex; align-items: center; gap: 16px; padding: 12px 16px; color: #fff; }
    .pos { font-weight: 900; color: var(--gold-300); font-variant-numeric: tabular-nums; }
    .title { flex: 1; font-weight: 700; color: #c8d1ea; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acts { display: flex; gap: 6px; }
    .b { width: 42px; height: 42px; border-radius: 10px; border: 0; background: rgba(255,255,255,.1); color: #fff; display: grid; place-items: center; cursor: pointer; }
    .b:hover { background: rgba(255,255,255,.2); }
    .stage { flex: 1; min-height: 0; position: relative; display: flex; align-items: center; justify-content: center; padding: 0 64px 12px; }
    .stage img, .stage video { display: block; width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 4px; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
    .stage video { background: #000; }
    .loading { position: relative; display: grid; place-items: center; max-width: 100%; max-height: 100%; }
    .loading .ph { filter: blur(6px) brightness(.6); width: min(70vw, 640px); max-height: 70vh; max-height: 70dvh; object-fit: contain; }
    .loading .spinner { position: absolute; color: #fff; }
    .nav { position: absolute; top: 50%; transform: translateY(-50%); width: 48px; height: 48px; border-radius: 50%; border: 0; background: rgba(255,255,255,.12); color: #fff; cursor: pointer; display: grid; place-items: center; z-index: 2; }
    .nav:hover { background: var(--gold); color: var(--navy-900); }
    .prev { left: 10px; } .next { right: 10px; }
    .caption { margin: 0; padding: 12px 20px 20px; text-align: center; color: #e5e9f5; font-size: 1rem; }
    .err { color: #fff; background: rgba(228,30,38,.25); padding: 14px 18px; border-radius: 10px; }
    @media (max-width: 600px) { .stage { padding: 0 6px 60px; } .nav { width: 40px; height: 40px; top: auto; bottom: 8px; transform: none; } .prev { left: calc(50% - 52px); } .next { right: calc(50% - 52px); } }
  `,
})
export class Lightbox implements OnDestroy {
  private gallery = inject(GalleryService);

  readonly items = input.required<MediaItem[]>();
  readonly index = model.required<number>();
  readonly albumTitle = input('');
  readonly closed = output<void>();

  protected url = signal<string | null>(null);
  protected error = signal('');
  private cache = new Map<string, string>();

  constructor() {
    effect(() => {
      const m = this.items()[this.index()];
      if (m) void this.load(m);
    });
  }

  private async load(m: MediaItem) {
    this.error.set('');
    const cached = this.cache.get(m.id);
    if (cached) return this.url.set(cached);
    this.url.set(null);
    try {
      const u = URL.createObjectURL(await this.gallery.fetchBlob(m));
      this.cache.set(m.id, u);
      if (this.items()[this.index()]?.id === m.id) this.url.set(u);
    } catch {
      this.error.set('Ce fichier ne peut pas être affiché (accès expiré ou réseau).');
    }
  }

  go(d: number) {
    const n = this.items().length;
    if (n > 1) this.index.set((this.index() + d + n) % n);
  }

  download() {
    const m = this.items()[this.index()];
    const a = document.createElement('a');
    a.href = this.url()!;
    a.download = `${(m.caption || this.albumTitle() || 'media').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 60)}.${m.kind === 'video' ? (m.mime.split('/')[1] || 'mp4').replace('quicktime', 'mov') : 'jpg'}`;
    a.click();
  }

  ngOnDestroy() {
    this.cache.forEach((u) => URL.revokeObjectURL(u));
  }
}
