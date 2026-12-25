import { Injectable, inject } from '@angular/core';
import { Auth, sendSignInLinkToEmail } from '@angular/fire/auth';
import { Ticket } from './models';
import { environment } from '../../environments/environment';

export interface NotifyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Notifications envoyées par Firebase Authentication (forfait gratuit Spark).
 *
 * Firebase ne permet pas, sans Cloud Functions (forfait Blaze), d'envoyer un e-mail au texte libre.
 * On utilise donc l'e-mail « lien de connexion » de Firebase comme support :
 *  - nouvelle demande de ticket → e-mail à l'administrateur, le lien ouvre la page de connexion ;
 *  - ticket validé → e-mail au visiteur, le lien ouvre directement sa vitrine.
 * Le texte de l'e-mail est celui de Firebase (« Se connecter à <nom public du projet> »).
 * Limite Spark : 5 e-mails de ce type par jour.
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private auth = inject(Auth);

  private origin() {
    return (environment.publicUrl || location.origin).replace(/\/$/, '');
  }

  visitLink(t: Pick<Ticket, 'id' | 'key'>) {
    return `${this.origin()}/visite?t=${encodeURIComponent(t.id)}&k=${encodeURIComponent(t.key)}`;
  }

  private async send(to: string, url: string): Promise<NotifyResult> {
    try {
      this.auth.languageCode = 'fr';
      await sendSignInLinkToEmail(this.auth, to, { url, handleCodeInApp: true });
      return { ok: true };
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      const reasons: Record<string, string> = {
        'auth/quota-exceeded': 'limite de 5 e-mails par jour atteinte',
        'auth/operation-not-allowed': 'option « Lien envoyé par e-mail » non activée dans Firebase',
        'auth/unauthorized-continue-uri': 'domaine non autorisé dans Firebase',
        'auth/invalid-email': 'adresse e-mail invalide',
      };
      console.warn('Notification Firebase non envoyée :', code || e);
      return { ok: false, reason: reasons[code] ?? 'erreur Firebase' };
    }
  }

  /** Alerte à l'administrateur : une nouvelle demande de ticket est arrivée */
  newRequest(): Promise<NotifyResult> {
    return this.send(environment.adminEmail, `${this.origin()}/connexion?alerte=ticket`);
  }

  /** Ticket validé : le visiteur reçoit le lien qui ouvre sa vitrine */
  approved(t: Ticket): Promise<NotifyResult> {
    return this.send(t.email, this.visitLink(t));
  }
}
