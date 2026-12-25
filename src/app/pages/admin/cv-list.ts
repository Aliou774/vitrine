import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CvService } from '../../core/cv.service';
import { ToastService } from '../../core/toast.service';
import { Cv } from '../../core/models';
import { CV_TEMPLATES, LABEL_SUGGESTIONS } from '../../cv/cv-templates';
import { CvPreview } from '../../cv/cv-preview';
import { Icon } from '../../shared/icon';

/** Onglet « Mes CV » : un CV par cible, chacun avec son étiquette */
@Component({
  selector: 'app-cv-list',
  imports: [DatePipe, FormsModule, CvPreview, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel-head">
      <div>
        <h2 class="section-title">Mes CV</h2>
        <p class="muted">Un CV par cible (ARTP, génie civil, développeur…), chacun avec son étiquette, son modèle et ses couleurs.</p>
      </div>
      <button class="btn btn-gold" (click)="openNew()"><app-icon name="plus" /> Nouveau CV</button>
    </div>

    @if (cvs() === undefined) {
      <div class="empty"><span class="spinner lg"></span></div>
    } @else if (!cvs()!.length) {
      <div class="empty">
        <div class="empty-icon"><app-icon name="file" [size]="28" /></div>
        <h4>Aucun CV pour le moment</h4>
        <p>Créez votre premier CV : saisissez vos informations, ajoutez une photo et choisissez parmi {{ count }} modèles.</p>
        <button class="btn btn-primary" style="margin-top: 16px" (click)="openNew()"><app-icon name="plus" /> Créer mon premier CV</button>
      </div>
    } @else {
      <div class="cv-grid">
        @for (c of cvs(); track c.id) {
          <article class="cv-card card">
            <button class="mini-prev" (click)="edit(c)" title="Modifier">
              <app-cv-preview [cv]="c" [maxHeight]="250" />
            </button>
            <div class="body">
              <span class="tag">{{ c.label }}</span>
              <h3>{{ c.data.firstName }} {{ c.data.lastName }}</h3>
              <p>{{ c.data.title || 'Titre non renseigné' }}</p>
              <p class="meta">Modèle {{ tplName(c.template) }} · modifié le {{ (c.updatedAt?.toDate() ?? null) | date: 'd MMM y' }}</p>
            </div>
            <div class="acts">
              <button class="btn btn-primary sm grow" (click)="edit(c)"><app-icon name="edit" [size]="15" /> Modifier</button>
              <button class="icon-btn" (click)="share.emit(c)" title="Partager (QR code)" aria-label="Partager"><app-icon name="qr" /></button>
              <button class="icon-btn" (click)="openNew(c)" title="Dupliquer" aria-label="Dupliquer"><app-icon name="copy" /></button>
              <button class="icon-btn danger" (click)="toDelete.set(c)" title="Supprimer" aria-label="Supprimer"><app-icon name="trash" /></button>
            </div>
          </article>
        }
      </div>
    }

    @if (creating()) {
      <div class="overlay" (click)="creating.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="create()" #f="ngForm">
          <div class="modal-head">
            <h3>{{ from() ? 'Dupliquer le CV' : 'Nouveau CV' }}</h3>
            <p>{{ from() ? 'Copie de « ' + from()!.label + ' », à adapter à une autre cible.' : 'Donnez une étiquette à ce CV.' }}</p>
          </div>
          <div class="modal-body">
            <div class="field">
              <label for="lb">Étiquette</label>
              <input id="lb" class="input" name="lb" [(ngModel)]="label" required maxlength="60" placeholder="Ex. : ARTP — Télécoms" />
            </div>
            <div class="chips">
              @for (s of suggestions; track s) {
                <button type="button" class="chip" [class.on]="label === s" (click)="label = s">{{ s }}</button>
              }
            </div>
            @if (!from() && cvs()?.length) {
              <div class="field">
                <label for="base">Partir de</label>
                <select id="base" class="select" name="base" [(ngModel)]="baseId">
                  <option value="">Un CV vierge</option>
                  @for (c of cvs(); track c.id) { <option [value]="c.id">Copie de « {{ c.label }} »</option> }
                </select>
              </div>
            }
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="creating.set(false)">Annuler</button>
            <button type="submit" class="btn btn-primary" [disabled]="busy() || !f.valid">
              @if (busy()) { <span class="spinner"></span> } Créer et modifier
            </button>
          </div>
        </form>
      </div>
    }

    @if (toDelete(); as c) {
      <div class="overlay" (click)="toDelete.set(null)">
        <div class="modal sm" (click)="$event.stopPropagation()">
          <div class="modal-head danger"><h3>Supprimer ce CV ?</h3><p>Les liens de partage associés ne l’afficheront plus.</p></div>
          <div class="modal-body"><p class="confirm-txt">« <strong>{{ c.label }}</strong> » sera supprimé définitivement.</p></div>
          <div class="modal-foot">
            <button class="btn btn-outline" (click)="toDelete.set(null)">Annuler</button>
            <button class="btn btn-danger" (click)="remove(c)"><app-icon name="trash" /> Supprimer</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .cv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 18px; }
    .cv-card { overflow: hidden; display: flex; flex-direction: column; transition: transform .18s, box-shadow .18s; }
    .cv-card:hover { transform: translateY(-3px); box-shadow: var(--shadow); }
    .mini-prev { border: 0; padding: 14px 14px 0; background: #ece8dd; cursor: pointer; border-bottom: 3px solid var(--gold); }
    .mini-prev app-cv-preview { box-shadow: 0 4px 14px rgba(0,0,0,.12); background: #fff; }
    .body { padding: 14px 16px 4px; flex: 1; }
    .tag { display: inline-block; background: var(--navy); color: var(--gold-300); font-size: .72rem; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; margin-bottom: 8px; }
    h3 { font-size: 1.05rem; font-weight: 900; }
    p { margin: 2px 0 0; color: var(--ink-2); font-size: .92rem; }
    .meta { color: var(--muted); font-size: .82rem; margin-top: 6px; }
    .acts { display: flex; gap: 8px; padding: 12px 16px 16px; }
    .grow { flex: 1; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: -6px 0 16px; }
    .chip { border: 1px solid var(--line); background: #fff; color: var(--navy); border-radius: 999px; padding: 6px 12px; font-weight: 700; font-size: .85rem; cursor: pointer; }
    .chip.on { background: var(--navy); color: #fff; }
    .modal.sm { max-width: 460px; }
    .modal-head.danger { border-bottom-color: var(--red); }
    .confirm-txt { margin: 0 0 12px; color: var(--ink-2); }
  `,
})
export class CvList {
  private svc = inject(CvService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly cvs = input.required<Cv[] | undefined>();
  readonly share = output<Cv>();

  protected count = CV_TEMPLATES.length;
  protected suggestions = LABEL_SUGGESTIONS;
  protected creating = signal(false);
  protected busy = signal(false);
  protected from = signal<Cv | null>(null);
  protected toDelete = signal<Cv | null>(null);
  protected label = '';
  protected baseId = '';

  tplName = (id: string) => CV_TEMPLATES.find((t) => t.id === id)?.name ?? id;

  openNew(from?: Cv) {
    this.from.set(from ?? null);
    this.label = from ? `${from.label} (copie)` : '';
    this.baseId = '';
    this.creating.set(true);
  }

  async create() {
    this.busy.set(true);
    try {
      const base = this.from() ?? this.cvs()?.find((c) => c.id === this.baseId);
      const id = await this.svc.create(this.label.trim(), base);
      this.creating.set(false);
      this.router.navigate(['/admin/cv', id]);
    } catch {
      this.toast.error('Création impossible.');
    } finally {
      this.busy.set(false);
    }
  }

  edit(c: Cv) {
    this.router.navigate(['/admin/cv', c.id]);
  }

  async remove(c: Cv) {
    try {
      await this.svc.remove(c.id);
      this.toDelete.set(null);
      this.toast.success('CV supprimé.');
    } catch {
      this.toast.error('Suppression impossible.');
    }
  }
}
