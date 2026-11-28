import { useState } from 'react';
import type { TimelinePoint } from '../types/session';

interface TimelineChartProps {
  data: TimelinePoint[];
  metric: 'people_detected' | 'movement_index' | 'audio_energy' | 'dynamics_index';
  title: string;
  unitLabel: string;
  strokeColor: string;
  fillColor: string;
}

export function TimelineChart({
  data,
  metric,
  title,
  unitLabel,
  strokeColor,
  fillColor,
}: TimelineChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const validPoints = data.filter((d) => d[metric] !== null && d[metric] !== undefined);
  if (validPoints.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        {title}: Unavailable for this recording.
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getValue = (pt: TimelinePoint): number => Number(pt[metric] ?? 0);
  const values = data.map(getValue);
  const times = data.map((d) => d.time_seconds);
  const defaultFloor =
    metric === 'people_detected'
      ? 4
      : metric === 'dynamics_index' || metric === 'audio_energy'
        ? 100
        : 2;
  const maxVal = Math.max(
    defaultFloor,
    Math.ceil(Math.max(...values) * 1.1)
  );
  const minTime = times[0];
  const maxTime = Math.max(minTime + 0.1, times[times.length - 1]);

  const coords = data.map((d, i) => {
    const val = getValue(d);
    const x =
      padLeft +
      (data.length === 1
        ? plotW / 2
        : ((d.time_seconds - minTime) / (maxTime - minTime)) * plotW);
    const y = padTop + plotH - (val / maxVal) * plotH;
    return { x, y, val, point: d, idx: i };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const yTicks = [0, maxVal * 0.5, maxVal];
  const active = hoverIndex !== null ? coords[hoverIndex] : null;
  const isIntegerMetric = metric === 'people_detected' || metric === 'dynamics_index';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-4 mb-3">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          {title}
        </h3>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          {active
            ? `${active.point.time_seconds.toFixed(1)}s · ${active.val} ${unitLabel}`
            : `${data.length} samples · max ${Math.max(...values)} ${unitLabel}`}
        </span>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={title}
        >
          {yTicks.map((tick, idx) => {
            const ty = padTop + plotH - (tick / maxVal) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={ty}
                  x2={width - padRight}
                  y2={ty}
                  stroke="#e2e8f0"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={ty + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  {isIntegerMetric ? Math.round(tick) : tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill={fillColor} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {active && (
            <line
              x1={active.x}
              y1={padTop}
              x2={active.x}
              y2={padTop + plotH}
              stroke="#94a3b8"
              strokeDasharray="3 3"
            />
          )}

          {coords.map((c) => {
            const isHovered = hoverIndex === c.idx;
            return (
              <g key={c.idx}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 4.5 : 2.5}
                  fill={isHovered ? strokeColor : '#ffffff'}
                  stroke={strokeColor}
                  strokeWidth={2}
                />
                <rect
                  x={c.x - plotW / Math.max(2, data.length * 2)}
                  y={padTop}
                  width={plotW / Math.max(1, data.length)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIndex(c.idx)}
                  onMouseLeave={() => setHoverIndex(null)}
                />
              </g>
            );
          })}

          <text
            x={padLeft}
            y={height - 8}
            textAnchor="start"
            className="fill-slate-400 text-[11px] font-mono tabular-nums"
          >
            {minTime.toFixed(1)}s
          </text>
          <text
            x={padLeft + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-400 text-[11px] font-mono tabular-nums"
          >
            {((minTime + maxTime) / 2).toFixed(1)}s
          </text>
          <text
            x={width - padRight}
            y={height - 8}
            textAnchor="end"
            className="fill-slate-400 text-[11px] font-mono tabular-nums"
          >
            {maxTime.toFixed(1)}s
          </text>
        </svg>
      </div>
    </div>
  );
}
