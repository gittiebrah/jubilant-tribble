import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDate } from '../engine';
import { money, pct } from './format';

export interface ChartMarker {
  day: number;
  tone: 'good' | 'bad' | 'neutral';
  headline: string;
}

interface Props {
  values: number[];
  /** Trading day of values[0]. */
  startDay: number;
  markers?: ChartMarker[];
  /** Dashed line, e.g. the player's average cost. */
  refLine?: { value: number; label: string };
  height?: number;
  format?: (n: number) => string;
  label: string;
}

const PAD = { top: 14, right: 64, bottom: 26, left: 8 };

function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
  return out;
}

export function Chart({ values, startDay, markers = [], refLine, height = 280, format = money, label }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const lo = Math.min(...values, refLine?.value ?? Infinity);
    const hi = Math.max(...values, refLine?.value ?? -Infinity);
    const padY = (hi - lo) * 0.08 || hi * 0.02 || 1;
    const min = lo - padY;
    const max = hi + padY;
    const w = width - PAD.left - PAD.right;
    const h = height - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (values.length === 1 ? w : (i / (values.length - 1)) * w);
    const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * h;
    const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const area = `${line}L${x(values.length - 1).toFixed(1)},${PAD.top + h}L${x(0).toFixed(1)},${PAD.top + h}Z`;
    // Month labels where the month changes, thinned to fit.
    const months: { i: number; text: string }[] = [];
    let last = '';
    values.forEach((_, i) => {
      const m = formatDate(startDay + i, { month: 'short' });
      if (m !== last) {
        if (i > 0) months.push({ i, text: values.length > 300 ? formatDate(startDay + i, { month: 'short', year: '2-digit' }) : m });
        last = m;
      }
    });
    const maxLabels = Math.max(2, Math.floor(w / 70));
    const every = Math.ceil(months.length / maxLabels);
    return { min, max, w, h, x, y, line, area, months: months.filter((_, k) => k % every === 0), ticks: niceTicks(min, max, 4) };
    // values may be mutated in place by the game, so watch its length and last value too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, values.length, values[values.length - 1], width, height, refLine?.value, startDay]);

  const first = values[0];
  const lastV = values[values.length - 1];
  const trend = lastV >= first ? 'up' : 'down';
  const markerByIndex = new Map<number, ChartMarker[]>();
  for (const m of markers) {
    const i = m.day - startDay;
    if (i >= 0 && i < values.length) markerByIndex.set(i, [...(markerByIndex.get(i) ?? []), m]);
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - PAD.left;
    const i = Math.round((px / geo.w) * (values.length - 1));
    setHover(Math.max(0, Math.min(values.length - 1, i)));
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? values.length - 1) - 1));
    else if (e.key === 'ArrowRight') setHover((h) => Math.min(values.length - 1, (h ?? values.length - 1) + 1));
    else if (e.key === 'Escape') setHover(null);
    else return;
    e.preventDefault();
  }

  const hi = hover ?? null;
  const tipMarkers = hi !== null ? markerByIndex.get(hi) ?? [] : [];

  return (
    <div className="chart" ref={wrap}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}. ${format(first)} to ${format(lastV)}, ${pct(lastV / first - 1)}.`}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={PAD.left} x2={PAD.left + geo.w} y1={geo.y(t)} y2={geo.y(t)} />
            <text className="chart-axis" x={PAD.left + geo.w + 8} y={geo.y(t) + 4}>{format(t)}</text>
          </g>
        ))}
        {geo.months.map((m) => (
          <text key={m.i} className="chart-axis" x={geo.x(m.i)} y={height - 8} textAnchor="middle">{m.text}</text>
        ))}
        <path className={`chart-area ${trend}`} d={geo.area} />
        {refLine && (
          <g>
            <line className="chart-ref" x1={PAD.left} x2={PAD.left + geo.w} y1={geo.y(refLine.value)} y2={geo.y(refLine.value)} />
            <text className="chart-ref-label" x={PAD.left + 4} y={geo.y(refLine.value) - 5}>{refLine.label}</text>
          </g>
        )}
        <path className="chart-line" d={geo.line} />
        {[...markerByIndex.entries()].map(([i, ms]) => {
          const tone = ms.some((m) => m.tone === 'bad') ? (ms.some((m) => m.tone === 'good') ? 'neutral' : 'bad') : ms[0].tone;
          return <circle key={i} className={`chart-marker ${tone}`} cx={geo.x(i)} cy={geo.y(values[i])} r={4} />;
        })}
        {hi !== null && (
          <g>
            <line className="chart-cursor" x1={geo.x(hi)} x2={geo.x(hi)} y1={PAD.top} y2={PAD.top + geo.h} />
            <circle className="chart-dot" cx={geo.x(hi)} cy={geo.y(values[hi])} r={4.5} />
          </g>
        )}
      </svg>
      {hi !== null && (
        <div
          className="chart-tip"
          style={{ left: Math.min(Math.max(geo.x(hi), 110), width - 120), top: 0 }}
          role="status"
        >
          <div className="chart-tip-date">{formatDate(startDay + hi, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
          <div className="chart-tip-price">{format(values[hi])} <span className={values[hi] >= first ? 'up' : 'down'}>{pct(values[hi] / first - 1)}</span></div>
          {tipMarkers.map((m, k) => <div key={k} className={`chart-tip-news ${m.tone}`}>{m.headline}</div>)}
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values, width = 64, height = 22 }: { values: number[]; width?: number; height?: number }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`)
    .join('');
  const trend = values[values.length - 1] >= values[0] ? 'up' : 'down';
  return (
    <svg className={`spark ${trend}`} width={width} height={height} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
