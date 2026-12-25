import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CvService } from '../../core/cv.service';
import { ToastService } from '../../core/toast.service';
import { Cv, CvData } from '../../core/models';
import { CV_ACCENTS, CV_TEMPLATES, LANGUAGE_LEVELS, LABEL_SUGGESTIONS } from '../../cv/cv-templates';
import { CvPreview, printCv } from '../../cv/cv-preview';
import { Icon } from '../../shared/icon';

type ListKey = 'experiences' | 'education' | 'skills' | 'languages' | 'certifications' | 'projects';
type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const BLANK: Record<ListKey, () => object> = {
  experiences: () => ({ role: '', company: '', location: '', start: '', end: '', description: '' }),
  education: () => ({ degree: '', school: '', location: '', start: '', end: '', details: '' }),
  skills: () => ({ name: '', level: 4 }),
  languages: () => ({ name: '', level: 'Courant (C1)' }),
  certifications: () => ({ name: '', issuer: '', year: '' }),
  projects: () => ({ name: '', description: '', link: '' }),
};

@Component({
  selector: 'app-cv-editor',
  imports: [FormsModule, RouterLink, CvPreview, Icon],
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './cv-editor.html',
  styleUrl: './cv-editor.scss',
})
export class CvEditor implements OnInit, OnDestroy {
  private svc = inject(CvService);
  private toast = inject(ToastService);
  private router = inject(Router);

  /** :id de la route */
  readonly id = input.required<string>();

  protected cv = signal<Cv | null>(null);
  protected notFound = signal(false);
  protected state = signal<SaveState>('saved');
  protected tab = signal<'form' | 'design'>('form');
  /** instantané pour les miniatures des modèles (rafraîchi à l'enregistrement) */
  private snapshot = signal<Cv | null>(null);
  protected thumbs = computed(() => {
    const s = this.snapshot();
    return s ? CV_TEMPLATES.map((t) => ({ t, cv: { ...s, template: t.id } })) : [];
  });

  protected accents = CV_ACCENTS;
  protected langLevels = LANGUAGE_LEVELS;
  protected labelSuggestions = LABEL_SUGGESTIONS;
  protected templateName = computed(() => CV_TEMPLATES.find((t) => t.id === this.cv()?.template)?.name ?? '');

  private preview = viewChild<CvPreview>('preview');
  private timer: ReturnType<typeof setTimeout> | null = null;

  async ngOnInit() {
    try {
      const cv = await this.svc.get(this.id());
      if (!cv) return this.notFound.set(true);
      this.cv.set(cv);
      this.snapshot.set(this.clone(cv));
    } catch {
      this.notFound.set(true);
    }
  }

  ngOnDestroy() {
    if (this.timer) clearTimeout(this.timer);
    if (this.state() === 'dirty') void this.save(true);
  }

  /** copie pour les miniatures (les horodatages Firestore ne se clonent pas) */
  private clone(cv: Cv): Cv {
    return { ...cv, data: JSON.parse(JSON.stringify(cv.data)) };
  }

  protected get d(): CvData {
    return this.cv()!.data;
  }

  /* ---------------------------------------------------------- sauvegarde */

  touch() {
    this.state.set('dirty');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(true), 1500);
  }

  async save(silent = false) {
    const cv = this.cv();
    if (!cv) return;
    if (this.timer) clearTimeout(this.timer);
    this.state.set('saving');
    try {
      await this.svc.save(cv);
      this.state.set('saved');
      this.snapshot.set(this.clone(cv));
      if (!silent) this.toast.success('CV enregistré.');
    } catch (e) {
      console.error(e);
      this.state.set('error');
      if (!silent) this.toast.error('Enregistrement impossible.');
    }
  }

  /* ------------------------------------------------------------ design */

  setTemplate(id: string) {
    this.cv.update((c) => (c ? { ...c, template: id } : c));
    this.touch();
  }

  setAccent(id: string) {
    this.cv.update((c) => (c ? { ...c, accent: id } : c));
    this.touch();
  }

  /* ------------------------------------------------------------- photo */

  async pickPhoto(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) return this.toast.error('Choisissez une image (JPG, PNG…).');
    try {
      const photo = await squarePhoto(f, 560);
      this.cv.update((c) => (c ? { ...c, photo } : c));
      this.touch();
    } catch {
      this.toast.error('Image illisible.');
    }
  }

  removePhoto() {
    this.cv.update((c) => (c ? { ...c, photo: '' } : c));
    this.touch();
  }

  /* ------------------------------------------------------------ listes */

  add(key: ListKey) {
    (this.d[key] as object[]).push(BLANK[key]());
    this.touch();
  }

  remove(key: ListKey, i: number) {
    (this.d[key] as object[]).splice(i, 1);
    this.touch();
  }

  move(key: ListKey, i: number, dir: -1 | 1) {
    const list = this.d[key] as object[];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.touch();
  }

  /* ----------------------------------------------------------- export */

  download() {
    const c = this.cv();
    if (!c) return;
    const name = `CV ${c.data.firstName} ${c.data.lastName} - ${c.label}`.replace(/[^\p{L}\p{N} _.-]/gu, '').trim();
    printCv(this.preview()?.pageElement() ?? null, name);
  }

  back() {
    this.router.navigate(['/admin'], { queryParams: { onglet: 'cvs' } });
  }
}

/** Recadre au centre en carré et compresse en JPEG (data URL ~ 60–120 Ko) */
async function squarePhoto(file: File, size: number): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2.6, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.86);
}
