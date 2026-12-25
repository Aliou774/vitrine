/** Préparation des fichiers dans le navigateur, avant envoi */

export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const PHOTO_MAX_SIDE = 1600;
const THUMB_MAX_SIDE = 480;

export interface PreparedMedia {
  kind: 'photo' | 'video';
  blob: Blob;
  mime: string;
  thumb: string;
  width: number;
  height: number;
  duration?: number;
}

export class MediaError extends Error {}

function fit(w: number, h: number, max: number) {
  const r = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * r), h: Math.round(h * r) };
}

function drawTo(src: CanvasImageSource, sw: number, sh: number, max: number) {
  const { w, h } = fit(sw, sh, max);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

const toBlob = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new MediaError('conversion'))), 'image/jpeg', q));

/** Photo : 1600 px max, JPEG compressé (~150–400 Ko) + miniature 480 px */
export async function preparePhoto(file: File): Promise<PreparedMedia> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new MediaError('Format d’image non pris en charge (HEIC ?). Exportez-la en JPEG ou PNG.');
  }
  const full = drawTo(bmp, bmp.width, bmp.height, PHOTO_MAX_SIDE);
  let blob = await toBlob(full, 0.85);
  if (blob.size > 1_200_000) blob = await toBlob(full, 0.72);
  const thumb = drawTo(bmp, bmp.width, bmp.height, THUMB_MAX_SIDE).toDataURL('image/jpeg', 0.72);
  return { kind: 'photo', blob, mime: 'image/jpeg', thumb, width: full.width, height: full.height };
}

/** Vidéo : vérifie qu'elle est lisible, ≤ 20 Mo, et en extrait une image de couverture */
export async function prepareVideo(file: File): Promise<PreparedMedia> {
  if (file.size > MAX_VIDEO_BYTES) {
    throw new MediaError(`« ${file.name} » dépasse 20 Mo. Raccourcissez-la ou exportez-la en 720p.`);
  }
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    await waitFor(v, 'loadeddata', 12_000);
    const duration = isFinite(v.duration) ? v.duration : 0;
    v.currentTime = Math.min(1, duration / 3 || 0);
    await waitFor(v, 'seeked', 8_000).catch(() => undefined);
    if (!v.videoWidth) throw new Error();
    const thumb = drawTo(v, v.videoWidth, v.videoHeight, THUMB_MAX_SIDE).toDataURL('image/jpeg', 0.72);
    return {
      kind: 'video',
      blob: file,
      mime: file.type || 'video/mp4',
      thumb,
      width: v.videoWidth,
      height: v.videoHeight,
      duration: Math.round(duration),
    };
  } catch (e) {
    if (e instanceof MediaError) throw e;
    throw new MediaError(`« ${file.name} » n’est pas lisible par le navigateur. Exportez-la en MP4 (H.264).`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function waitFor(el: HTMLMediaElement, ev: string, ms: number) {
  return new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    el.addEventListener(ev, () => (clearTimeout(t), res()), { once: true });
    el.addEventListener('error', () => (clearTimeout(t), rej(new Error('error'))), { once: true });
  });
}

export function formatDuration(s?: number) {
  if (!s) return '';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
