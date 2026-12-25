import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Cv } from '../core/models';
import { CvSectionId, SECTION_TITLES, accentOf, templateOf } from './cv-templates';
import { Icon } from '../shared/icon';

/**
 * Rendu d'un CV au format A4 (210 × 297 mm) selon le modèle choisi.
 * Les styles de chaque modèle sont dans src/cv-templates.scss (globaux, pour l'impression PDF).
 * Change detection par défaut : l'aperçu suit la saisie en direct dans l'éditeur.
 */
@Component({
  selector: 'app-cv-render',
  imports: [NgTemplateOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.Default,
  template: `
    @let c = cv();
    @let d = c.data;
    @let t = tpl();
    <div class="cv-page" [class]="'cv-page cv-t-' + t.id + ' cv-l-' + t.layout"
         [style.--a]="accent().main" [style.--b]="accent().second">

      @switch (t.layout) {
        @case ('banner') {
          <header class="cv-banner">
            <ng-container *ngTemplateOutlet="photo" />
            <div class="cv-id">
              <h1 class="cv-name">{{ d.firstName }} <span>{{ d.lastName }}</span></h1>
              @if (d.title) { <p class="cv-title">{{ d.title }}</p> }
            </div>
          </header>
          <div class="cv-cols">
            <main class="cv-main">
              @for (s of t.main; track s) { <ng-container *ngTemplateOutlet="section; context: { $implicit: s }" /> }
            </main>
            <aside class="cv-side">
              @for (s of t.side; track s) { <ng-container *ngTemplateOutlet="section; context: { $implicit: s }" /> }
            </aside>
          </div>
        }
        @case ('single') {
          <header class="cv-head">
            <ng-container *ngTemplateOutlet="photo" />
            <div class="cv-id">
              <h1 class="cv-name">{{ d.firstName }} <span>{{ d.lastName }}</span></h1>
              @if (d.title) { <p class="cv-title">{{ d.title }}</p> }
              <ng-container *ngTemplateOutlet="contactList; context: { $implicit: 'inline' }" />
            </div>
          </header>
          <main class="cv-main">
            @for (s of t.main; track s) { <ng-container *ngTemplateOutlet="section; context: { $implicit: s }" /> }
          </main>
        }
        @default {
          <aside class="cv-side">
            <ng-container *ngTemplateOutlet="photo" />
            @for (s of t.side; track s) { <ng-container *ngTemplateOutlet="section; context: { $implicit: s }" /> }
          </aside>
          <main class="cv-main">
            <header class="cv-head">
              <h1 class="cv-name">{{ d.firstName }} <span>{{ d.lastName }}</span></h1>
              @if (d.title) { <p class="cv-title">{{ d.title }}</p> }
            </header>
            @for (s of t.main; track s) { <ng-container *ngTemplateOutlet="section; context: { $implicit: s }" /> }
          </main>
        }
      }

      <!-- ===== Photo ===== -->
      <ng-template #photo>
        <div class="cv-photo">
          @if (c.photo) { <img [src]="c.photo" alt="" /> }
          @else { <span class="cv-initials">{{ initials() }}</span> }
        </div>
      </ng-template>

      <!-- ===== Coordonnées ===== -->
      <ng-template #contactList let-mode>
        @if (hasContact()) {
          <ul class="cv-contact" [class.inline]="mode === 'inline'">
            @if (d.email) { <li><app-icon name="mail" [size]="12" /><span>{{ d.email }}</span></li> }
            @if (d.phone) { <li><app-icon name="phone" [size]="12" /><span>{{ d.phone }}</span></li> }
            @if (d.address) { <li><app-icon name="pin" [size]="12" /><span>{{ d.address }}</span></li> }
            @if (d.website) { <li><app-icon name="globe" [size]="12" /><span>{{ clean(d.website) }}</span></li> }
            @if (d.linkedin) { <li><app-icon name="linkedin" [size]="12" /><span>{{ clean(d.linkedin) }}</span></li> }
            @if (d.github) { <li><app-icon name="github" [size]="12" /><span>{{ clean(d.github) }}</span></li> }
          </ul>
        }
      </ng-template>

      <!-- ===== Sections ===== -->
      <ng-template #section let-s>
        @switch (s) {
          @case ('contact') {
            @if (hasContact()) {
              <section class="cv-sec cv-sec-contact">
                <h2 class="cv-h">{{ title('contact') }}</h2>
                <ng-container *ngTemplateOutlet="contactList; context: { $implicit: 'list' }" />
              </section>
            }
          }
          @case ('summary') {
            @if (d.summary.trim()) {
              <section class="cv-sec cv-sec-summary">
                <h2 class="cv-h">{{ title('summary') }}</h2>
                <p class="cv-summary">{{ d.summary }}</p>
              </section>
            }
          }
          @case ('experience') {
            @if (d.experiences.length) {
              <section class="cv-sec cv-sec-timeline">
                <h2 class="cv-h">{{ title('experience') }}</h2>
                @for (e of d.experiences; track $index) {
                  <article class="cv-item">
                    <div class="cv-item-head">
                      <h3>{{ e.role }}</h3>
                      <span class="cv-dates">{{ dates(e.start, e.end) }}</span>
                    </div>
                    <p class="cv-org">{{ e.company }}@if (e.location) { <span> · {{ e.location }}</span> }</p>
                    @if (bullets(e.description).length) {
                      <ul class="cv-bullets">@for (b of bullets(e.description); track $index) { <li>{{ b }}</li> }</ul>
                    }
                  </article>
                }
              </section>
            }
          }
          @case ('education') {
            @if (d.education.length) {
              <section class="cv-sec cv-sec-timeline">
                <h2 class="cv-h">{{ title('education') }}</h2>
                @for (e of d.education; track $index) {
                  <article class="cv-item">
                    <div class="cv-item-head">
                      <h3>{{ e.degree }}</h3>
                      <span class="cv-dates">{{ dates(e.start, e.end, false) }}</span>
                    </div>
                    <p class="cv-org">{{ e.school }}@if (e.location) { <span> · {{ e.location }}</span> }</p>
                    @if (e.details) { <p class="cv-details">{{ e.details }}</p> }
                  </article>
                }
              </section>
            }
          }
          @case ('skills') {
            @if (d.skills.length) {
              <section class="cv-sec cv-sec-skills">
                <h2 class="cv-h">{{ title('skills') }}</h2>
                <ul class="cv-skills">
                  @for (k of d.skills; track $index) {
                    <li>
                      <span class="cv-skill-name">{{ k.name }}</span>
                      <span class="cv-level" [attr.data-level]="k.level">
                        <i [style.width.%]="k.level * 20"></i>
                        @for (n of dots; track n) { <b [class.on]="n <= k.level"></b> }
                      </span>
                    </li>
                  }
                </ul>
              </section>
            }
          }
          @case ('languages') {
            @if (d.languages.length) {
              <section class="cv-sec cv-sec-languages">
                <h2 class="cv-h">{{ title('languages') }}</h2>
                <ul class="cv-langs">
                  @for (l of d.languages; track $index) { <li><strong>{{ l.name }}</strong><span>{{ l.level }}</span></li> }
                </ul>
              </section>
            }
          }
          @case ('certifications') {
            @if (d.certifications.length) {
              <section class="cv-sec cv-sec-certs">
                <h2 class="cv-h">{{ title('certifications') }}</h2>
                <ul class="cv-certs">
                  @for (x of d.certifications; track $index) {
                    <li><strong>{{ x.name }}</strong><span>{{ x.issuer }}@if (x.issuer && x.year) { · }{{ x.year }}</span></li>
                  }
                </ul>
              </section>
            }
          }
          @case ('projects') {
            @if (d.projects.length) {
              <section class="cv-sec cv-sec-projects">
                <h2 class="cv-h">{{ title('projects') }}</h2>
                @for (p of d.projects; track $index) {
                  <article class="cv-item">
                    <div class="cv-item-head"><h3>{{ p.name }}</h3>@if (p.link) { <span class="cv-dates">{{ clean(p.link) }}</span> }</div>
                    @if (p.description) { <p class="cv-details">{{ p.description }}</p> }
                  </article>
                }
              </section>
            }
          }
          @case ('interests') {
            @if (interests().length) {
              <section class="cv-sec cv-sec-interests">
                <h2 class="cv-h">{{ title('interests') }}</h2>
                <ul class="cv-chips">@for (i of interests(); track $index) { <li>{{ i }}</li> }</ul>
              </section>
            }
          }
        }
      </ng-template>
    </div>
  `,
})
export class CvRender {
  readonly cv = input.required<Cv>();
  protected tpl = computed(() => templateOf(this.cv().template));
  protected accent = computed(() => accentOf(this.cv().accent));
  protected dots = [1, 2, 3, 4, 5];

  protected title = (s: CvSectionId) => SECTION_TITLES[s];

  protected initials() {
    const d = this.cv().data;
    return ((d.firstName[0] ?? '') + (d.lastName[0] ?? '')).toUpperCase() || '?';
  }

  protected hasContact() {
    const d = this.cv().data;
    return !!(d.email || d.phone || d.address || d.website || d.linkedin || d.github);
  }

  protected interests() {
    return this.cv()
      .data.interests.split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  protected bullets(text: string): string[] {
    return (text ?? '')
      .split('\n')
      .map((l) => l.replace(/^\s*[-•*·]\s*/, '').trim())
      .filter(Boolean);
  }

  protected dates(start: string, end: string, current = true): string {
    if (!start && !end) return '';
    if (start && !end) return current ? `${start} — Aujourd’hui` : start;
    if (!start) return end;
    return `${start} — ${end}`;
  }

  protected clean(url: string) {
    return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  }
}
