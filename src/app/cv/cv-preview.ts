import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Cv } from '../core/models';
import { CvRender } from './cv-render';

const A4_PX = 793.7; // 210 mm à 96 dpi

/** Aperçu à l'échelle : le CV A4 est réduit pour tenir dans la largeur disponible */
@Component({
  selector: 'app-cv-preview',
  imports: [CvRender],
  changeDetection: ChangeDetectionStrategy.Default,
  host: { class: 'cv-preview', '[style.height.px]': 'height()' },
  template: `
    <div class="scaler" #scaler [style.transform]="'scale(' + scale() + ')'">
      <app-cv-render [cv]="cv()" />
    </div>
  `,
  styles: `
    :host { display: block; position: relative; overflow: hidden; }
    .scaler { position: absolute; top: 0; left: 0; width: 210mm; transform-origin: top left; }
    :host-context(.shadowed) .scaler ::ng-deep .cv-page { box-shadow: 0 10px 40px rgba(8, 22, 56, .18); }
  `,
})
export class CvPreview implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  readonly cv = input.required<Cv>();
  /** hauteur maximale affichée (px) — 0 = tout le CV */
  readonly maxHeight = input(0);

  private scaler = viewChild.required<ElementRef<HTMLElement>>('scaler');
  protected scale = signal(0.5);
  protected height = signal(560);
  private ro?: ResizeObserver;

  ngAfterViewInit() {
    const update = () => {
      const w = this.host.nativeElement.clientWidth || 1;
      const s = w / A4_PX;
      const h = this.scaler().nativeElement.offsetHeight * s;
      this.scale.set(s);
      this.height.set(this.maxHeight() ? Math.min(h, this.maxHeight()) : h);
    };
    this.ro = new ResizeObserver(update);
    this.ro.observe(this.host.nativeElement);
    this.ro.observe(this.scaler().nativeElement);
    update();
  }

  ngOnDestroy() {
    this.ro?.disconnect();
  }

  /** Élément A4 à imprimer */
  pageElement(): HTMLElement | null {
    return this.scaler().nativeElement.querySelector('.cv-page');
  }
}

/**
 * Impression / « Enregistrer en PDF » : la page A4 est clonée dans un conteneur dédié,
 * seul visible pendant l'impression (voir src/cv-templates.scss).
 */
export function printCv(page: HTMLElement | null, fileName: string) {
  if (!page) return;
  document.getElementById('cv-print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'cv-print-root';
  root.appendChild(page.cloneNode(true));
  document.body.appendChild(root);
  document.body.classList.add('print-cv');
  const previousTitle = document.title;
  document.title = fileName; // nom proposé pour le PDF
  const cleanup = () => {
    document.body.classList.remove('print-cv');
    root.remove();
    document.title = previousTitle;
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  // laisse le temps aux images (photo) d'être prêtes
  setTimeout(() => window.print(), 150);
}
