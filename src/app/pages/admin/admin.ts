import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { DocumentsService } from '../../core/documents.service';
import { TicketsService, isActive, remaining } from '../../core/tickets.service';
import { ToastService } from '../../core/toast.service';
import { NotifyService } from '../../core/notify.service';
import {
  DocCategory,
  PRIVATE_TYPES,
  PUBLIC_TYPES,
  Ticket,
  VaultDocument,
  formatSize,
} from '../../core/models';
import { DocCard } from '../../shared/doc-card';
import { PdfViewer } from '../../shared/pdf-viewer';
import { Icon } from '../../shared/icon';
import { CvList } from './cv-list';
import { GalleryPanel } from '../../gallery/gallery-panel';
import { SharesPanel } from './shares-panel';
import { AccessPanel } from './access-panel';
import { SecurityPanel } from './security-panel';
import { CvService } from '../../core/cv.service';
import { AccessGrant, Cv, Share } from '../../core/models';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

type Tab = 'private' | 'public' | 'gallery' | 'cvs' | 'shares' | 'tickets' | 'access' | 'security';
const TABS: Tab[] = ['private', 'public', 'gallery', 'cvs', 'shares', 'tickets', 'access', 'security'];
type TicketFilter = 'pending' | 'active' | 'all';

@Component({
  selector: 'app-admin',
  imports: [DatePipe, NgTemplateOutlet, FormsModule, DocCard, PdfViewer, Icon, CvList, SharesPanel, AccessPanel, SecurityPanel, GalleryPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin.html',
  styleUrl: './admin.scss',
})
export class Admin {
  private docsSvc = inject(DocumentsService);
  private ticketsSvc = inject(TicketsService);
  private notify = inject(NotifyService);
  private toast = inject(ToastService);

  private cvSvc = inject(CvService);
  protected tab = signal<Tab>(
    (TABS as string[]).includes(inject(ActivatedRoute).snapshot.queryParamMap.get('onglet') ?? '')
      ? (inject(ActivatedRoute).snapshot.queryParamMap.get('onglet') as Tab)
      : 'public',
  );
  protected now = signal(Date.now());

  protected privateDocs = toSignal(this.docsSvc.list('private').pipe(catchError(() => of([] as VaultDocument[]))));
  protected publicDocs = toSignal(this.docsSvc.listPublic().pipe(catchError(() => of([] as VaultDocument[]))));
  protected tickets = toSignal(this.ticketsSvc.all().pipe(catchError(() => of([] as Ticket[]))));

  protected cvs = toSignal(this.cvSvc.list().pipe(catchError(() => of([] as Cv[]))));
  protected shares = toSignal(this.cvSvc.shares().pipe(catchError(() => of([] as Share[]))));
  protected accesses = toSignal(this.cvSvc.accesses().pipe(catchError(() => of([] as AccessGrant[]))), {
    initialValue: [] as AccessGrant[],
  });
  /** sessions dont le ticket ou le lien est encore valide */
  protected activeAccess = computed(() => {
    const now = this.now();
    const t = new Map((this.tickets() ?? []).map((x) => [x.id, x]));
    const s = new Map((this.shares() ?? []).map((x) => [x.id, x]));
    return this.accesses().filter((a) => {
      if (a.kind === 'ticket') return isActive(t.get(a.ref) ?? { status: 'rejected' }, now);
      const sh = s.get(a.ref);
      return !!sh && sh.active && sh.expiresAt.toMillis() > now;
    }).length;
  });

  protected pendingCount = computed(() => (this.tickets() ?? []).filter((t) => t.status === 'pending').length);
  protected activeCount = computed(() => (this.tickets() ?? []).filter((t) => isActive(t, this.now())).length);

  /* ---------- Documents ---------- */
  protected currentCategory = computed<DocCategory>(() => (this.tab() === 'public' ? 'public' : 'private'));
  protected currentTypes = computed(() => (this.currentCategory() === 'public' ? PUBLIC_TYPES : PRIVATE_TYPES));
  /** filtres : types de la catégorie + types des documents privés publiés */
  protected filterTypes = computed(() => {
    const base = this.currentTypes();
    if (this.currentCategory() !== 'public') return base;
    const extra = PRIVATE_TYPES.filter((t) => (this.publicDocs() ?? []).some((d) => d.type === t.value));
    return [...base, ...extra];
  });
  protected currentDocs = computed(() =>
    this.currentCategory() === 'public' ? this.publicDocs() : this.privateDocs(),
  );
  protected typeFilter = signal('all');
  protected search = signal('');
  protected filteredDocs = computed(() => {
    const q = this.search().trim().toLowerCase();
    return (this.currentDocs() ?? []).filter(
      (d) =>
        (this.typeFilter() === 'all' || d.type === this.typeFilter()) &&
        (!q || d.title.toLowerCase().includes(q) || (d.issuer ?? '').toLowerCase().includes(q)),
    );
  });
  protected countByType = (t: string) => (this.currentDocs() ?? []).filter((d) => d.type === t).length;
  protected totalSize = computed(() =>
    formatSize(
      [...(this.privateDocs() ?? []), ...(this.publicDocs() ?? []).filter((d) => d.category === 'public')].reduce((s, d) => s + d.size, 0),
    ),
  );

  protected viewing = signal<VaultDocument | null>(null);
  protected toDelete = signal<VaultDocument | null>(null);
  protected deleting = signal(false);

  /* ---------- Téléversement ---------- */
  protected uploadOpen = signal(false);
  protected dragOver = signal(false);
  protected file = signal<File | null>(null);
  protected progress = signal<number | null>(null);
  protected form = { title: '', type: '', issuer: '', issuedOn: '' };
  protected formatSize = formatSize;

  /* ---------- Tickets ---------- */
  protected ticketFilter = signal<TicketFilter>('pending');
  protected filteredTickets = computed(() => {
    const all = this.tickets() ?? [];
    switch (this.ticketFilter()) {
      case 'pending':
        return all.filter((t) => t.status === 'pending');
      case 'active':
        return all.filter((t) => isActive(t, this.now()));
      default:
        return all;
    }
  });
  protected approving = signal<Ticket | null>(null);
  protected duration = 72;
  protected durations = [
    { h: 24, label: '24 heures' },
    { h: 72, label: '3 jours' },
    { h: 168, label: '7 jours' },
    { h: 720, label: '30 jours' },
  ];
  protected busyTicket = signal<string | null>(null);

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  setTab(t: Tab) {
    this.tab.set(t);
    this.typeFilter.set('all');
    this.search.set('');
  }

  /* ---- upload ---- */
  openUpload() {
    this.form = { title: '', type: this.currentTypes()[0].value, issuer: '', issuedOn: '' };
    this.file.set(null);
    this.progress.set(null);
    this.uploadOpen.set(true);
  }

  closeUpload() {
    if (this.progress() !== null) return; // envoi en cours
    this.uploadOpen.set(false);
  }

  pick(files: FileList | null | undefined) {
    const f = files?.[0];
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      this.toast.error('Seuls les fichiers PDF sont acceptés.');
      return;
    }
    if (f.size > environment.maxFileSize) {
      this.toast.error(`Fichier trop volumineux (max ${formatSize(environment.maxFileSize)}).`);
      return;
    }
    this.file.set(f);
    if (!this.form.title) this.form.title = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
  }

  onDrop(e: DragEvent) {
    e.preventDefault();
    this.dragOver.set(false);
    this.pick(e.dataTransfer?.files);
  }

  async upload() {
    const f = this.file();
    if (!f || !this.form.title.trim()) return;
    this.progress.set(0);
    try {
      await this.docsSvc.upload(
        f,
        { ...this.form, category: this.currentCategory() },
        (p) => this.progress.set(p),
      );
      this.toast.success('Document ajouté.');
      this.progress.set(null);
      this.uploadOpen.set(false);
    } catch (e) {
      console.error(e);
      this.progress.set(null);
      this.toast.error("Échec de l'envoi. Vérifiez vos droits (rôle admin) et les règles Firestore.");
    }
  }

  /* ---- publication d'un document privé ---- */
  async togglePublic(d: VaultDocument) {
    try {
      await this.docsSvc.setShared(d, !d.shared);
      this.toast.success(d.shared ? 'Document retiré de Publiques.' : 'Document publié dans Publiques.');
    } catch {
      this.toast.error('Modification impossible.');
    }
  }

  /* ---- suppression ---- */
  async confirmDelete() {
    const d = this.toDelete();
    if (!d) return;
    this.deleting.set(true);
    try {
      await this.docsSvc.remove(d);
      this.toast.success('Document supprimé.');
      this.toDelete.set(null);
    } catch {
      this.toast.error('Suppression impossible.');
    } finally {
      this.deleting.set(false);
    }
  }

  /* ---- tickets ---- */
  protected ticketState(t: Ticket): { label: string; cls: string } {
    switch (t.status) {
      case 'pending':
        return { label: 'En attente', cls: 'warn' };
      case 'approved':
        return isActive(t, this.now())
          ? { label: 'Actif', cls: 'ok' }
          : { label: 'Expiré', cls: 'muted' };
      case 'rejected':
        return { label: 'Refusé', cls: 'danger' };
      default:
        return { label: 'Révoqué', cls: 'danger' };
    }
  }

  protected left(t: Ticket) {
    return remaining((t.expiresAt?.toMillis() ?? 0) - this.now());
  }

  protected isActive = (t: Ticket) => isActive(t, this.now());

  async approve() {
    const t = this.approving();
    if (!t) return;
    await this.run(t, async () => {
      const mail = await this.ticketsSvc.approve(t, this.duration);
      this.mailToast(mail.ok, `Ticket validé — lien d'accès envoyé à ${t.email}.`, mail.reason);
    });
    this.approving.set(null);
  }

  reject(t: Ticket) {
    return this.run(t, () => this.ticketsSvc.reject(t), 'Demande refusée.');
  }

  revoke(t: Ticket) {
    return this.run(t, () => this.ticketsSvc.revoke(t), 'Accès révoqué.');
  }

  removeTicket(t: Ticket) {
    return this.run(t, () => this.ticketsSvc.remove(t), 'Ticket supprimé.');
  }

  /** Copie le lien d'accès du visiteur (utile si l'e-mail n'est pas parti) */
  async copyLink(t: Ticket) {
    try {
      await navigator.clipboard.writeText(this.notify.visitLink(t));
      this.toast.success('Lien d’accès copié.');
    } catch {
      this.toast.error('Copie impossible.');
    }
  }

  private mailToast(ok: boolean, okText: string, reason?: string) {
    if (ok) this.toast.success(okText);
    else this.toast.error(`Décision enregistrée, mais e-mail non envoyé (${reason}). Utilisez « Copier le lien ».`);
  }

  private async run(t: Ticket, fn: () => Promise<unknown>, ok?: string) {
    this.busyTicket.set(t.id);
    try {
      await fn();
      if (ok) this.toast.success(ok);
    } catch {
      this.toast.error('Action impossible.');
    } finally {
      this.busyTicket.set(null);
    }
  }
}
