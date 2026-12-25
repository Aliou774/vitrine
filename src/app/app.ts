import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { ToastService } from './core/toast.service';
import { Icon } from './shared/icon';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected auth = inject(AuthService);
  protected toast = inject(ToastService);
  private router = inject(Router);
  protected brand = environment.brand;
  protected year = new Date().getFullYear();

  protected initials(name: string | undefined) {
    return (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]!.toUpperCase())
      .join('');
  }

  async logout() {
    await this.auth.logout();
    // retour à la page de départ : on quitte complètement l'administration
    await this.router.navigateByUrl('/', { replaceUrl: true });
    this.toast.show('Vous êtes déconnecté.');
  }
}
