import { Suspense, lazy, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, Maximize2, Shield, Star } from 'lucide-react';
import SafeImage from '../common/SafeImage';
import useApiList from '@/hooks/useApiList';
import { getCertificates } from '@/api/company.api';
import { useLocalize } from '@/lib/localize';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';

const CertificateDialog = lazy(() => import('./CertificateDialog'));

// Card size in px; the marquee needs it to know whether a row is longer than the screen.
const CARD_WIDTH = 220;
const GAP = 16;
const rowWidth = (count) => count * (CARD_WIDTH + GAP);
// From this many certificates they are split over two rows sliding in opposite directions.
const TWO_ROWS_FROM = 4;

const imageSrc = (path) => `${import.meta.env.VITE_IMAGES_URL}/${path}`;

/* ─── single card ──────────────────────────────────────────────── */
function CertificateCard({ certificate, onOpen, hidden = false }) {
  const { t } = useTranslation();
  const tr = useLocalize();
  const title = tr(certificate, 'title');
  const issuer = tr(certificate, 'issuer');

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('home.certificates.open', { title })}
      tabIndex={hidden ? -1 : undefined}
      className="cert-card group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-start cursor-pointer select-none shadow-sm"
      style={{ width: CARD_WIDTH, minWidth: CARD_WIDTH, flexShrink: 0 }}
    >
      {/* glow ring on hover */}
      <span className="cert-glow pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-500 group-hover:opacity-100" aria-hidden="true" />

      {/* image area */}
      <div className="relative flex items-center justify-center overflow-hidden rounded-t-2xl bg-slate-50 p-5" style={{ height: 160 }}>
        <SafeImage
          src={imageSrc(certificate.image)}
          alt=""
          className="max-h-full w-auto object-contain drop-shadow-md transition-transform duration-500 group-hover:scale-[1.08]"
        />
        {/* expand icon */}
        <span aria-hidden="true" className="absolute top-2.5 end-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white text-primary shadow-sm opacity-0 transition-all duration-300 group-hover:opacity-100">
          <Maximize2 className="h-3.5 w-3.5" />
        </span>
        {/* year badge */}
        {certificate.issued_year && (
          <span className="absolute bottom-2.5 start-2.5 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
            {certificate.issued_year}
          </span>
        )}
      </div>

      {/* text area */}
      <div className="flex flex-1 items-start gap-2.5 px-4 py-3.5">
        <span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Award className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-primary leading-snug line-clamp-2">{title}</h3>
          {issuer && <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">{issuer}</p>}
        </div>
      </div>
    </button>
  );
}

/* ─── endless row ────────────────────────────────────────────── */
// Uses the shared .marquee-* rules in index.css: the track holds the row twice and slides by half its width.
// Only for rows longer than the screen (see CertificateRows), so a certificate and its copy are never both visible.
function MarqueeRow({ items, onOpen, reverse = false, secondsPerCard }) {
  return (
    // Always LTR: the -50% loop assumes the track grows to the right, in Arabic it would slide into empty space.
    <div dir="ltr" className="marquee-mask overflow-hidden py-3">
      <div
        className={`marquee-track flex w-max ${reverse ? 'marquee-reverse' : ''}`}
        style={{ animationDuration: `${items.length * secondsPerCard}s` }}
      >
        {[0, 1].map((copy) => (
          // The second half only exists for the loop; screen readers and Tab skip it.
          <ul key={copy} className="flex shrink-0 gap-4 pe-4" aria-hidden={copy === 1 ? 'true' : undefined}>
            {items.map((cert) => (
              <li key={cert.id} className="flex">
                <CertificateCard certificate={cert} onOpen={() => onOpen(cert)} hidden={copy === 1} />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/* ─── rows: sliding when there are enough certificates, otherwise each one once ── */
function CertificateRows({ items, onOpen }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(Infinity);
  const reducedMotion = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // One card longer than the screen: the copy then enters only after the original has fully left.
  const canSlide = (count) => !reducedMotion && rowWidth(count) >= width + CARD_WIDTH + GAP;

  const even = items.filter((_, i) => i % 2 === 0);
  const odd = items.filter((_, i) => i % 2 !== 0);

  let content;
  if (items.length >= TWO_ROWS_FROM && canSlide(odd.length)) {
    content = (
      <>
        <MarqueeRow items={even} onOpen={onOpen} secondsPerCard={6} />
        <MarqueeRow items={odd} onOpen={onOpen} secondsPerCard={7.5} reverse />
      </>
    );
  } else if (canSlide(items.length)) {
    content = <MarqueeRow items={items} onOpen={onOpen} secondsPerCard={6} />;
  } else {
    content = (
      <ul className="flex flex-wrap justify-center gap-4 px-6">
        {items.map((cert) => (
          <li key={cert.id} className="flex">
            <CertificateCard certificate={cert} onOpen={() => onOpen(cert)} />
          </li>
        ))}
      </ul>
    );
  }

  return <div ref={ref}>{content}</div>;
}

/* ─── section ──────────────────────────────────────────────────── */
export default function CertificatesSection() {
  const { t } = useTranslation();
  const { items } = useApiList(getCertificates);
  const [selected, setSelected] = useState(null);
  const [isOpen, setIsOpen] = useState(false);

  if (items.length === 0) return null;

  const handleOpen = (cert) => { setSelected(cert); setIsOpen(true); };

  return (
    <>
      <style>{`
        .cert-card {
          transition: transform 0.35s cubic-bezier(.22,.68,0,1.2), box-shadow 0.35s ease, border-color 0.35s ease;
        }
        .cert-card:hover {
          transform: translateY(-6px) scale(1.03);
          box-shadow: 0 24px 60px -12px rgba(30, 39, 73, 0.18);
          border-color: rgba(35, 48, 116, 0.3);
        }
        .cert-glow {
          background: radial-gradient(ellipse at 50% 0%, rgba(35,48,116,0.06) 0%, transparent 70%);
        }
      `}</style>

      <section
        aria-labelledby="home-certificates"
        className="relative overflow-hidden bg-white py-16 md:py-24"
      >

        {/* Centered heading */}
        <div className="mb-10 md:mb-14 px-6 text-center">
          <p className="mb-3 inline-flex items-center gap-2 text-xs md:text-sm font-bold tracking-widest uppercase" style={{ color: '#233074' }}>
            <Shield className="h-4 w-4" />
            {t('home.certificates.eyebrow')}
            <Shield className="h-4 w-4" />
          </p>
          <h2
            id="home-certificates"
            className="text-3xl md:text-4xl lg:text-5xl font-black leading-tight text-primary"
          >
            {t('home.certificates.title')}
          </h2>
          <p className="mt-3 mx-auto max-w-xl text-sm md:text-base leading-relaxed text-muted-foreground">
            {t('home.certificates.subtitle')}
          </p>

          {/* decorative stars */}
          <div className="mt-5 flex items-center justify-center gap-1.5" aria-hidden="true">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className="h-4 w-4 fill-yellow-400 text-yellow-400 opacity-80" />
            ))}
          </div>
        </div>

        <CertificateRows items={items} onOpen={handleOpen} />
      </section>

      {selected && (
        <Suspense fallback={null}>
          <CertificateDialog certificate={selected} open={isOpen} onOpenChange={setIsOpen} />
        </Suspense>
      )}
    </>
  );
}
