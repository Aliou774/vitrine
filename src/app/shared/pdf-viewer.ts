import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DocumentsService } from '../core/documents.service';
import { VaultDocument, typeLabel } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'app-pdf-viewer',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="overlay" (click)="closed.emit()">
      <div class="viewer" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" [attr.aria-label]="doc().title">
        <header>
          <div class="ttl">
            <span class="eyebrow">{{ label(doc().type) }}</span>
            <h3>{{ doc().title }}</h3>
          </div>
          <div class="acts">
            @if (url()) {
              <button class="btn btn-ghost-light sm" (click)="openTab()">
                <app-icon name="external" [size]="16" /> <span class="hide-sm">Nouvel onglet</span>
              </button>
            }
            <button class="btn btn-gold sm" (click)="download()" [disabled]="!blob()">
              <app-icon name="download" [size]="16" /> <span class="hide-sm">Télécharger</span>
            </button>
            <button class="close" (click)="closed.emit()" aria-label="Fermer"><app-icon name="x" [size]="20" /></button>
          </div>
        </header>
        <div class="stage">
          @if (error()) {
            <div class="empty">
              <div class="empty-icon"><app-icon name="ban" [size]="28" /></div>
              <h4>Lecture impossible</h4>
              <p>{{ error() }}</p>
            </div>
          } @else if (url()) {
            <iframe [src]="url()" title="Aperçu du document"></iframe>
          } @else {
            <div class="loading"><span class="spinner lg"></span><p>Chargement du document…</p></div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .viewer {
      width: min(1100px, 100%);
      height: min(92vh, 1000px);
      display: flex;
      flex-direction: column;
      background: #fff;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: var(--shadow-lg);
      animation: pop 0.18s ease-out;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px 14px 24px;
      background: var(--navy);
      background-image: var(--pattern-dark);
      border-bottom: 4px solid var(--gold);
      color: #fff;
    }
    .ttl { min-width: 0; }
    .ttl .eyebrow { font-size: 0.72rem; }
    h3 { font-weight: 900; font-size: 1.1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acts { display: flex; gap: 8px; align-items: center; flex-shrink: 0; }
    .close { width: 38px; height: 38px; border-radius: 10px; border: 0; background: rgba(255,255,255,.1); color: #fff; cursor: pointer; display: grid; place-items: center; }
    .close:hover { background: rgba(255,255,255,.2); }
    .stage { flex: 1; background: #525659; display: grid; }
    iframe { width: 100%; height: 100%; border: 0; }
    .loading, .empty { place-self: center; color: #fff; text-align: center; }
    .empty { background: #fff; border-radius: 14px; color: var(--ink-2); }
    @media (max-width: 600px) { .hide-sm { display: none; } header { padding-left: 16px; } }
  `,
})
export class PdfViewer implements OnDestroy {
  private docs = inject(DocumentsService);
  private sanitizer = inject(DomSanitizer);
  private toast = inject(ToastService);

  readonly doc = input.required<VaultDocument>();
  readonly closed = output<void>();

  protected blob = signal<Blob | null>(null);
  protected url = signal<SafeResourceUrl | null>(null);
  protected error = signal('');
  private rawUrl = '';
  protected label = typeLabel;

  constructor() {
    effect(async () => {
      const d = this.doc();
      try {
        const b = await this.docs.fetchBlob(d);
        const pdf = new Blob([b], { type: 'application/pdf' });
        this.rawUrl = URL.createObjectURL(pdf);
        this.blob.set(pdf);
        this.url.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawUrl));
      } catch (e) {
        const code = (e as { code?: string }).code;
        this.error.set(
          code === 'permission-denied'
            ? "Votre accès a expiré ou n'est pas autorisé."
            : 'Le fichier est introuvable ou le réseau ne répond pas.',
        );
      }
    });
  }

  openTab() {
    if (this.rawUrl) window.open(this.rawUrl, '_blank', 'noopener');
  }

  async download() {
    try {
      await this.docs.download(this.doc());
    } catch {
      this.toast.error('Téléchargement impossible.');
    }
  }

  ngOnDestroy() {
    if (this.rawUrl) URL.revokeObjectURL(this.rawUrl);
  }
}
