import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * The app's charts, drawn as SVG at the container's real width. One series,
 * one hue: marks carry the accent, text stays in the text tokens, grid and
 * axes are hairlines, and every mark answers a pointer with its value.
 */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis steps: 0 and up to [count] clean values that cover [max]. */
function ticksFor(max: number, count = 3): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? rough;
  const ticks: number[] = [];
  for (let value = 0; value < max + step * 0.999; value += step) ticks.push(Math.round(value * 1e6) / 1e6);
  return ticks;
}

/**
 * Round axis steps round a range that does not start at zero, for a line read
 * by its shape. [scale] is how many shown units one plotted unit is (pounds per
 * kilogram), so the steps are round in what the reader sees.
 */
function rangeTicks(low: number, high: number, scale: number): number[] {
  const from = low * scale;
  const to = high * scale;
  const span = to > from ? to - from : Math.max(1, Math.abs(to) * 0.1);
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? rough;
  let first = Math.floor(from / step) * step;
  let last = Math.ceil(to / step) * step;
  if (first === last) {
    first -= step;
    last += step;
  }
  first = Math.max(0, first);
  const ticks: number[] = [];
  for (let value = first; value < last + step * 0.001; value += step) ticks.push(Math.round(value * 1e6) / 1e6 / scale);
  return ticks;
}

/** Axis figures: in full under 10,000, compact above. */
function compact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (abs >= 1e4) return `${(value / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K`;
  return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toFixed(1);
}

interface Tip {
  x: number;
  y: number;
  title: string;
  value: string;
}

function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 70), Math.max(70, width - 70));
  return (
    <div className="og-chart__tip" style={{ left, top: tip.y }} role="presentation">
      <strong>{tip.value}</strong>
      <span>{tip.title}</span>
    </div>
  );
}

export interface Column {
  key: string;
  /** What the column stands for, for its tooltip and the table view: `Week of 3 Nov`. */
  title: string;
  value: number;
  /** A sparse axis label under the column, when it has one. */
  tick?: string;
  /** The column the story is about (this week). */
  current?: boolean;
}

