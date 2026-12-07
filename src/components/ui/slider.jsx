import { useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * A two-thumb range slider (the price filter).
 *
 * - Mouse, touch and pen through pointer events: drag a thumb, or press anywhere on the track to move
 *   the nearest thumb there and keep dragging.
 * - Keyboard on each thumb: arrows (one step), Page Up/Down (ten steps), Home/End.
 * - Works in RTL and LTR: positions use logical insets, so `dir` flips the whole thing.
 * - onValueChange fires while moving (cheap things: labels); onValueCommit fires once per gesture or key
 *   press (expensive things: a refetch).
 */
const Slider = ({
  value = [0, 100],
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  dir = 'ltr',
  thumbLabels = [],
  getValueText,
  formatValue = (v) => v,
  disabled = false,
  className,
}) => {
  const railId = useId();
  const railRef = useRef(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const [active, setActive] = useState(null); // index of the thumb being dragged
  const isRtl = dir === 'rtl';
  const span = max - min || 1;

  const percent = (v) => Math.min(100, Math.max(0, ((v - min) / span) * 100));
  const snap = (v) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));

  const setThumb = (index, raw) => {
    const current = valueRef.current;
    const next = [...current];
    next[index] = index === 0 ? Math.min(snap(raw), current[1]) : Math.max(snap(raw), current[0]);
    if (next[0] !== current[0] || next[1] !== current[1]) {
      valueRef.current = next;
      onValueChange?.(next);
    }
    return next;
  };

  const valueAt = (clientX) => {
    const rect = railRef.current.getBoundingClientRect();
    const ratio = (isRtl ? rect.right - clientX : clientX - rect.left) / rect.width;
    return min + Math.min(1, Math.max(0, ratio)) * span;
  };

  const onPointerDown = (event) => {
    if (disabled || event.button > 0) return;
    event.preventDefault();
    const target = valueAt(event.clientX);
    const [low, high] = valueRef.current;
    // The nearest thumb; when both sit on the same spot, the one that can move that way.
    const index = Math.abs(target - low) < Math.abs(target - high) || (low === high && target < low) ? 0 : 1;
    setActive(index);
    setThumb(index, target);
    event.currentTarget.setPointerCapture(event.pointerId);
    document.getElementById(`${railId}-${index}`)?.focus({ preventScroll: true });
  };

  const onPointerMove = (event) => {
    if (active === null) return;
    setThumb(active, valueAt(event.clientX));
  };

  const endDrag = () => {
    if (active === null) return;
    setActive(null);
    onValueCommit?.(valueRef.current);
  };

  const onKeyDown = (index) => (event) => {
    const forward = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const back = isRtl ? 'ArrowRight' : 'ArrowLeft';
    const v = valueRef.current[index];
    const target = {
      [forward]: v + step,
      ArrowUp: v + step,
      [back]: v - step,
      ArrowDown: v - step,
      PageUp: v + step * 10,
      PageDown: v - step * 10,
      Home: min,
      End: max,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onValueCommit?.(setThumb(index, target));
  };

  return (
    <div
      dir={dir}
      // px-3 = half a thumb, so a thumb at either end stays inside the box (no page overflow on phones).
      className={cn('relative w-full select-none touch-none px-3 py-3', disabled && 'opacity-50', className)}
    >
      <div
        ref={railRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className={cn('relative h-2 w-full rounded-full bg-slate-200', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}
      >
        {/* Selected range */}
        <div
          className={cn('absolute inset-y-0 rounded-full bg-secondary', active === null && 'transition-all duration-200 ease-out')}
          style={{ insetInlineStart: `${percent(value[0])}%`, width: `${percent(value[1]) - percent(value[0])}%` }}
        />

        {value.map((v, index) => (
          <div
            key={index}
            id={`${railId}-${index}`}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={thumbLabels[index]}
            aria-valuemin={index === 0 ? min : value[0]}
            aria-valuemax={index === 0 ? value[1] : max}
            aria-valuenow={v}
            aria-valuetext={getValueText?.(v)}
            aria-orientation="horizontal"
            aria-disabled={disabled || undefined}
            onKeyDown={onKeyDown(index)}
            className={cn(
              'group absolute top-1/2 z-10 h-6 w-6 -translate-y-1/2 rounded-full border-[3px] border-secondary bg-white shadow-md outline-none',
              'ltr:-translate-x-1/2 rtl:translate-x-1/2',
              'hover:scale-110 focus-visible:ring-4 focus-visible:ring-secondary/25',
              active === index ? 'scale-110 cursor-grabbing ring-4 ring-secondary/25' : 'cursor-grab',
              // Keep the thumb that is further along on top, so two thumbs at one end can still be pulled apart.
              index === 1 && value[0] === value[1] && v === max && 'z-0'
            )}
            style={{
              insetInlineStart: `${percent(v)}%`,
              // Glide to a new spot (track press, keyboard, reset), but follow the finger exactly while dragging.
              transition: `${active === null ? 'inset-inline-start 200ms ease-out, ' : ''}scale 150ms, box-shadow 150ms`,
            }}
          >
            {/* Bigger touch target than the visible thumb */}
            <span aria-hidden="true" className="absolute -inset-2.5 rounded-full" />
            {/* Value bubble while dragging or focused with the keyboard. Centred over the thumb, but near
                either end it lines up with the thumb's inner edge so it never sticks out of the slider. */}
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute bottom-full mb-2.5 whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs font-bold text-white shadow transition-opacity duration-150',
                percent(v) < 15 ? 'start-0' : percent(v) > 85 ? 'end-0' : 'left-1/2 -translate-x-1/2',
                active === index ? 'opacity-100' : 'opacity-0 group-focus-visible:opacity-100'
              )}
            >
              {formatValue(v)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export { Slider };
