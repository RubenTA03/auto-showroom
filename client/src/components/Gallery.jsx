// Photo gallery of a car: a large view and a strip of thumbnails. The large photo cross-fades when another one
// is chosen; thumbnails are buttons (arrow keys, Home and End move between them), images load lazily, and every
// photo carries its own credit line (author, licence, original file, "resized").
// Data shape of a photo: see shared/catalog.js (fordT1911).
// With `paintId` (configurator), a photo that has a paint mask and a reviewed preview for that paint is shown
// recoloured on a canvas, labelled as a simulation, with one click back to the original photo.
import { useEffect, useRef, useState } from 'react';
import { COLORS } from '../../../shared/catalog.js';
import { paintMaskFor } from '../../../shared/paintMasks.js';
import { useI18n } from '../i18n/index.jsx';
import { paintStats, recolor } from '../paint/recolor.js';

const url = (p) => `${import.meta.env.BASE_URL}${p}`;
const photoName = (ph) => ph.src.split('/').pop().replace(/.webp$/, '');

/** The paint mask of a photo and whether a reviewed simulated preview exists for `paintId`. */
export function paintPreviewFor(modelId, ph, paintId) {
  const mask = ph && paintMaskFor(modelId, photoName(ph));
  if (!mask || !paintId || paintId === mask.paint) return { mask, preview: false };
  return { mask, preview: mask.good.includes(paintId) };
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});
const pixels = (img) => {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
};
const cache = new Map(); // photo src -> { photo, mask, stats } (decoded once per page)

/** Canvas with the photo recoloured to `hex` (paint pixels only); empty until ready. */
function PaintCanvas({ ph, mask, hex, sheen, onReady }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    (async () => {
      let entry = cache.get(ph.src);
      if (!entry) {
        const [img, m] = await Promise.all([loadImage(url(ph.src)), loadImage(url(mask))]);
        const photo = pixels(img);
        const mrgba = pixels(m).data;
        const alpha = new Uint8Array(mrgba.length / 4);
        for (let i = 0; i < alpha.length; i += 1) alpha[i] = mrgba[i * 4];
        entry = { photo, mask: alpha, stats: paintStats(photo.data, alpha) };
        cache.set(ph.src, entry);
      }
      if (!live || !ref.current) return;
      const { photo } = entry;
      const out = new ImageData(photo.width, photo.height);
      recolor(photo.data, entry.mask, out.data, hex, entry.stats, { sheen });
      const c = ref.current;
      c.width = photo.width;
      c.height = photo.height;
      c.getContext('2d').putImageData(out, 0, 0);
      c.classList.add('is-loaded');
      onReady?.();
    })().catch(() => { /* preview unavailable: the original photo stays */ });
    return () => { live = false; };
  }, [ph.src, mask, hex, sheen]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="gallery-photo gallery-paint" aria-hidden="true" />;
}

