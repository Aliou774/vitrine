import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from '../../core/auth.service';
import { TicketsService } from '../../core/tickets.service';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { environment } from '../../../environments/environment';

/** Demande de ticket de visite — sans création de compte */
@Component({
  selector: 'app-request',
  imports: [FormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../auth/auth.scss',
  template: `
    <section class="banner-card">
      <div class="banner">
        <h1>{{ brand.title }}</h1>
        <p class="sub">{{ brand.subtitle }}</p>
        <div class="tricolor"><i class="g"></i><i class="y"></i><i class="d"></i><i class="y"></i><i class="r"></i></div>
      </div>

      <form class="form" (ngSubmit)="submit()" #f="ngForm">
        <a class="back" routerLink="/connexion">← Retour</a>
        <div class="form-head">
          <h2>Demande de ticket</h2>
          <p>Pour consulter les diplômes, certificats et attestations de {{ brand.owner }}</p>
        </div>

        @if (error()) {
          <div class="alert error"><app-icon name="x" /> {{ error() }}</div>
        }

        <div class="grid-2">
          <div class="field">
            <label for="name">Nom complet</label>
            <input id="name" class="input" name="name" autocomplete="name" maxlength="100" [(ngModel)]="displayName" required />
          </div>
          <div class="field">
            <label for="org">Structure</label>
            <input id="org" class="input" name="org" autocomplete="organization" maxlength="120"
                   placeholder="Entreprise, école…" [(ngModel)]="organization" />
          </div>
        </div>

        <div class="field">
          <label for="email">Adresse e-mail</label>
          <input id="email" class="input" type="email" name="email" autocomplete="email" [(ngModel)]="email" required email />
          <span class="hint">Votre lien d’accès sera envoyé à cette adresse après validation.</span>
        </div>

        <div class="field">
          <label for="reason">Motif</label>
          <textarea id="reason" class="textarea" name="reason" maxlength="500" [(ngModel)]="reason" required
                    placeholder="Ex. : candidature au poste d'ingénieur réseaux et télécoms chez …"></textarea>
          <span class="hint">{{ reason.length }}/500</span>
        </div>

        <button class="btn btn-gold block lg submit" type="submit" [disabled]="loading() || !f.valid">
          @if (loading()) { <span class="spinner"></span> } @else { <app-icon name="send" /> } Envoyer la demande
        </button>
        <div class="secure"><app-icon name="shield" [size]="16" /> Vos informations servent uniquement à traiter cette demande</div>
      </form>
    </section>
  `,
})
export class RequestTicket {
  private auth = inject(AuthService);
  private tickets = inject(TicketsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  protected brand = environment.brand;

  protected displayName = '';
  protected organization = '';
  protected email = '';
  protected reason = '';
  protected loading = signal(false);
  protected error = signal('');

  async submit() {
    this.error.set('');
    this.loading.set(true);
    try {
      const uid = await this.auth.ensureVisitor();
      const { id, mail } = await this.tickets.request(uid, {
        displayName: this.displayName,
        email: this.email,
        organization: this.organization,
        reason: this.reason,
      });
      try {
        localStorage.setItem('vitrine.ticketId', id);
      } catch {}
      if (!mail.ok) console.warn('Notification admin non envoyée :', mail.reason);
      this.toast.success('Demande envoyée. Vous recevrez un e-mail dès sa validation.');
      this.router.navigateByUrl('/visite');
    } catch (e) {
      console.error(e);
      this.error.set(authErrorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
