import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { DocumentsService } from '../../core/documents.service';
import { TicketsService, isActive, remaining } from '../../core/tickets.service';
import { ToastService } from '../../core/toast.service';
import { PRIVATE_TYPES, PUBLIC_TYPES, Ticket, VaultDocument } from '../../core/models';
import { DocCard } from '../../shared/doc-card';
import { PdfViewer } from '../../shared/pdf-viewer';
import { Icon } from '../../shared/icon';
import { GalleryBrowser } from '../../gallery/gallery-browser';

const LS_TICKET = 'vitrine.ticketId';
const lsGet = () => {
  try {
    return localStorage.getItem(LS_TICKET);
  } catch {
    return null;
  }
};
const lsSet = (v: string | null) => {
  try {
    v ? localStorage.setItem(LS_TICKET, v) : localStorage.removeItem(LS_TICKET);
  } catch {}
};

@Component({
  selector: 'app-visitor',
  imports: [DatePipe, FormsModule, RouterLink, DocCard, PdfViewer, Icon, GalleryBrowser],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './visitor.html',
  styleUrl: './visitor.scss',
})
export class Visitor implements OnInit {
  protected auth = inject(AuthService);
  private docsSvc = inject(DocumentsService);
  private tickets = inject(TicketsService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  protected now = signal(Date.now());
  /** ouverture du lien reçu par e-mail en cours */
  protected claiming = signal(false);
  protected linkError = signal('');
  private localTicket = signal<string | null>(lsGet());

  protected uid = computed(() => (this.auth.profile()?.role === 'visitor' ? this.auth.profile()!.uid : null));

  private access = toSignal(
    toObservable(this.uid).pipe(
      distinctUntilChanged(),
      switchMap((uid) => (uid ? this.tickets.myAccess(uid).pipe(catchError(() => of(undefined))) : of(undefined))),
    ),
  );

  private ticketId = computed(() => {
    const a = this.access();
    return a?.kind === 'ticket' ? a.ref : this.localTicket();
  });

  /** undefined = chargement ; null = aucun ticket lisible */
  protected ticket = toSignal(
    toObservable(computed(() => (this.uid() ? this.ticketId() : null))).pipe(
      distinctUntilChanged(),
      switchMap((id) =>
        id
          ? this.tickets.ticket(id).pipe(catchError(() => of(null)))
          : of(null),
      ),
    ),
    { initialValue: undefined as Ticket | null | undefined },
  );

  protected hasAccess = computed(() => {
    const t = this.ticket();
    return !!this.access() && !!t && isActive(t, this.now());
  });
  protected expiresAt = computed(() => this.ticket()?.expiresAt?.toMillis() ?? 0);
  protected countdown = computed(() => remaining(this.expiresAt() - this.now()));

  protected documents = toSignal(
    toObservable(this.hasAccess).pipe(
      distinctUntilChanged(),
      switchMap((ok) =>
        ok ? this.docsSvc.listPublic().pipe(catchError(() => of([] as VaultDocument[]))) : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected types = [...PUBLIC_TYPES, ...PRIVATE_TYPES];
  protected typeFilter = signal<string>('all');
  protected search = signal('');
  protected filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    return (this.documents() ?? []).filter(
      (d) =>
        (this.typeFilter() === 'all' || d.type === this.typeFilter()) &&
        (!q || d.title.toLowerCase().includes(q) || (d.issuer ?? '').toLowerCase().includes(q)),
    );
  });
  protected countByType = (t: string) => (this.documents() ?? []).filter((d) => d.type === t).length;
  protected viewing = signal<VaultDocument | null>(null);

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));

    // Même navigateur que la demande : dès la validation, la session est reliée automatiquement.
    effect(() => {
      const t = this.ticket();
      const uid = this.uid();
      if (t && uid && t.uid === uid && t.status === 'approved' && !this.access() && t.key) {
        this.tickets.claim(uid, t.id, t.key).catch(() => undefined);
      }
    });
  }

  async ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    // Le lien Firebase peut arriver soit avec t/k directement, soit encapsulés dans continueUrl
    let t = q.get('t');
    let k = q.get('k');
    const cont = q.get('continueUrl');
    if ((!t || !k) && cont) {
      try {
        const inner = new URL(cont).searchParams;
        t = inner.get('t');
        k = inner.get('k');
      } catch {}
    }
    if (!t || !k) return;

    // Ouverture du lien personnel reçu par e-mail (fonctionne sur n'importe quel appareil)
    this.claiming.set(true);
    try {
      const uid = await this.auth.ensureVisitor();
      await this.tickets.claim(uid, t, k);
      lsSet(t);
      this.localTicket.set(t);
      this.router.navigate([], { queryParams: {}, replaceUrl: true });
    } catch {
      this.linkError.set("Ce lien n'est pas valide : le ticket a peut-être expiré, été révoqué ou n'est pas encore validé.");
    } finally {
      this.claiming.set(false);
    }
  }

  protected state(t: Ticket): { label: string; cls: string } {
    switch (t.status) {
      case 'pending':
        return { label: 'En attente', cls: 'warn' };
      case 'approved':
        return isActive(t, this.now()) ? { label: 'Validé', cls: 'ok' } : { label: 'Expiré', cls: 'muted' };
      case 'rejected':
        return { label: 'Refusé', cls: 'danger' };
      default:
        return { label: 'Révoqué', cls: 'danger' };
    }
  }

  async quit() {
    lsSet(null);
    await this.auth.logout();
    this.toast.show('Session visiteur fermée.');
    this.router.navigateByUrl('/connexion');
  }

  newRequest() {
    lsSet(null);
    this.router.navigateByUrl('/demande');
  }
}
