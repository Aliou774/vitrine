import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../../core/auth.service';
import { Icon } from '../../shared/icon';
import { environment } from '../../../environments/environment';

/** Récupération du compte : mot de passe, code secret, clé de secours */
@Component({
  selector: 'app-recovery',
  imports: [FormsModule, RouterLink, Icon],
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
        <a class="back" routerLink="/connexion">← Retour à la connexion</a>
        <div class="form-head">
          <h2>Récupérer mon compte</h2>
          <p>Choisissez la situation qui vous concerne</p>
        </div>

        <!-- 1. Mot de passe -->
        <details class="case" open>
          <summary><span class="n">1</span> J’ai oublié mon mot de passe</summary>
          @if (sent()) {
            <div class="alert ok"><app-icon name="check" />
              Un e-mail de réinitialisation a été envoyé à {{ email }}. Ouvrez le lien, choisissez un nouveau
              mot de passe, puis reconnectez-vous : votre code secret reste inchangé.</div>
          } @else {
            @if (error()) { <div class="alert error"><app-icon name="x" /> {{ error() }}</div> }
            <form (ngSubmit)="reset()" #f="ngForm">
              <div class="field">
                <label for="email">Adresse e-mail du compte</label>
                <input id="email" class="input" type="email" name="email" autocomplete="email" [(ngModel)]="email" required email />
              </div>
              <button class="btn btn-primary block" type="submit" [disabled]="busy() || !f.valid">
                @if (busy()) { <span class="spinner"></span> } @else { <app-icon name="send" /> } Recevoir le lien de réinitialisation
              </button>
            </form>
          }
        </details>

        <!-- 2. Code secret -->
        <details class="case">
          <summary><span class="n">2</span> J’ai oublié mon code secret</summary>
          <ol>
            <li>Connectez-vous avec votre e-mail et votre mot de passe.</li>
            <li>Sur l’écran « Code secret », cliquez sur <strong>Code secret oublié ?</strong></li>
            <li>Saisissez votre <strong>clé de secours</strong> (format XXXX-XXXX-XXXX-XXXX-XXXX) et choisissez un nouveau code.</li>
          </ol>
          <a class="btn btn-outline block" routerLink="/connexion">Aller à la connexion</a>
        </details>

        <!-- 3. Plus de clé -->
        <details class="case">
          <summary><span class="n">3</span> J’ai perdu le code ET la clé de secours</summary>
          <p>Seul le propriétaire du projet Firebase peut réinitialiser le code :</p>
          <ol>
            <li>Console Firebase → <strong>Firestore Database</strong>.</li>
            <li>Supprimez le document de votre identifiant dans les collections <code>codes</code> et <code>codeSalts</code>.</li>
            <li>Reconnectez-vous : l’application vous proposera de créer un nouveau code secret.</li>
          </ol>
        </details>
      </div>
    </section>
  `,
  styles: `
    .case {
      border: 1px solid var(--line); border-radius: 12px; padding: 0 18px; margin-bottom: 12px; background: #fff;
      summary { list-style: none; cursor: pointer; font-weight: 900; padding: 16px 0; display: flex; gap: 12px; align-items: center; }
      summary::-webkit-details-marker { display: none; }
      &[open] { padding-bottom: 18px; border-color: var(--gold); }
      ol { margin: 0 0 16px; padding-left: 20px; color: var(--ink-2); line-height: 1.7; }
      p { color: var(--ink-2); margin: 0 0 8px; }
      code { background: var(--field); padding: 1px 6px; border-radius: 4px; }
    }
    .n { width: 28px; height: 28px; border-radius: 8px; background: var(--navy); color: var(--gold-300); display: grid; place-items: center; font-size: .85rem; flex-shrink: 0; }
  `,
})
export class Recovery {
  private auth = inject(AuthService);
  protected brand = environment.brand;
  protected email = '';
  protected busy = signal(false);
  protected sent = signal(false);
  protected error = signal('');

  async reset() {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.auth.resetPassword(this.email);
      this.sent.set(true);
    } catch (e) {
      this.error.set(authErrorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
