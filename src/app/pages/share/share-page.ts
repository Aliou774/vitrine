import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CvService } from '../../core/cv.service';
import { DocumentsService } from '../../core/documents.service';
import { Cv, PRIVATE_TYPES, PUBLIC_TYPES, VaultDocument } from '../../core/models';
import { CvPreview, printCv } from '../../cv/cv-preview';
import { DocCard } from '../../shared/doc-card';
import { PdfViewer } from '../../shared/pdf-viewer';
import { Icon } from '../../shared/icon';
import { GalleryBrowser } from '../../gallery/gallery-browser';

const LS = 'vitrine.share.';

/**
 * Page ouverte par le QR code du CV : le CV et la vitrine (diplômes, certificats, attestations)
 * sont visibles immédiatement, sans demande de ticket. Le coffre privé n'est jamais accessible.
 */
@Component({
  selector: 'app-share-page',
  imports: [RouterLink, CvPreview, DocCard, PdfViewer, Icon, GalleryBrowser],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state() === 'loading') {
      <div class="container pad"><div class="empty"><span class="spinner lg"></span><p>Ouverture du dossier…</p></div></div>
    } @else if (state() === 'error') {
      <div class="container pad">
        <div class="card empty">
          <div class="empty-icon"><app-icon name="ban" [size]="28" /></div>
          <h4>Lien indisponible</h4>
          <p>Ce lien a expiré ou a été désactivé par son titulaire. Vous pouvez demander un accès.</p>
          <a class="btn btn-gold" routerLink="/demande" style="margin-top: 16px"><app-icon name="ticket" /> Demander un ticket de visite</a>
        </div>
      </div>
    } @else if (cv(); as c) {
      <section class="hero">
        <div class="container hero-in">
          @if (c.photo) { <img class="ph" [src]="c.photo" alt="" /> }
          <div>
            <p class="eyebrow">Dossier vérifié</p>
            <h1 class="display">{{ c.data.firstName }} {{ c.data.lastName }}</h1>
            @if (c.data.title) { <p class="lead">{{ c.data.title }}</p> }
          </div>
        </div>
      </section>

      <div class="container body">
        <nav class="tabs card">
          <button [class.on]="tab() === 'cv'" (click)="tab.set('cv')"><app-icon name="file" /> Curriculum vitæ</button>
          <button [class.on]="tab() === 'docs'" (click)="tab.set('docs')">
            <app-icon name="award" /> Diplômes & attestations <span class="count">{{ docs()?.length ?? 0 }}</span>
          </button>
          <button [class.on]="tab() === 'gallery'" (click)="tab.set('gallery')"><app-icon name="image" /> Galerie</button>
        </nav>

        @if (tab() === 'cv') {
          <div class="cv-wrap">
            <div class="cv-acts">
              <button class="btn btn-gold" (click)="download()"><app-icon name="download" /> Télécharger le CV (PDF)</button>
              <button class="btn btn-outline" (click)="tab.set('docs')"><app-icon name="award" /> Voir les justificatifs</button>
            </div>
            <div class="sheet shadowed"><app-cv-preview #preview [cv]="c" /></div>
          </div>
        } @else if (tab() === 'gallery') {
          <app-gallery-browser />
        } @else {
          @if (docs() === null) {
            <div class="empty"><span class="spinner lg"></span></div>
          } @else if (!docs()!.length) {
            <div class="card empty">
              <div class="empty-icon"><app-icon name="file" [size]="28" /></div>
              <h4>Aucun justificatif publié</h4>
            </div>
          } @else {
            @for (g of groups(); track g.label) {
              <h2 class="section-title grp">{{ g.label }}</h2>
              <div class="doc-grid">
                @for (d of g.items; track d.id) { <app-doc-card [doc]="d" (view)="viewing.set($event)" /> }
              </div>
            }
          }
        }
        <p class="note"><app-icon name="shield" [size]="14" /> Accès accordé par {{ c.data.firstName }} {{ c.data.lastName }} via un lien personnel. Merci de ne pas le diffuser.</p>
      </div>

      @if (viewing(); as v) { <app-pdf-viewer [doc]="v" (closed)="viewing.set(null)" /> }
    }
  `,
  styles: `
    .pad { padding: 70px 16px; }
    .pad .empty p { margin-top: 12px; }
    .hero { background: var(--navy); background-image: var(--pattern-dark); color: #fff; padding: 40px 0 96px; border-bottom: 4px solid var(--gold); }
    .hero-in { display: flex; gap: 24px; align-items: center; }
    .ph { width: 96px; height: 96px; border-radius: 50%; object-fit: cover; border: 3px solid var(--gold); flex-shrink: 0; }
    h1 { font-size: clamp(1.9rem, 5vw, 3rem); margin: 4px 0 6px; }
    .lead { margin: 0; color: #c8d1ea; font-size: 1.1rem; }
    .body { margin-top: -60px; position: relative; padding-bottom: 20px; }
    .tabs { display: flex; padding: 6px; gap: 6px; margin-bottom: 22px; box-shadow: var(--shadow); }
    .tabs button { flex: 1; display: inline-flex; gap: 8px; align-items: center; justify-content: center; border: 0; background: transparent; padding: 13px; border-radius: 10px; font-weight: 900; color: var(--ink-2); cursor: pointer; font-size: 1rem; }
    .tabs button.on { background: var(--navy); color: #fff; }
    .count { background: var(--gold); color: var(--navy-900); border-radius: 999px; font-size: .75rem; padding: 1px 8px; }
    .cv-wrap { max-width: 860px; margin: 0 auto; }
    .cv-acts { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-bottom: 16px; }
    .grp { margin: 10px 0 14px; font-size: 1.3rem; }
    .doc-grid { margin-bottom: 26px; }
    .note { display: flex; gap: 6px; align-items: center; justify-content: center; color: var(--muted); font-size: .85rem; margin-top: 26px; text-align: center; }
    @media (max-width: 600px) { .hero-in { flex-direction: column; text-align: center; } .tabs { flex-direction: column; } }
  `,
})
export class SharePage implements OnInit {
  private auth = inject(AuthService);
  private cvSvc = inject(CvService);
  private docsSvc = inject(DocumentsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly id = input.required<string>();

  protected state = signal<'loading' | 'ok' | 'error'>('loading');
  protected cv = signal<Cv | null>(null);
  protected docs = signal<VaultDocument[] | null>(null);
  protected tab = signal<'cv' | 'docs' | 'gallery'>('cv');
  protected viewing = signal<VaultDocument | null>(null);
  private preview = viewChild<CvPreview>('preview');

  protected groups = computed(() => {
    const list = this.docs() ?? [];
    return [
      ...PUBLIC_TYPES.map((t) => ({ label: plural(t.label), items: list.filter((d) => d.type === t.value) })),
      ...PRIVATE_TYPES.map((t) => ({ label: t.label, items: list.filter((d) => d.type === t.value) })),
    ].filter(
      (g) => g.items.length,
    );
  });

  async ngOnInit() {
    const id = this.id();
    let key = this.route.snapshot.queryParamMap.get('k');
    try {
      if (key) localStorage.setItem(LS + id, key);
      else key = localStorage.getItem(LS + id);
    } catch {}

    try {
      const p = await firstValueFrom(this.auth.firstProfile());
      // l'admin (session déverrouillée) lit directement ; un visiteur relie sa session au lien
      if (p?.role !== 'admin') {
        if (!key) throw new Error('clé absente');
        const uid = await this.auth.ensureVisitor();
        await this.cvSvc.claimShare(uid, id, key);
      }
      const share = await firstValueFrom(this.cvSvc.watchShare(id));
      if (!share) throw new Error('lien inconnu');
      const cv = await this.cvSvc.get(share.cvId);
      if (!cv) throw new Error('CV absent');
      this.cv.set(cv);
      this.state.set('ok');
      if (this.route.snapshot.queryParamMap.has('k')) {
        this.router.navigate([], { queryParams: {}, replaceUrl: true });
      }
      this.docs.set(await firstValueFrom(this.docsSvc.listPublic()));
    } catch (e) {
      console.warn(e);
      this.state.set('error');
    }
  }

  download() {
    const c = this.cv();
    if (!c) return;
    printCv(this.preview()?.pageElement() ?? null, `CV ${c.data.firstName} ${c.data.lastName}`);
  }
}

function plural(label: string) {
  if (label === 'Autre') return 'Autres documents';
  if (label.startsWith('Lettre')) return 'Lettres de recommandation';
  return label.endsWith('s') ? label : label + 's';
}
