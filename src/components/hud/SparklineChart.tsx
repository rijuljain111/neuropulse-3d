import type { DailyGrowthPoint } from '../../types/neuro';

interface SparklineChartProps {
  data: DailyGrowthPoint[];
}

export function SparklineChart({ data }: SparklineChartProps) {
  const width = 264;
  const height = 74;
  const padX = 10;
  const padTop = 10;
  const padBottom = 18;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const safeData = data.length > 0 ? data : [];
  const maxVal = Math.max(20, ...safeData.map((d) => d.ltpIndex));
  const minVal = 0;
  const range = Math.max(1, maxVal - minVal);

  const coords = safeData.map((point, index) => {
    const x =
      safeData.length <= 1
        ? padX + innerW * 0.5
        : padX + (index / (safeData.length - 1)) * innerW;
    const norm = (point.ltpIndex - minVal) / range;
    const y = padTop + innerH - norm * innerH;
    return { x, y, point };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const latestPoint = safeData[safeData.length - 1];

  return (
    <div
      data-testid="sparkline-chart"
      className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-2.5"
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-medium uppercase tracking-wider text-slate-400">
          7-Day LTP Growth
        </span>
        <span className="font-mono text-cyan-300">
          {latestPoint ? `Index ${latestPoint.ltpIndex}` : 'Index 0'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[74px] w-full overflow-visible"
        role="img"
        aria-label="7-day neuroplasticity growth sparkline"
      >
        <defs>
          <linearGradient id="neuroSparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#00f0ff" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="neuroSparkStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="60%" stopColor="#00f0ff" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>

        {/* Subtle horizontal baseline grid */}
        <line
          x1={padX}
          y1={padTop + innerH * 0.5}
          x2={width - padX}
          y2={padTop + innerH * 0.5}
          stroke="rgba(148, 163, 184, 0.12)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + innerH}
          x2={width - padX}
          y2={padTop + innerH}
          stroke="rgba(148, 163, 184, 0.18)"
          strokeWidth="1"
        />

        {areaPath && <path d={areaPath} fill="url(#neuroSparkFill)" />}

        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="url(#neuroSparkStroke)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map(({ x, y, point }, idx) => {
          const isToday = idx === coords.length - 1;
          return (
            <g key={point.dateKey}>
              {isToday && (
                <circle
                  cx={x}
                  cy={y}
                  r={5.5}
                  fill="rgba(0, 240, 255, 0.18)"
                  stroke="rgba(0, 240, 255, 0.55)"
                  strokeWidth="1"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isToday ? 3 : 2}
                fill={
                  isToday
                    ? '#00f0ff'
                    : point.minutes > 0
                      ? '#a855f7'
                      : '#475569'
                }
              >
                <title>{`${point.label} (${point.dateKey}): LTP ${point.ltpIndex} · ${point.minutes}m`}</title>
              </circle>
              <text
                x={x}
                y={height - 3}
                textAnchor="middle"
                fontSize="9"
                fill={isToday ? '#67e8f9' : '#64748b'}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {point.label.slice(0, 2)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
