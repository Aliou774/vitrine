import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CvService } from '../../core/cv.service';
import { ToastService } from '../../core/toast.service';
import { AccessGrant, Share, Ticket } from '../../core/models';
import { Icon } from '../../shared/icon';

interface Row {
  id: string;
  who: string;
  sub: string;
  via: 'Ticket' | 'Lien';
  source: string;
  at: Date | null;
  active: boolean;
}

/** Cumul de toutes les personnes ayant eu accès à la plateforme (tickets + liens de partage) */
@Component({
  selector: 'app-access-panel',
  imports: [DatePipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel-head">
      <div>
        <h2 class="section-title">Accès à la plateforme</h2>
        <p class="muted">Toutes les personnes qui ont ouvert la vitrine, par ticket validé ou par lien de partage.</p>
      </div>
      <div class="seg">
        <button [class.on]="filter() === 'all'" (click)="filter.set('all')">Cumul ({{ rows().length }})</button>
        <button [class.on]="filter() === 'active'" (click)="filter.set('active')">Actifs ({{ activeCount() }})</button>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi"><span class="v">{{ rows().length }}</span><span class="l">Accès cumulés</span></div>
      <div class="kpi"><span class="v">{{ activeCount() }}</span><span class="l">Actifs maintenant</span></div>
      <div class="kpi"><span class="v">{{ viaLinks() }}</span><span class="l">Via liens / QR</span></div>
      <div class="kpi"><span class="v">{{ people() }}</span><span class="l">Personnes identifiées (tickets)</span></div>
    </div>

    @if (!visible().length) {
      <div class="empty">
        <div class="empty-icon"><app-icon name="users" [size]="28" /></div>
        <h4>{{ filter() === 'active' ? 'Aucun accès actif' : 'Aucun accès pour le moment' }}</h4>
        <p>Chaque ouverture d’un lien de partage ou d’un ticket validé apparaîtra ici.</p>
      </div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead><tr><th>Visiteur</th><th>Accès par</th><th>Première ouverture</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            @for (r of visible(); track r.id) {
              <tr>
                <td><strong>{{ r.who }}</strong><span class="sub">{{ r.sub }}</span></td>
                <td><span class="badge plain" [class.ok]="r.via === 'Lien'">{{ r.via }}</span><span class="sub">{{ r.source }}</span></td>
                <td>{{ r.at ? (r.at | date: "d MMM y 'à' HH:mm") : '—' }}</td>
                <td><span class="badge" [class]="r.active ? 'ok' : 'muted'">{{ r.active ? 'Actif' : 'Terminé' }}</span></td>
                <td class="act">
                  <button class="icon-btn danger" (click)="remove(r)" [title]="r.active ? 'Couper cet accès' : 'Retirer de la liste'"
                          aria-label="Retirer"><app-icon [name]="r.active ? 'ban' : 'trash'" /></button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="note">Un visiteur venu par un lien de partage reste anonyme : il est identifié par le lien utilisé.</p>
    }
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
    .kpi { background: var(--navy); background-image: var(--pattern-dark); color: #fff; border-radius: 12px; padding: 14px 16px; border-bottom: 3px solid var(--gold); }
    .kpi .v { display: block; font-family: var(--font-display); font-weight: 700; font-size: 1.8rem; line-height: 1.1; }
    .kpi .l { color: var(--gold-300); font-size: .78rem; font-weight: 900; letter-spacing: .04em; text-transform: uppercase; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: .95rem; }
    th { text-align: left; font-size: .78rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); padding: 10px 12px; border-bottom: 2px solid var(--line); }
    td { padding: 12px; border-bottom: 1px solid var(--line); vertical-align: middle; }
    td .sub { display: block; color: var(--muted); font-size: .84rem; }
    td.act { text-align: right; }
    .note { color: var(--muted); font-size: .85rem; margin: 14px 0 0; }
    @media (max-width: 760px) { .kpis { grid-template-columns: 1fr 1fr; } th:nth-child(3), td:nth-child(3) { display: none; } }
  `,
})
export class AccessPanel {
  private svc = inject(CvService);
  private toast = inject(ToastService);

  readonly accesses = input.required<AccessGrant[]>();
  readonly tickets = input.required<Ticket[]>();
  readonly shares = input.required<Share[]>();
  readonly now = input.required<number>();

  protected filter = signal<'all' | 'active'>('all');

  protected rows = computed<Row[]>(() => {
    const t = new Map(this.tickets().map((x) => [x.id, x]));
    const s = new Map(this.shares().map((x) => [x.id, x]));
    const now = this.now();
    return this.accesses().map((a) => {
      const at = a.claimedAt?.toDate() ?? null;
      if (a.kind === 'ticket') {
        const tk = t.get(a.ref);
        return {
          id: a.id!,
          who: tk?.displayName || 'Visiteur',
          sub: [tk?.organization, tk?.email].filter(Boolean).join(' · '),
          via: 'Ticket',
          source: tk?.reason ? `« ${tk.reason.slice(0, 60)}${tk.reason.length > 60 ? '…' : ''} »` : 'ticket supprimé',
          at,
          active: !!tk && tk.status === 'approved' && (tk.expiresAt?.toMillis() ?? 0) > now,
        } satisfies Row;
      }
      const sh = s.get(a.ref);
      return {
        id: a.id!,
        who: 'Visiteur anonyme',
        sub: 'QR code / lien du CV',
        via: 'Lien',
        source: sh ? sh.label : 'lien supprimé',
        at,
        active: !!sh && sh.active && sh.expiresAt.toMillis() > now,
      } satisfies Row;
    });
  });

  protected visible = computed(() => (this.filter() === 'active' ? this.rows().filter((r) => r.active) : this.rows()));
  protected activeCount = computed(() => this.rows().filter((r) => r.active).length);
  protected viaLinks = computed(() => this.rows().filter((r) => r.via === 'Lien').length);
  protected people = computed(() => {
    const emails = new Set(this.tickets().filter((t) => t.status !== 'pending' && t.status !== 'rejected').map((t) => t.email));
    return emails.size;
  });

  async remove(r: Row) {
    try {
      await this.svc.removeAccess(r.id);
      this.toast.success(r.active ? 'Accès coupé pour cette session.' : 'Retiré de la liste.');
    } catch {
      this.toast.error('Action impossible.');
    }
  }
}