export default function Gallery({ model, className = '', paintId, overlay = null }) {
  const { t } = useI18n();
  const photos = model.photos ?? [];
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState([0]); // photos stacked in the large view (the newest fades in on top)
  const [original, setOriginal] = useState(false); // simulated paint switched off by the visitor
  const thumbs = useRef([]);
  // a new model: back to its first photo, or to the photo that can preview the chosen paint
  useEffect(() => {
    const k = Math.max(0, photos.findIndex((ph) => paintPreviewFor(model.id, ph, paintId).preview));
    setIndex(k);
    setShown([k]);
  }, [model.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // another paint: preview it (switch to the photo that can show it, if the current one cannot)
  useEffect(() => {
    setOriginal(false);
    if (paintPreviewFor(model.id, photos[index], paintId).preview) return;
    const k = photos.findIndex((ph) => paintPreviewFor(model.id, ph, paintId).preview);
    if (k >= 0) { setIndex(k); setShown((sh) => [...sh.filter((x) => x !== k).slice(-1), k]); }
  }, [paintId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (photos.length === 0) return null;

  const go = (i, focus = false) => {
    const n = (i + photos.length) % photos.length;
    setIndex(n);
    setShown((s) => [...s.filter((k) => k !== n).slice(-1), n]);
    if (focus) thumbs.current[n]?.focus();
  };
  const onKey = (e) => {
    const k = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: photos.length - 1 }[e.key];
    if (k === undefined) return;
    e.preventDefault();
    go(k, true);
  };
  // what the photo shows: the Ford's own text, or the car's name and the year given on the file page
  const subject = (ph) => (ph.subject ? t(`gallery.subjects.${ph.subject}`) : ph.year ? `${model.name} (${ph.year})` : model.name);
  const p = photos[index] ?? photos[0];
  const { mask, preview } = paintPreviewFor(model.id, p, paintId);
  const color = COLORS.find((c) => c.id === paintId);
  const simulated = preview && !original;
  const label = (i) => t('gallery.photo', { n: i + 1, total: photos.length, view: t(`gallery.views.${photos[i].view}`) });

  return (
    <figure className={`gallery ${className}`} aria-label={t('gallery.label', { name: model.name })}>
      <div className="gallery-stage">
        {shown.map((k) => (
          <img
            key={k}
            className="gallery-photo"
            src={url(photos[k].src)}
            width={photos[k].width}
            height={photos[k].height}
            alt={`${subject(photos[k])} · ${t(`gallery.views.${photos[k].view}`)}`}
            loading="lazy"
            decoding="async"
            aria-hidden={k !== index}
            onLoad={(e) => e.currentTarget.classList.add('is-loaded')}
          />
        ))}
        {simulated && <PaintCanvas key={`${p.src}|${paintId}`} ph={p} mask={mask.src} hex={color.hex} sheen={mask.sheen} />}
        {overlay}
        {preview && (
          <div className="gallery-sim">
            {simulated && <span className="gallery-sim-label">{t('gallery.simulated')}</span>}
            <button type="button" className="gallery-sim-toggle" aria-pressed={!simulated} onClick={() => setOriginal((o) => !o)}>
              {simulated ? t('gallery.showOriginal') : t('gallery.showSimulated', { color: t(`colors.${paintId}`) })}
            </button>
          </div>
        )}
        {photos.length > 1 && (
          <>
            <button type="button" className="gallery-nav gallery-prev" onClick={() => go(index - 1)} aria-label={t('gallery.prev')}><span aria-hidden="true">‹</span></button>
            <button type="button" className="gallery-nav gallery-next" onClick={() => go(index + 1)} aria-label={t('gallery.next')}><span aria-hidden="true">›</span></button>
            <span className="gallery-count" aria-hidden="true">{index + 1} / {photos.length}</span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="gallery-thumbs" role="group" aria-label={t('gallery.thumbs')} onKeyDown={onKey}>
          {photos.map((ph, i) => (
            <button
              key={ph.src}
              ref={(el) => { thumbs.current[i] = el; }}
              type="button"
              className="gallery-thumb"
              aria-current={i === index ? 'true' : undefined}
              aria-label={label(i)}
              tabIndex={i === index ? 0 : -1}
              onClick={() => go(i)}
            >
              <img src={url(ph.thumb)} alt="" width="180" height="120" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
      <figcaption className="gallery-caption small">
        <span className="sr-only" aria-live="polite">{label(index)}. </span>
        <span>{subject(p)}.</span>{' '}
        {simulated && <span className="gallery-sim-note">{t('gallery.simulatedNote', { color: t(`colors.${paintId}`), real: t(`colors.${mask.paint}`) })}</span>}{' '}
        <span className="muted">
          {t('gallery.credit', { author: p.author })} · <a href={p.licenseUrl} target="_blank" rel="noopener noreferrer license">{p.license}</a>
          {' · '}<a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">{t('gallery.source')}</a>
          {p.resized && <> · {t('gallery.resized')}</>}
        </span>
      </figcaption>
    </figure>
  );
}
