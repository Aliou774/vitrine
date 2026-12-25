import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { SecurityService, codeIssue } from '../../core/security.service';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { environment } from '../../../environments/environment';

type Mode = 'loading' | 'enter' | 'setup' | 'recover' | 'key';
const MAX_ATTEMPTS = 5;

/** Étape 2 de la connexion admin : code secret (haché dans Firestore) */
@Component({
  selector: 'app-verification',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth.scss',
  template: `
    <section class="banner-card">
      <div class="banner">
        <h1>{{ brand.title }}</h1>
        <p class="sub">{{ brand.subtitle }}</p>
        <div class="tricolor"><i class="g"></i><i class="y"></i><i class="d"></i><i class="y"></i><i class="r"></i></div>
      </div>

      <div class="form">
        <div class="steps-ind">
          <span class="done"><app-icon name="check" [size]="14" /> Mot de passe</span>
          <i></i>
          <span class="cur"><app-icon name="lock" [size]="14" /> Code secret</span>
        </div>

        @if (error()) {
          <div class="alert error"><app-icon name="ban" /> {{ error() }}</div>
        }

        @switch (mode()) {
          @case ('loading') {
            <div class="sent"><span class="spinner lg" style="color: var(--navy)"></span></div>
          }

          <!-- ============ Saisie du code ============ -->
          @case ('enter') {
            <form (ngSubmit)="verify()" #f="ngForm">
              <div class="form-head">
                <h2>Code secret</h2>
                <p>Seconde vérification avant d’accéder à la plateforme</p>
              </div>
              <div class="field">
                <label for="code">Votre code secret</label>
                <div class="input-wrap">
                  <input id="code" class="input code-input" [type]="show() ? 'text' : 'password'" name="code"
                         autocomplete="one-time-code" [(ngModel)]="code" required autofocus />
                  <button type="button" class="eye" (click)="show.set(!show())" aria-label="Afficher le code">
                    <app-icon [name]="show() ? 'eye-off' : 'eye'" [size]="20" />
                  </button>
                </div>
                @if (attempts() > 0) {
                  <span class="hint">Tentatives restantes : {{ maxAttempts - attempts() }}</span>
                }
              </div>
              <button class="btn btn-primary block lg submit" type="submit" [disabled]="busy() || !f.valid">
                @if (busy()) { <span class="spinner"></span> Vérification… } @else { <app-icon name="shield" /> Valider }
              </button>
              <div class="links">
                <a tabindex="0" (click)="goRecover()" (keydown.enter)="goRecover()">Code secret oublié ?</a>
                <a tabindex="0" (click)="cancel()" (keydown.enter)="cancel()">Annuler</a>
              </div>
            </form>
          }

          <!-- ============ Première configuration ============ -->
          @case ('setup') {
            <form (ngSubmit)="create()" #f="ngForm">
              <div class="form-head">
                <h2>Créez votre code secret</h2>
                <p>Il vous sera demandé à chaque connexion, après le mot de passe.</p>
              </div>
              <ng-container *ngTemplateOutlet="newCodeFields" />
              <button class="btn btn-primary block lg submit" type="submit" [disabled]="busy() || !f.valid">
                @if (busy()) { <span class="spinner"></span> } Enregistrer mon code
              </button>
            </form>
          }

          <!-- ============ Récupération ============ -->
          @case ('recover') {
            <form (ngSubmit)="recover()" #f="ngForm">
              <div class="form-head">
                <h2>Code oublié</h2>
                <p>Saisissez la clé de secours obtenue lors de la création du code.</p>
              </div>
              <div class="field">
                <label for="rk">Clé de secours</label>
                <input id="rk" class="input mono" name="rk" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" [(ngModel)]="recoveryKey" required />
              </div>
              <ng-container *ngTemplateOutlet="newCodeFields" />
              <button class="btn btn-primary block lg submit" type="submit" [disabled]="busy() || !f.valid">
                @if (busy()) { <span class="spinner"></span> } Définir le nouveau code
              </button>
              <div class="links">
                <a tabindex="0" (click)="mode.set('enter'); error.set('')" (keydown.enter)="mode.set('enter')">← Retour</a>
                <a routerLink="/recuperation">Clé de secours perdue ?</a>
              </div>
            </form>
          }

          <!-- ============ Clé de secours ============ -->
          @case ('key') {
            <div class="form-head">
              <h2>Votre clé de secours</h2>
              <p>Elle permet de redéfinir le code secret en cas d’oubli. Elle ne sera plus jamais affichée.</p>
            </div>
            <div class="rkey mono">{{ newKey() }}</div>
            <div class="rkey-actions">
              <button class="btn btn-outline sm" type="button" (click)="copyKey()"><app-icon name="copy" [size]="16" /> Copier</button>
              <button class="btn btn-outline sm" type="button" (click)="downloadKey()"><app-icon name="download" [size]="16" /> Télécharger (.txt)</button>
            </div>
            <label class="check">
              <input type="checkbox" [(ngModel)]="saved" /> J’ai conservé ma clé de secours en lieu sûr
            </label>
            <button class="btn btn-primary block lg submit" (click)="enter()" [disabled]="!saved">
              Accéder au tableau de bord
            </button>
          }
        }

        <ng-template #newCodeFields>
          <div class="field">
            <label for="n1">Nouveau code secret</label>
            <input id="n1" class="input code-input" type="password" name="n1" autocomplete="new-password" [(ngModel)]="newCode" required minlength="6" />
            <span class="hint">6 caractères minimum ; 8 ou plus, avec lettres et chiffres, c’est mieux.</span>
          </div>
          <div class="field">
            <label for="n2">Confirmez le code</label>
            <input id="n2" class="input code-input" type="password" name="n2" autocomplete="new-password" [(ngModel)]="newCode2" required />
          </div>
        </ng-template>

        <div class="secure"><app-icon name="lock" [size]="16" /> Le code est haché (PBKDF2) : il n’est jamais enregistré en clair</div>
      </div>
    </section>
  `,
  styles: `
    .steps-ind {
      display: flex; align-items: center; justify-content: center; gap: 10px;
      margin-bottom: 26px; font-size: .85rem; font-weight: 900;
      span { display: inline-flex; gap: 6px; align-items: center; padding: 5px 12px; border-radius: 999px; }
      .done { background: var(--ok-bg); color: var(--ok); }
      .cur { background: var(--navy); color: #fff; }
      i { width: 28px; height: 2px; background: var(--line); }
    }
    .code-input { font-size: 1.25rem; letter-spacing: .2em; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace; }
    .links { display: flex; justify-content: space-between; margin-top: 18px; a { font-weight: 900; color: var(--navy); cursor: pointer; } }
    .rkey {
      text-align: center; font-size: 1.35rem; font-weight: 700; letter-spacing: .06em; color: var(--navy);
      background: var(--gold-100); border: 2px dashed var(--gold); border-radius: 12px; padding: 18px 10px;
      word-break: break-all;
    }
    .rkey-actions { display: flex; gap: 10px; justify-content: center; margin: 14px 0 20px; }
    .check { display: flex; gap: 10px; align-items: center; font-weight: 700; margin-bottom: 6px; cursor: pointer; }
    .check input { width: 18px; height: 18px; accent-color: var(--navy); }
  `,
})
export class Verification implements OnInit {
  private auth = inject(AuthService);
  private security = inject(SecurityService);
  private router = inject(Router);
  private toast = inject(ToastService);
  protected brand = environment.brand;
  protected maxAttempts = MAX_ATTEMPTS;

