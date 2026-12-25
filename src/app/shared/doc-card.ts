import { ChangeDetectionStrategy, Component, input, output, signal, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { VaultDocument, formatSize, typeLabel } from '../core/models';
import { DocumentsService } from '../core/documents.service';
import { ToastService } from '../core/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'app-doc-card',
  imports: [Icon, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="doc-card">
      <div class="doc-thumb" (click)="view.emit(doc())" title="Consulter">
        <span class="type-chip">{{ label(doc().type) }}</span>
        @if (publishable() && doc().category === 'private') {
          <span class="pub-chip" [class.on]="doc().shared">{{ doc().shared ? 'Publié' : 'Privé' }}</span>
        }
        <div class="pdf">PDF</div>
      </div>
      <div class="doc-body">
        <h4>{{ doc().title }}</h4>
        <div class="meta">
          @if (doc().issuer) { <span>{{ doc().issuer }}</span> }
          @if (doc().issuedOn) { <span>{{ doc().issuedOn | date: 'MMM yyyy' }}</span> }
          <span>{{ size(doc().size) }}</span>
        </div>
      </div>
      <div class="doc-actions">
        <button class="btn btn-primary sm grow" (click)="view.emit(doc())">
          <app-icon name="eye" [size]="16" /> Consulter
        </button>
        <button class="icon-btn" (click)="download()" [disabled]="busy()" title="Télécharger" aria-label="Télécharger">
          @if (busy()) { <span class="spinner"></span> } @else { <app-icon name="download" /> }
        </button>
        @if (publishable() && doc().category === 'private') {
          <button class="icon-btn" [class.active]="doc().shared" (click)="togglePublic.emit(doc())"
            [title]="doc().shared ? 'Retirer de Publiques' : 'Publier dans Publiques'"
            [attr.aria-label]="doc().shared ? 'Retirer de Publiques' : 'Publier dans Publiques'">
            <app-icon [name]="doc().shared ? 'eye-off' : 'globe'" />
          </button>
        }
        @if (deletable()) {
          <button class="icon-btn danger" (click)="remove.emit(doc())" title="Supprimer" aria-label="Supprimer">
            <app-icon name="trash" />
          </button>
        }
      </div>
    </article>
  `,
})
export class DocCard {
  private docs = inject(DocumentsService);
  private toast = inject(ToastService);

  readonly doc = input.required<VaultDocument>();
  readonly deletable = input(false);
  readonly publishable = input(false);
  readonly togglePublic = output<VaultDocument>();
  readonly view = output<VaultDocument>();
  readonly remove = output<VaultDocument>();

  protected busy = signal(false);
  protected label = typeLabel;
  protected size = formatSize;

  async download() {
    this.busy.set(true);
    try {
      await this.docs.download(this.doc());
    } catch {
      this.toast.error('Téléchargement impossible (accès expiré ou réseau).');
    } finally {
      this.busy.set(false);
    }
  }
}
