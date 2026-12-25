import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Icon } from '../../shared/icon';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero">
      <div class="container">
        <p class="eyebrow">Dossier vérifiable</p>
        <h1 class="display">{{ brand.owner }}</h1>
        <p class="lead">
          Diplômes, certificats et attestations rattachés au CV, consultables en ligne
          après validation d'un ticket d'accès.
        </p>
        <div class="tricolor"><i class="g"></i><i class="y"></i><i class="d"></i><i class="y"></i><i class="r"></i></div>
        <div class="cta">
          @if (auth.isAdmin()) {
            <a class="btn btn-gold lg" routerLink="/admin">Tableau de bord <app-icon name="arrow" /></a>
          } @else if (auth.isVisitor()) {
            <a class="btn btn-gold lg" routerLink="/visite">Mon ticket <app-icon name="arrow" /></a>
          } @else {
            <a class="btn btn-gold lg" routerLink="/demande"><app-icon name="ticket" /> Demander un ticket de visite</a>
            <a class="btn btn-ghost-light lg" routerLink="/connexion">Se connecter</a>
          }
        </div>
      </div>
    </section>

    <section class="container steps">
      @for (s of steps; track s.n) {
        <article class="card step">
          <div class="num">{{ s.n }}</div>
          <app-icon [name]="s.icon" [size]="26" />
          <h3>{{ s.title }}</h3>
          <p>{{ s.text }}</p>
        </article>
      }
    </section>
  `,
  styles: `
    .hero {
      background: var(--navy);
      background-image: var(--pattern-dark);
      color: #fff;
      text-align: center;
      padding: 88px 0 120px;
      border-bottom: 5px solid var(--gold);
    }
    h1 { font-size: clamp(2.4rem, 7vw, 4.6rem); margin: 10px 0 16px; }
    .lead { max-width: 620px; margin: 0 auto 28px; color: #c8d1ea; font-size: 1.15rem; }
    .cta { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin-top: 34px; }
    .steps {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: -64px;
      position: relative;
    }
    .step { padding: 30px 26px; position: relative; box-shadow: var(--shadow); color: var(--navy); }
    .num {
      position: absolute; top: 20px; right: 22px;
      font-family: var(--font-display); font-weight: 700; font-size: 2.4rem; color: var(--gold-100);
    }
    h3 { font-family: var(--font-display); font-weight: 600; font-size: 1.35rem; margin: 14px 0 8px; letter-spacing: .02em; }
    p { margin: 0; color: var(--ink-2); }
    @media (max-width: 820px) { .steps { grid-template-columns: 1fr; } }
  `,
})
export class Landing {
  protected auth = inject(AuthService);
  protected brand = environment.brand;
  protected steps = [
    { n: '01', icon: 'ticket', title: 'Demandez un ticket', text: 'Nom, e-mail et motif suffisent : aucun compte à créer.' },
    { n: '02', icon: 'send', title: 'Recevez votre lien', text: 'Dès la validation par le titulaire, votre lien d’accès personnel arrive par e-mail.' },
    { n: '03', icon: 'award', title: 'Consultez', text: 'Pendant la durée du ticket, consultez et téléchargez diplômes et attestations.' },
  ];
}
