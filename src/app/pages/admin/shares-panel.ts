import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import QRCode from 'qrcode';
import { CvService } from '../../core/cv.service';
import { ToastService } from '../../core/toast.service';
import { AccessGrant, Cv, Share } from '../../core/models';
import { Icon } from '../../shared/icon';

const QR_OPTS = { errorCorrectionLevel: 'H' as const, margin: 1, color: { dark: '#0B1E4A', light: '#FFFFFF' } };

/**
 * Liens de partage : un lien + QR code par CV (ARTP, génie civil…).
 * Le recruteur qui scanne voit directement le CV et la vitrine, sans demande de ticket ;
 * le coffre privé n'est jamais exposé. Chaque lien peut être désactivé ou expirer.
 */
@Component({
  selector: 'app-shares-panel',
  imports: [FormsModule, DatePipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel-head">
      <div>
        <h2 class="section-title">Liens de partage</h2>
        <p class="muted">Un lien et un QR code par CV. Le recruteur accède au CV et aux diplômes sans demande de ticket ;
          votre coffre privé reste inaccessible.</p>
      </div>
      <button class="btn btn-gold" (click)="openNew()" [disabled]="!cvs().length"><app-icon name="plus" /> Nouveau lien</button>
    </div>

    @if (!cvs().length) {
      <div class="empty">
        <div class="empty-icon"><app-icon name="file" [size]="28" /></div>
        <h4>Créez d’abord un CV</h4>
        <p>Chaque lien de partage présente l’un de vos CV, accompagné de la vitrine des diplômes.</p>
      </div>
    } @else if (shares() === undefined) {
      <div class="empty"><span class="spinner lg"></span></div>
    } @else if (!shares()!.length) {
      <div class="empty">
        <div class="empty-icon"><app-icon name="qr" [size]="28" /></div>
        <h4>Aucun lien pour le moment</h4>
        <p>Créez un lien pour obtenir le QR code à placer sur votre CV.</p>
      </div>
    } @else {
      <div class="shares">
        @for (s of shares(); track s.id) {
          <article class="share card" [class.off]="!valid(s)">
            <div class="qr">
              @if (qr()[s.id]) { <img [src]="qr()[s.id]" [alt]="'QR code ' + s.label" /> }
            </div>
            <div class="info">
              <div class="top">
                <h3>{{ s.label }}</h3>
                @if (valid(s)) { <span class="badge ok">Actif</span> }
                @else if (!s.active) { <span class="badge muted">Désactivé</span> }
                @else { <span class="badge danger">Expiré</span> }
              </div>
              <p class="cv">CV : <strong>{{ cvLabel(s.cvId) }}</strong></p>
              <p class="meta">
                {{ views(s.id) }} consultation{{ views(s.id) > 1 ? 's' : '' }}
                · {{ forever(s) ? 'sans limite de durée' : 'expire le ' + (s.expiresAt.toDate() | date: 'd MMM y') }}
              </p>
              <div class="url">{{ url(s) }}</div>
              <div class="acts">
                <button class="btn btn-primary sm" (click)="copy(s)"><app-icon name="copy" [size]="15" /> Copier</button>
                <button class="btn btn-outline sm" (click)="png(s)"><app-icon name="download" [size]="15" /> PNG</button>
                <button class="btn btn-outline sm" (click)="svg(s)"><app-icon name="download" [size]="15" /> SVG</button>
                <a class="btn btn-outline sm" [href]="url(s)" target="_blank" rel="noopener"><app-icon name="external" [size]="15" /> Ouvrir</a>
                <button class="btn btn-outline sm" (click)="toggle(s)">
                  <app-icon [name]="s.active ? 'ban' : 'check'" [size]="15" /> {{ s.active ? 'Désactiver' : 'Réactiver' }}
                </button>
                <button class="icon-btn danger" (click)="toDelete.set(s)" title="Supprimer" aria-label="Supprimer"><app-icon name="trash" /></button>
              </div>
            </div>
          </article>
        }
      </div>
    }

    @if (creating()) {
      <div class="overlay" (click)="creating.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="create()" #f="ngForm">
          <div class="modal-head"><h3>Nouveau lien de partage</h3><p>Un QR code sera généré pour ce lien.</p></div>
          <div class="modal-body">
            <div class="field">
              <label for="sl">Nom du lien</label>
              <input id="sl" class="input" name="sl" [(ngModel)]="form.label" required maxlength="80" placeholder="Ex. : Candidature ARTP — décembre 2026" />
            </div>
            <div class="field">
              <label for="sc">CV présenté</label>
              <select id="sc" class="select" name="sc" [(ngModel)]="form.cvId" required>
                @for (c of cvs(); track c.id) { <option [value]="c.id">{{ c.label }}</option> }
              </select>
            </div>
            <div class="field">
              <span class="label">Durée de validité</span>
              <div class="durations">
                @for (d of durations; track d.days) {
                  <button type="button" class="dur" [class.on]="form.days === d.days" (click)="form.days = d.days">{{ d.label }}</button>
                }
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="creating.set(false)">Annuler</button>
            <button type="submit" class="btn btn-primary" [disabled]="busy() || !f.valid">
              @if (busy()) { <span class="spinner"></span> } @else { <app-icon name="qr" /> } Créer le lien
            </button>
          </div>
        </form>
      </div>
    }

    @if (toDelete(); as s) {
      <div class="overlay" (click)="toDelete.set(null)">
        <div class="modal sm" (click)="$event.stopPropagation()">
          <div class="modal-head danger"><h3>Supprimer ce lien ?</h3><p>Le QR code correspondant ne fonctionnera plus.</p></div>
          <div class="modal-body"><p class="confirm-txt">« <strong>{{ s.label }}</strong> » sera supprimé définitivement.</p></div>
          <div class="modal-foot">
            <button class="btn btn-outline" (click)="toDelete.set(null)">Annuler</button>
            <button class="btn btn-danger" (click)="remove(s)"><app-icon name="trash" /> Supprimer</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .shares { display: grid; gap: 16px; }
    .share { display: grid; grid-template-columns: 150px 1fr; gap: 22px; padding: 18px; align-items: start; }
    .share.off { opacity: .7; }
    .qr { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 8px; aspect-ratio: 1; }
    .qr img { width: 100%; display: block; }
    .top { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    h3 { font-size: 1.15rem; font-weight: 900; }
    .cv { margin: 6px 0 2px; color: var(--ink-2); }
    .meta { margin: 0 0 10px; color: var(--muted); font-size: .88rem; }
    .url { font-family: ui-monospace, Consolas, monospace; font-size: .8rem; background: var(--field); border-radius: 8px; padding: 8px 10px; color: var(--navy); overflow-wrap: anywhere; margin-bottom: 12px; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; }
    .durations { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .dur { padding: 11px 6px; border-radius: 10px; border: 1px solid var(--field-border); background: #fff; font-weight: 900; color: var(--navy); cursor: pointer; font-size: .88rem; }
    .dur.on { background: var(--navy); color: #fff; border-color: var(--navy); box-shadow: inset 0 -3px 0 var(--gold); }
    .label { font-weight: 700; }
    .modal.sm { max-width: 460px; }
    .modal-head.danger { border-bottom-color: var(--red); }
    .confirm-txt { margin: 0 0 12px; color: var(--ink-2); }
    @media (max-width: 640px) { .share { grid-template-columns: 1fr; } .qr { max-width: 180px; } .durations { grid-template-columns: 1fr 1fr; } }
  `,
})
export class SharesPanel {
  private svc = inject(CvService);
  private toast = inject(ToastService);

  readonly cvs = input.required<Cv[]>();
  readonly shares = input.required<Share[] | undefined>();
  readonly accesses = input.required<AccessGrant[]>();

  protected qr = signal<Record<string, string>>({});
  protected creating = signal(false);
  protected busy = signal(false);
  protected toDelete = signal<Share | null>(null);
  protected form = { label: '', cvId: '', days: 0 };
  protected durations = [
    { days: 0, label: 'Sans limite' },
    { days: 30, label: '30 jours' },
    { days: 90, label: '3 mois' },
    { days: 365, label: '1 an' },
  ];
  private now = Date.now();
  private viewCount = computed(() => {
    const m: Record<string, number> = {};
    for (const a of this.accesses()) if (a.kind === 'share') m[a.ref] = (m[a.ref] ?? 0) + 1;
    return m;
  });

  constructor() {
    effect(async () => {
      const list = this.shares() ?? [];
      const out: Record<string, string> = {};
      for (const s of list) out[s.id] = await QRCode.toDataURL(this.url(s), { ...QR_OPTS, width: 600 });
      this.qr.set(out);
    });
  }

  url = (s: Share) => this.svc.shareUrl(s);
  views = (id: string) => this.viewCount()[id] ?? 0;
  cvLabel = (id: string) => this.cvs().find((c) => c.id === id)?.label ?? 'CV supprimé';
  valid = (s: Share) => s.active && s.expiresAt.toMillis() > this.now;
  forever = (s: Share) => s.expiresAt.toMillis() - this.now > 5 * 365 * 86_400_000;

  openNew() {
    this.form = { label: '', cvId: this.cvs()[0]?.id ?? '', days: 0 };
    this.creating.set(true);
  }

  async create() {
    this.busy.set(true);
    try {
      await this.svc.createShare(this.form.label, this.form.cvId, this.form.days);
      this.toast.success('Lien créé. Téléchargez son QR code pour votre CV.');
      this.creating.set(false);
    } catch {
      this.toast.error('Création impossible.');
    } finally {
      this.busy.set(false);
    }
  }

  async copy(s: Share) {
    try {
      await navigator.clipboard.writeText(this.url(s));
      this.toast.success('Lien copié.');
    } catch {
      this.toast.error('Copie impossible.');
    }
  }

  png(s: Share) {
    this.save(this.qr()[s.id], `qr-${slug(s.label)}.png`);
  }

  async svg(s: Share) {
    const svg = await QRCode.toString(this.url(s), { ...QR_OPTS, type: 'svg' });
    const href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    this.save(href, `qr-${slug(s.label)}.svg`);
    setTimeout(() => URL.revokeObjectURL(href), 5000);
  }

  async toggle(s: Share) {
    try {
      await this.svc.setShareActive(s, !s.active);
      this.toast.success(s.active ? 'Lien désactivé : le QR code ne donne plus accès.' : 'Lien réactivé.');
    } catch {
      this.toast.error('Action impossible.');
    }
  }

  async remove(s: Share) {
    try {
      await this.svc.removeShare(s);
      this.toDelete.set(null);
      this.toast.success('Lien supprimé.');
    } catch {
      this.toast.error('Suppression impossible.');
    }
  }

  private save(href: string, name: string) {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    a.click();
  }
}

function slug(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lien';
}
