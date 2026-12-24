import type { DailyBalancePoint } from '../../types/neuro';

interface BalanceGraphProps {
  data: DailyBalancePoint[];
}

/**
 * Minimalist 7-day diverging bar chart comparing positive habit/study minutes
 * (above zero, muted emerald) against negative/screen-time minutes (below zero, muted rose).
 */
export function BalanceGraph({ data }: BalanceGraphProps) {
  const width = 264;
  const height = 108;
  const padX = 8;
  const midY = 50;
  const maxBarH = 34;
  const innerW = width - padX * 2;
  const colW = data.length > 0 ? innerW / data.length : innerW;
  const barW = Math.min(18, colW * 0.48);

  const maxAbs = Math.max(
    60,
    ...data.map((d) => Math.max(d.positiveMinutes, d.negativeMinutes)),
  );

  return (
    <div
      data-testid="balance-graph"
      className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3"
    >
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-medium text-zinc-300">7-Day Balance</span>
        <div className="flex items-center gap-2.5 font-mono text-[10px]">
          <span className="flex items-center gap-1 text-emerald-300/90">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Study/+
          </span>
          <span className="flex items-center gap-1 text-rose-300/90">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            Screen/−
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[108px] w-full overflow-visible"
        role="img"
        aria-label="7-day positive vs negative habit minutes balance graph"
      >
        {/* Zero baseline */}
        <line
          x1={padX}
          y1={midY}
          x2={width - padX}
          y2={midY}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        {data.map((d, idx) => {
          const cx = padX + idx * colW + colW * 0.5;
          const x = cx - barW * 0.5;
          const posH =
            d.positiveMinutes > 0
              ? Math.max(3, (d.positiveMinutes / maxAbs) * maxBarH)
              : 0;
          const negH =
            d.negativeMinutes > 0
              ? Math.max(3, (d.negativeMinutes / maxAbs) * maxBarH)
              : 0;
          const isToday = idx === data.length - 1;

          return (
            <g key={d.dateKey}>
              <title>{`${d.dateKey}: +${d.positiveMinutes}m / -${d.negativeMinutes}m (net ${d.netMinutes >= 0 ? '+' : ''}${d.netMinutes}m, ${d.accuracyPct}% acc)`}</title>
              {posH > 0 && (
                <rect
                  x={x}
                  y={midY - posH}
                  width={barW}
                  height={posH}
                  rx={3}
                  fill="#34d399"
                  fillOpacity={isToday ? 0.92 : 0.65}
                />
              )}
              {negH > 0 && (
                <rect
                  x={x}
                  y={midY + 1}
                  width={barW}
                  height={negH}
                  rx={3}
                  fill="#f43f5e"
                  fillOpacity={isToday ? 0.88 : 0.58}
                />
              )}
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                fontSize="9"
                fill={isToday ? '#e4e4e7' : '#71717a'}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