/** Columns from one baseline: a value per period. */
export function ColumnChart({
  columns,
  format,
  label,
  height = 200,
}: {
  columns: readonly Column[];
  format: (value: number) => string;
  /** What is plotted, for assistive technology and the table view. */
  label: string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const margin = { top: 12, right: 8, bottom: 24, left: 44 };
  const plotWidth = Math.max(0, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const ticks = ticksFor(Math.max(0, ...columns.map((column) => column.value)));
  const top = ticks[ticks.length - 1];
  const slot = columns.length > 0 ? plotWidth / columns.length : 0;
  const thickness = Math.max(2, Math.min(24, slot - 2));
  const y = (value: number) => margin.top + plotHeight - (value / top) * plotHeight;
  const hovered = hover === null ? null : columns[hover];
  return (
    <div className="og-chart" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="og-chart__grid" x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
              <text className="og-chart__axis" x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {compact(tick)}
              </text>
            </g>
          ))}
          {columns.map((column, index) => {
            const x = margin.left + slot * index + (slot - thickness) / 2;
            const barTop = column.value > 0 ? Math.min(y(column.value), y(0) - 2) : y(0);
            const barHeight = y(0) - barTop;
            const radius = Math.min(4, thickness / 2, barHeight);
            return (
              <g key={column.key}>
                {column.value > 0 && (
                  <path
                    className={`og-chart__bar${column.current || hover === index ? ' is-strong' : ''}`}
                    d={`M${x},${y(0)} V${barTop + radius} Q${x},${barTop} ${x + radius},${barTop} H${x + thickness - radius} Q${x + thickness},${barTop} ${x + thickness},${barTop + radius} V${y(0)} Z`}
                  />
                )}
                {column.tick && (
                  <text className="og-chart__axis" x={margin.left + slot * (index + 0.5)} y={height - 6} textAnchor="middle">
                    {column.tick}
                  </text>
                )}
                {/* The whole slot answers the pointer, not just the thin mark. */}
                <rect
                  x={margin.left + slot * index}
                  y={margin.top}
                  width={slot}
                  height={plotHeight}
                  fill="transparent"
                  onMouseEnter={() => setHover(index)}
                />
              </g>
            );
          })}
        </svg>
      )}
      <Tooltip
        width={width}
        tip={
          hovered && hover !== null
            ? { x: margin.left + slot * (hover + 0.5), y: y(hovered.value) - 8, title: hovered.title, value: format(hovered.value) }
            : null
        }
      />
      <table className="og-visually-hidden">
        <caption>{label}</caption>
        <tbody>
          {columns.map((column) => (
            <tr key={column.key}>
              <th scope="row">{column.title}</th>
              <td>{format(column.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface TrendPoint {
  key: string;
  /** Where the point sits in time. */
  date: Date;
  value: number;
  title: string;
  detail?: string;
}

/** One line over time, with its last point marked and a crosshair that reads any point. */
export function TrendChart({
  points,
  format,
  label,
  height = 240,
  scale = 1,
}: {
  points: readonly TrendPoint[];
  format: (value: number) => string;
  label: string;
  height?: number;
  /** Shown units per plotted unit, so the axis steps are round as read. */
  scale?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gradient = useId();
  const margin = { top: 16, right: 16, bottom: 26, left: 48 };
  const plotWidth = Math.max(0, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // A trend is read by its shape, so the axis hugs the data instead of starting at zero.
  const ticks = rangeTicks(low, high, scale);
  const floor = ticks[0];
  const ceiling = ticks[ticks.length - 1];
  const start = points[0]?.date.getTime() ?? 0;
  const end = points[points.length - 1]?.date.getTime() ?? 1;
  const x = (date: Date) =>
    margin.left + (end === start ? plotWidth / 2 : ((date.getTime() - start) / (end - start)) * plotWidth);
  const y = (value: number) => margin.top + plotHeight - ((value - floor) / (ceiling - floor)) * plotHeight;
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.date).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const hovered = hover === null ? null : points[hover];
  const nearest = (clientX: number, bounds: DOMRect) => {
    const position = clientX - bounds.left;
    let best = 0;
    for (let index = 1; index < points.length; index++) {
      if (Math.abs(x(points[index].date) - position) < Math.abs(x(points[best].date) - position)) best = index;
    }
    setHover(best);
  };
  return (
    <div className="og-chart" ref={ref} style={{ height }}>
      {width > 0 && points.length > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          onMouseMove={(event) => nearest(event.clientX, event.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--og-fill)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--og-fill)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="og-chart__grid" x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
              <text className="og-chart__axis" x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {format(tick)}
              </text>
            </g>
          ))}
          {points.length > 1 && (
            <>
              <path
                d={`${path} L${x(last.date).toFixed(1)},${margin.top + plotHeight} L${x(points[0].date).toFixed(1)},${margin.top + plotHeight} Z`}
                fill={`url(#${gradient})`}
              />
              <path className="og-chart__line" d={path} />
            </>
          )}
          <text className="og-chart__axis" x={margin.left} y={height - 6} textAnchor="start">
            {points[0].title}
          </text>
          {points.length > 1 && (
            <text className="og-chart__axis" x={width - margin.right} y={height - 6} textAnchor="end">
              {last.title}
            </text>
          )}
          {hovered && (
            <line className="og-chart__cross" x1={x(hovered.date)} x2={x(hovered.date)} y1={margin.top} y2={margin.top + plotHeight} />
          )}
          <circle className="og-chart__dot" cx={x(last.date)} cy={y(last.value)} r={4.5} />
          {hovered && hovered !== last && <circle className="og-chart__dot" cx={x(hovered.date)} cy={y(hovered.value)} r={4.5} />}
        </svg>
      )}
      <Tooltip
        width={width}
        tip={
          hovered
            ? {
                x: x(hovered.date),
                y: y(hovered.value) - 10,
                title: hovered.detail ? `${hovered.title} · ${hovered.detail}` : hovered.title,
                value: format(hovered.value),
              }
            : null
        }
      />
      <table className="og-visually-hidden">
        <caption>{label}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.key}>
              <th scope="row">{point.title}</th>
              <td>{format(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A trend at a glance beside a figure: no axes, the latest point marked. */
export function Sparkline({ values, width = 96, height = 28 }: { values: readonly number[]; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const x = (index: number) => 4 + (index / (values.length - 1)) * (width - 8);
  const y = (value: number) => 4 + (1 - (value - low) / span) * (height - 8);
  return (
    <svg width={width} height={height} aria-hidden="true">
      <path
        className="og-chart__line og-chart__line--quiet"
        d={values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(' ')}
      />
      <circle className="og-chart__dot" cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3.5} />
    </svg>
  );
}

export interface HeatCell {
  date: Date;
  /** 0 is a rest day; higher is more work that day. */
  value: number;
  title: string;
}

/**
 * Training days as a calendar: weeks run left to right, weekdays top to
 * bottom. One hue, light to full, in four steps.
 */
export function Heatmap({
  weeks,
  weekdayLabels,
  monthLabels,
  label,
}: {
  /** Each week is seven cells from the first weekday; a null is a day outside the range. */
  weeks: readonly (readonly (HeatCell | null)[])[];
  weekdayLabels: readonly string[];
  /** A label for the weeks that start a month, by week index. */
  monthLabels: ReadonlyMap<number, string>;
  label: string;
}): ReactNode {
  const [tip, setTip] = useState<{ cell: HeatCell; x: number; y: number } | null>(null);
  const high = Math.max(1, ...weeks.flatMap((week) => week.map((cell) => cell?.value ?? 0)));
  const step = (value: number) => (value <= 0 ? 0 : Math.min(3, Math.ceil((value / high) * 3)));
  return (
    <div className="og-heatmap" role="img" aria-label={label} onMouseLeave={() => setTip(null)}>
      <div className="og-heatmap__days" aria-hidden="true">
        {weekdayLabels.map((day, index) => (
          <span key={index}>{index % 2 === 0 ? day : ''}</span>
        ))}
      </div>
      <div className="og-heatmap__grid">
        {weeks.map((week, weekIndex) => (
          <div className="og-heatmap__week" key={weekIndex}>
            <span className="og-heatmap__month" aria-hidden="true">
              {monthLabels.get(weekIndex) ?? ''}
            </span>
            {week.map((cell, dayIndex) =>
              cell ? (
                <span
                  key={dayIndex}
                  className={`og-heatmap__cell is-step-${step(cell.value)}`}
                  onMouseEnter={(event) => {
                    const parent = event.currentTarget.closest('.og-heatmap')!.getBoundingClientRect();
                    const box = event.currentTarget.getBoundingClientRect();
                    setTip({ cell, x: box.left - parent.left + box.width / 2, y: box.top - parent.top - 6 });
                  }}
                />
              ) : (
                <span key={dayIndex} className="og-heatmap__cell is-outside" />
              ),
            )}
          </div>
        ))}
      </div>
      {tip && (
        <div className="og-chart__tip" style={{ left: tip.x, top: tip.y }} role="presentation">
          <strong>{tip.cell.title}</strong>
        </div>
      )}
    </div>
  );
}
