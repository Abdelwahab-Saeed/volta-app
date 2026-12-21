import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { Slider } from '@/components/ui/slider';

// The slider runs on positions 0..SCALE and maps them to prices on a curve, so the cheap end, where most
// products are, gets most of the track (prices here run from a few hundred to tens of thousands).
const SCALE = 1000;
const CURVE = 2;

const niceStep = (span) => (span <= 2000 ? 10 : span <= 20000 ? 50 : 100);

// "١٢٣٤" and "1,234 ج.م" -> 1234
const parseAmount = (text) => {
  const digits = String(text)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\d]/g, '');
  return digits ? Number(digits) : null;
};

/**
 * Price range filter: a slider over the real prices (bounds from the API) plus "from" / "to" boxes.
 * value is the applied range [min, max] or null for "any price"; onChange gets the same shape.
 */
export default function PriceFilter({ bounds, value, onChange, loading = false }) {
  const { t, i18n } = useTranslation();
  const dir = i18n.dir();
  const currency = t('common.currency');
  const format = (amount) => `${Number(amount).toLocaleString('en-US')} ${currency}`;

  const lo = bounds?.min ?? 0;
  const hi = bounds?.max ?? 0;
  const span = hi - lo;
  const step = niceStep(span);

  const toPrice = (position) => {
    if (position <= 0) return lo;
    if (position >= SCALE) return hi;
    const raw = lo + span * (position / SCALE) ** CURVE;
    return Math.min(hi, Math.max(lo, Math.round(raw / step) * step));
  };
  const toPosition = (price) =>
    span > 0 ? Math.round(SCALE * Math.min(1, Math.max(0, (price - lo) / span)) ** (1 / CURVE)) : 0;

  const applied = value ?? [lo, hi];

  // The thumbs while dragging; follows the applied range whenever that (or the bounds) changes.
  const [draft, setDraft] = useState(() => [toPosition(applied[0]), toPosition(applied[1])]);
  const [synced, setSynced] = useState({ value, lo, hi });
  if (synced.value !== value || synced.lo !== lo || synced.hi !== hi) {
    setSynced({ value, lo, hi });
    setDraft([toPosition(applied[0]), toPosition(applied[1])]);
  }

  const draftPrices = [toPrice(draft[0]), toPrice(draft[1])];
  // Follows the thumbs, so the label shows the range while dragging, before it is applied.
  const narrowed = draftPrices[0] > lo || draftPrices[1] < hi;

  // Typed amounts; shown formatted until the box is focused.
  const [typing, setTyping] = useState({});
  const cancelTyping = useRef(false);

  // Keyboard steps commit on every key press; wait a moment so holding an arrow sends one request.
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (range, { debounce = false } = {}) => {
    let [from, to] = range.map((n) => Math.min(hi, Math.max(lo, n)));
    if (from > to) [from, to] = [to, from];
    const next = from <= lo && to >= hi ? null : [from, to];
    clearTimeout(timer.current);
    if (debounce) {
      timer.current = setTimeout(() => onChange(next), 300);
    } else {
      onChange(next);
    }
  };

  const commitTyped = (index) => {
    const amount = cancelTyping.current ? null : parseAmount(typing[index] ?? '');
    cancelTyping.current = false;
    setTyping((current) => ({ ...current, [index]: undefined }));
    if (amount === null) return;
    const range = [...draftPrices];
    range[index] = amount;
    apply(range);
  };

  if (loading && !bounds) {
    return (
      <div aria-hidden="true" className="animate-pulse space-y-5">
        <div className="h-2 rounded-full bg-slate-200" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-12 rounded-xl bg-slate-200" />
          <div className="h-12 rounded-xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (!bounds) return null;

  // Every product has the same price: nothing to choose.
  if (span <= 0) {
    return <p className="text-sm text-slate-600">{format(lo)}</p>;
  }

  const fields = [
    { index: 0, label: t('products_page.price_from') },
    { index: 1, label: t('products_page.price_to') },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-bold text-primary" aria-live="polite">
          {narrowed ? `${format(draftPrices[0])} – ${format(draftPrices[1])}` : t('products_page.price_any')}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => apply([lo, hi])}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-secondary transition-colors hover:bg-secondary/10 focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            {t('products_page.price_reset')}
          </button>
        )}
      </div>

      <Slider
        value={draft}
        onValueChange={setDraft}
        onValueCommit={(positions) => apply(positions.map(toPrice), { debounce: true })}
        min={0}
        max={SCALE}
        step={1}
        dir={dir}
        thumbLabels={[t('products_page.price_min_aria'), t('products_page.price_max_aria')]}
        getValueText={(position) => format(toPrice(position))}
        formatValue={(position) => format(toPrice(position))}
      />

      <div className="flex justify-between text-xs text-slate-400" aria-hidden="true">
        <span>{format(lo)}</span>
        <span>{format(hi)}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {fields.map(({ index, label }) => (
          <label
            key={index}
            className="group flex flex-col rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-secondary focus-within:ring-2 focus-within:ring-secondary/20 hover:border-slate-300"
          >
            <span className="text-xs text-slate-500">{label}</span>
            <span className="flex items-baseline gap-1">
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={typing[index] ?? draftPrices[index].toLocaleString('en-US')}
                onFocus={(event) => {
                  setTyping((current) => ({ ...current, [index]: String(draftPrices[index]) }));
                  requestAnimationFrame(() => event.target.select());
                }}
                onChange={(event) => setTyping((current) => ({ ...current, [index]: event.target.value }))}
                onBlur={() => commitTyped(index)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                  if (event.key === 'Escape') {
                    cancelTyping.current = true;
                    event.currentTarget.blur();
                  }
                }}
                className="w-full min-w-0 bg-transparent text-base font-bold tabular-nums text-primary outline-none rtl:text-right"
              />
              <span className="text-xs text-slate-400">{currency}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
