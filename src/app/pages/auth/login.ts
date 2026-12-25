import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../core/toast.service';
import { AuthService, authErrorMessage } from '../../core/auth.service';
import { Icon } from '../../shared/icon';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login',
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

      <!-- ================= Visiteur ================= -->
      <div class="visitor">
        <div class="v-text">
          <span class="eyebrow">Recruteur, école, partenaire</span>
          <h2>Consulter les diplômes</h2>
          <p>Aucun compte n’est nécessaire : envoyez une demande, vous recevrez votre lien d’accès par e-mail dès sa validation.</p>
        </div>
        <a class="btn btn-gold lg" routerLink="/demande"><app-icon name="ticket" /> Demander un ticket de visite</a>
        @if (hasPending) {
          <a class="follow" routerLink="/visite">Suivre ma demande en cours →</a>
        }
      </div>

      <!-- ================= Administrateur ================= -->
      <div class="form">
        @if (alert) {
          <div class="alert info"><app-icon name="ticket" /> Nouvelle demande de ticket : connectez-vous pour la traiter dans l’onglet « Tickets ».</div>
        }
        <div class="form-head">
          <h2>Connexion</h2>
          <p>Espace administrateur</p>
        </div>

          <form (ngSubmit)="submit()" #f="ngForm">
            @if (error()) {
              <div class="alert error"><app-icon name="x" /> {{ error() }}</div>
            }
            @if (info()) {
              <div class="alert ok"><app-icon name="check" /> {{ info() }}</div>
            }

            <div class="field">
              <label for="email">Adresse e-mail</label>
              <input id="email" class="input" type="email" name="email" autocomplete="username"
                     placeholder="vous@exemple.com" [(ngModel)]="email" required />
            </div>

            <div class="field">
              <div class="label-row">
                <label for="pwd">Mot de passe</label>
                <a routerLink="/recuperation">Mot de passe oublié ?</a>
              </div>
              <div class="input-wrap">
                <input id="pwd" class="input" [type]="show() ? 'text' : 'password'" name="password"
                       autocomplete="current-password" placeholder="••••••••" [(ngModel)]="password" required />
                <button type="button" class="eye" (click)="show.set(!show())"
                        [attr.aria-label]="show() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">
                  <app-icon [name]="show() ? 'eye-off' : 'eye'" [size]="20" />
                </button>
              </div>
            </div>

            <button class="btn btn-primary block lg submit" type="submit" [disabled]="loading() || !f.valid">
              @if (loading()) { <span class="spinner"></span> } Se connecter
            </button>
            <div class="secure"><app-icon name="shield" [size]="16" /> Espace réservé à l’administrateur</div>
          </form>
      </div>
    </section>
  `,
})
export class Login {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  protected alert = (() => {
    const q = inject(ActivatedRoute).snapshot.queryParamMap;
    return q.get('alerte') === 'ticket' || (q.get('continueUrl') ?? '').includes('alerte=ticket');
  })();
  protected brand = environment.brand;
  protected hasPending = (() => {
    try {
      return !!localStorage.getItem('vitrine.ticketId');
    } catch {
      return false;
    }
  })();

  protected email = '';
  protected password = '';
  protected show = signal(false);
  protected loading = signal(false);
  protected error = signal('');
  protected info = signal('');

  async submit() {
    this.error.set('');
    this.info.set('');
    this.loading.set(true);
    try {
      await this.auth.adminLogin(this.email, this.password);
      this.router.navigateByUrl('/verification');
    } catch (e) {
      this.error.set(authErrorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
