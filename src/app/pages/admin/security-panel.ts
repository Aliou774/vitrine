import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SecurityService, codeIssue } from '../../core/security.service';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';

/** Sécurité du compte : changer le code secret (et obtenir une nouvelle clé de secours) */
@Component({
  selector: 'app-security-panel',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel-head">
      <div>
        <h2 class="section-title">Sécurité</h2>
        <p class="muted">Connexion en deux étapes : mot de passe, puis code secret haché (PBKDF2).</p>
      </div>
    </div>

    <div class="grid">
      <section class="card box">
        <h3><app-icon name="lock" /> Changer le code secret</h3>
        @if (newKey()) {
          <p>Nouveau code enregistré. Voici votre <strong>nouvelle clé de secours</strong> (l’ancienne ne fonctionne plus) :</p>
          <div class="rkey">{{ newKey() }}</div>
          <div class="acts">
            <button class="btn btn-outline sm" (click)="copy()"><app-icon name="copy" [size]="15" /> Copier</button>
            <button class="btn btn-primary sm" (click)="newKey.set('')">J’ai conservé ma clé</button>
          </div>
        } @else {
          @if (error()) { <div class="alert error"><app-icon name="x" /> {{ error() }}</div> }
          <form (ngSubmit)="change()" #f="ngForm">
            <div class="field">
              <label for="c1">Nouveau code</label>
              <input id="c1" class="input" type="password" name="c1" autocomplete="new-password" [(ngModel)]="c1" required minlength="6" />
            </div>
            <div class="field">
              <label for="c2">Confirmation</label>
              <input id="c2" class="input" type="password" name="c2" autocomplete="new-password" [(ngModel)]="c2" required />
            </div>
            <button class="btn btn-primary" type="submit" [disabled]="busy() || !f.valid">
              @if (busy()) { <span class="spinner"></span> } Enregistrer
            </button>
          </form>
        }
      </section>

      <section class="card box">
        <h3><app-icon name="shield" /> Comment c’est protégé</h3>
        <ul>
          <li>Le code n’est jamais stocké : seul son haché PBKDF2 (150 000 itérations, sel unique) est enregistré, dans une collection illisible depuis l’application.</li>
          <li>Les règles Firestore refusent toute donnée d’administration tant que la session n’a pas été déverrouillée par le bon code.</li>
          <li>Le déverrouillage vaut pour la connexion en cours, 12 h maximum.</li>
          <li>Après 5 codes incorrects, la session est fermée.</li>
        </ul>
      </section>
    </div>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .box { padding: 22px; }
    h3 { display: flex; gap: 8px; align-items: center; font-size: 1.05rem; font-weight: 900; margin-bottom: 14px; }
    ul { margin: 0; padding-left: 18px; color: var(--ink-2); line-height: 1.6; }
    li { margin-bottom: 6px; }
    .rkey { font-family: ui-monospace, Consolas, monospace; font-weight: 700; font-size: 1.1rem; text-align: center; background: var(--gold-100); border: 2px dashed var(--gold); border-radius: 10px; padding: 14px; margin: 10px 0; color: var(--navy); }
    .acts { display: flex; gap: 8px; }
    @media (max-width: 820px) { .grid { grid-template-columns: 1fr; } }
  `,
})
export class SecurityPanel {
  private security = inject(SecurityService);
  private toast = inject(ToastService);
  protected c1 = '';
  protected c2 = '';
  protected busy = signal(false);
  protected error = signal('');
  protected newKey = signal('');

  async change() {
    this.error.set('');
    const issue = codeIssue(this.c1);
    if (issue) return this.error.set(issue);
    if (this.c1 !== this.c2) return this.error.set('Les deux codes ne correspondent pas.');
    this.busy.set(true);
    try {
      this.newKey.set(await this.security.change(this.c1));
      this.c1 = this.c2 = '';
      this.toast.success('Code secret modifié.');
    } catch {
      this.error.set('Modification impossible (session expirée ? reconnectez-vous).');
    } finally {
      this.busy.set(false);
    }
  }

  copy() {
    navigator.clipboard?.writeText(this.newKey()).then(() => this.toast.success('Clé copiée.'));
  }
}
