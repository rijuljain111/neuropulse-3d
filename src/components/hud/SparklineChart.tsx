import type { DailyGrowthPoint } from '../../types/neuro';

interface SparklineChartProps {
  data: DailyGrowthPoint[];
}

export function SparklineChart({ data }: SparklineChartProps) {
  const width = 264;
  const height = 58;
  const padX = 8;
  const padTop = 8;
  const padBottom = 16;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const safeData = data.length > 0 ? data : [];
  const maxVal = Math.max(20, ...safeData.map((d) => d.ltpIndex));
  const coords = safeData.map((point, index) => {
    const x =
      safeData.length <= 1
        ? padX + innerW * 0.5
        : padX + (index / (safeData.length - 1)) * innerW;
    const y = padTop + innerH - (point.ltpIndex / Math.max(1, maxVal)) * innerH;
    return { x, y, point };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const latest = safeData[safeData.length - 1];

  return (
    <div
      data-testid="sparkline-chart"
      className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3"
    >
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-medium text-zinc-400">7-Day Plasticity</span>
        <span className="font-mono text-[10px] text-zinc-300">
          {latest ? `${latest.ltpIndex} idx` : '0 idx'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[58px] w-full overflow-visible"
        role="img"
        aria-label="7-day neuroplasticity growth sparkline"
      >
        <line
          x1={padX}
          y1={padTop + innerH}
          x2={width - padX}
          y2={padTop + innerH}
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
        />
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#a1a1aa"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {coords.map(({ x, y, point }, idx) => (
          <g key={point.dateKey}>
            <circle
              cx={x}
              cy={y}
              r={idx === coords.length - 1 ? 3 : 2}
              fill={idx === coords.length - 1 ? '#e4e4e7' : '#71717a'}
            />
            <text
              x={x}
              y={height - 2}
              textAnchor="middle"
              fontSize="8.5"
              fill={idx === coords.length - 1 ? '#d4d4d8' : '#52525b'}
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {point.label.slice(0, 1)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
