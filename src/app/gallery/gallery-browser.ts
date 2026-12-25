import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { catchError, of, switchMap } from 'rxjs';
import { Album, MediaItem } from '../core/models';
import { GalleryService } from './gallery.service';
import { formatDuration } from './media-utils';
import { Lightbox } from './lightbox';
import { Icon } from '../shared/icon';

/** Galerie en lecture seule (recruteurs) : dossiers publics, mosaïque, visionneuse */
@Component({
  selector: 'app-gallery-browser',
  imports: [DatePipe, Lightbox, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!album()) {
      @if (albums() === undefined) {
        <div class="empty"><span class="spinner lg"></span></div>
      } @else if (!albums()!.length) {
        <div class="card empty">
          <div class="empty-icon"><app-icon name="image" [size]="28" /></div>
          <h4>Aucune photo publiée</h4>
        </div>
      } @else {
        <div class="albums">
          @for (a of albums(); track a.id) {
            <button class="album" (click)="openId.set(a.id)">
              <div class="cover">
                @if (a.coverThumb) { <img [src]="a.coverThumb" alt="" loading="lazy" /> } @else { <app-icon name="folder" [size]="40" /> }
              </div>
              <div class="body">
                <h3>{{ a.title }}</h3>
                <p class="meta">@if (a.date) { {{ a.date | date: 'MMMM y' }} }@if (a.place) { · {{ a.place }} }</p>
                <p class="counts">
                  @if (a.photoCount) { <span><app-icon name="image" [size]="14" /> {{ a.photoCount }}</span> }
                  @if (a.videoCount) { <span><app-icon name="video" [size]="14" /> {{ a.videoCount }}</span> }
                </p>
              </div>
            </button>
          }
        </div>
      }
    } @else {
      @let a = album()!;
      <button class="back" (click)="openId.set(null)"><app-icon name="left" [size]="16" /> Tous les albums</button>
      <div class="head">
        <h2 class="section-title">{{ a.title }}</h2>
        <p class="meta">@if (a.date) { {{ a.date | date: 'EEEE d MMMM y' }} }@if (a.place) { · {{ a.place }} }</p>
        @if (a.description) { <p class="desc">{{ a.description }}</p> }
      </div>
      @if (items() === null) {
        <div class="empty"><span class="spinner lg"></span></div>
      } @else {
        <div class="mosaic">
          @for (m of items(); track m.id; let i = $index) {
            <button class="tile" (click)="viewIndex.set(i)" [attr.aria-label]="m.caption || 'Ouvrir'">
              <img [src]="m.thumb" alt="" loading="lazy" />
              @if (m.kind === 'video') {
                <span class="play"><app-icon name="play" [size]="20" /></span>
                <span class="dur">{{ duration(m.duration) }}</span>
              }
              @if (m.caption) { <span class="cap">{{ m.caption }}</span> }
            </button>
          }
        </div>
      }
      @if (viewIndex() !== null) {
        <app-lightbox [items]="items()!" [index]="viewIndex()!" (indexChange)="viewIndex.set($event)" [albumTitle]="a.title" (closed)="viewIndex.set(null)" />
      }
    }
  `,
  styles: `
    .albums { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 18px; }
    .album { text-align: left; padding: 0; border: 1px solid var(--line); border-radius: 14px; background: #fff; overflow: hidden; cursor: pointer; transition: transform .18s, box-shadow .18s; }
    .album:hover { transform: translateY(-3px); box-shadow: var(--shadow); }
    .cover { aspect-ratio: 4 / 3; background: var(--navy); background-image: var(--pattern-dark); display: grid; place-items: center; color: var(--gold-300); border-bottom: 3px solid var(--gold); }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .body { padding: 12px 14px 14px; }
    h3 { font-size: 1.05rem; font-weight: 900; color: var(--navy); }
    .meta { margin: 2px 0 0; color: var(--muted); font-size: .88rem; text-transform: capitalize; }
    .counts { display: flex; gap: 14px; margin: 8px 0 0; color: var(--ink-2); font-weight: 700; font-size: .85rem; }
    .counts span { display: inline-flex; gap: 5px; align-items: center; }
    .back { display: inline-flex; gap: 6px; align-items: center; border: 0; background: none; font-weight: 900; color: var(--navy); cursor: pointer; padding: 0; margin-bottom: 12px; }
    .head { margin-bottom: 18px; }
    .desc { margin: 8px 0 0; color: var(--ink-2); max-width: 760px; white-space: pre-line; }
    .mosaic { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); grid-auto-rows: 180px; gap: 10px; }
    .tile { position: relative; padding: 0; border: 0; border-radius: 10px; overflow: hidden; cursor: zoom-in; background: var(--navy); }
    .tile:nth-child(7n + 1) { grid-row: span 2; }
    .tile img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .3s; }
    .tile:hover img { transform: scale(1.05); }
    .play { position: absolute; inset: 0; margin: auto; width: 50px; height: 50px; border-radius: 50%; background: rgba(11,30,74,.75); color: #fff; display: grid; place-items: center; border: 2px solid rgba(255,255,255,.85); }
    .dur { position: absolute; right: 8px; top: 8px; background: rgba(0,0,0,.7); color: #fff; font-size: .75rem; font-weight: 900; padding: 2px 6px; border-radius: 4px; }
    .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 10px 8px; color: #fff; font-size: .85rem; font-weight: 700; text-align: left; background: linear-gradient(transparent, rgba(0,0,0,.7)); opacity: 0; transition: opacity .2s; }
    .tile:hover .cap { opacity: 1; }
    @media (max-width: 600px) { .mosaic { grid-template-columns: 1fr 1fr; grid-auto-rows: 130px; } .cap { opacity: 1; } }
  `,
})
export class GalleryBrowser {
  private svc = inject(GalleryService);

  protected albums = toSignal(this.svc.albums(true).pipe(catchError(() => of([] as Album[]))));
  protected openId = signal<string | null>(null);
  protected album = computed(() => this.albums()?.find((a) => a.id === this.openId()) ?? null);
  protected items = toSignal(
    toObservable(this.openId).pipe(
      switchMap((id) => (id ? this.svc.media(id, true).pipe(catchError(() => of([] as MediaItem[]))) : of(null))),
    ),
    { initialValue: null as MediaItem[] | null },
  );
  protected viewIndex = signal<number | null>(null);
  protected duration = formatDuration;
}