  protected mode = signal<Mode>('loading');
  protected error = signal('');
  protected busy = signal(false);
  protected show = signal(false);
  protected attempts = signal(0);
  protected newKey = signal('');

  protected code = '';
  protected newCode = '';
  protected newCode2 = '';
  protected recoveryKey = '';
  protected saved = false;

  async ngOnInit() {
    const s = await this.security.refresh();
    if (s === 'unlocked') return void this.router.navigateByUrl('/admin');
    this.mode.set(s === 'setup' ? 'setup' : 'enter');
  }

  async verify() {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.security.unlock(this.code);
      this.toast.success('Accès autorisé. Bienvenue !');
      this.router.navigateByUrl('/admin');
    } catch {
      this.attempts.update((n) => n + 1);
      this.code = '';
      if (this.attempts() >= MAX_ATTEMPTS) {
        await this.auth.logout();
        this.toast.error('Accès refusé : trop de codes incorrects.');
        this.router.navigateByUrl('/', { replaceUrl: true });
        return;
      }
      this.error.set('Accès refusé : code secret incorrect.');
    } finally {
      this.busy.set(false);
    }
  }

  private checkNew(): boolean {
    const issue = codeIssue(this.newCode);
    if (issue) return this.error.set(issue), false;
    if (this.newCode !== this.newCode2) return this.error.set('Les deux codes ne correspondent pas.'), false;
    return true;
  }

  async create() {
    this.error.set('');
    if (!this.checkNew()) return;
    this.busy.set(true);
    try {
      this.newKey.set(await this.security.setup(this.newCode));
      this.mode.set('key');
    } catch (e) {
      console.error(e);
      this.error.set('Enregistrement impossible. Vérifiez que les règles Firestore sont à jour.');
    } finally {
      this.busy.set(false);
    }
  }

  goRecover() {
    this.error.set('');
    this.mode.set('recover');
  }

  async recover() {
    this.error.set('');
    if (!this.checkNew()) return;
    this.busy.set(true);
    try {
      const key = await this.security.recover(this.recoveryKey, this.newCode);
      await this.security.unlock(this.newCode);
      this.newKey.set(key);
      this.mode.set('key');
      this.toast.success('Nouveau code enregistré.');
    } catch {
      this.error.set('Clé de secours incorrecte.');
    } finally {
      this.busy.set(false);
    }
  }

  copyKey() {
    navigator.clipboard?.writeText(this.newKey()).then(() => this.toast.success('Clé copiée.'));
  }

  downloadKey() {
    const txt = `Vitrine — clé de secours du code secret\n\n${this.newKey()}\n\nGénérée le ${new Date().toLocaleString('fr-FR')}.\nConservez-la hors ligne. Elle permet de redéfinir le code secret en cas d'oubli.\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
    a.download = 'vitrine-cle-de-secours.txt';
    a.click();
  }

  enter() {
    this.router.navigateByUrl('/admin');
  }

  async cancel() {
    await this.auth.logout();
    this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
