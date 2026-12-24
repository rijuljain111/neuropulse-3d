import type { PolarityDailyAverageSummary } from '../../types/neuro';

interface DailyAverageSideCardProps {
  summary: PolarityDailyAverageSummary;
  compactNetPerDay?: number;
}

/**
 * Compact side-rail graph showing the 7-day trend, dashed daily-average reference
 * line, and per-habit daily average bars for either Positive (+) or Negative (−) habits.
 */
export function DailyAverageSideCard({
  summary,
  compactNetPerDay,
}: DailyAverageSideCardProps) {
  const isPositive = summary.polarity === 'positive';
  const width = 264;
  const height = 74;
  const padX = 8;
  const padTop = 8;
  const padBottom = 16;
  const chartH = height - padTop - padBottom;
  const innerW = width - padX * 2;
  const colW =
    summary.dailyPoints.length > 0 ? innerW / summary.dailyPoints.length : innerW;
  const barW = Math.min(18, colW * 0.52);

  const maxVal = Math.max(
    30,
    summary.dailyAvg7d * 1.25,
    ...summary.dailyPoints.map((d) => d.minutes),
  );
  const avgY =
    padTop + chartH - Math.min(1, summary.dailyAvg7d / maxVal) * chartH;

  const accentHex = isPositive ? '#34d399' : '#f43f5e';
  const accentText = isPositive ? 'text-emerald-300' : 'text-rose-300';
  const accentBadge = isPositive
    ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
    : 'border-rose-400/25 bg-rose-500/10 text-rose-200';
  const barFillClass = isPositive
    ? 'bg-gradient-to-r from-sky-400 to-emerald-400'
    : 'bg-rose-400';

  const maxHabitAvg = Math.max(
    1,
    summary.dailyAvg7d,
    ...summary.habits.map((h) => h.dailyAvgMinutes),
  );

  return (
    <section
      data-testid={
        isPositive ? 'positive-daily-avg-graph' : 'negative-daily-avg-graph'
      }
      aria-label={
        isPositive
          ? 'Positive activities daily average graph'
          : 'Negative activities daily average graph'
      }
      className="pointer-events-auto w-full shrink-0 rounded-2xl border border-white/[0.08] bg-zinc-950/85 p-3 backdrop-blur-md"
    >
      {/* Header + 7-day average readout */}
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isPositive ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            <h2 className="text-[11px] font-semibold tracking-wide text-zinc-200">
              {isPositive ? 'Positive Daily Avg' : 'Negative Daily Avg'}
            </h2>
          </div>
          <div className="mt-0.5 font-mono text-[9px] text-zinc-500">
            {summary.activeDays}/7 active days · {summary.total7dMinutes}m total
          </div>
        </div>

        <span
          data-testid={
            isPositive ? 'positive-daily-avg-value' : 'negative-daily-avg-value'
          }
          className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${accentBadge}`}
        >
          {isPositive ? '+' : '−'}
          {summary.dailyAvg7d}m/d
        </span>
      </div>

      {/* Mini 7-day SVG bars with dashed daily average reference line */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[74px] w-full overflow-visible"
        role="img"
        aria-label={
          isPositive
            ? `Positive habits 7-day chart averaging ${summary.dailyAvg7d} minutes per day`
            : `Negative habits 7-day chart averaging ${summary.dailyAvg7d} minutes per day`
        }
      >
        {/* Baseline */}
        <line
          x1={padX}
          y1={padTop + chartH}
          x2={width - padX}
          y2={padTop + chartH}
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
        />

        {/* Daily Bars */}
        {summary.dailyPoints.map((pt, idx) => {
          const cx = padX + idx * colW + colW * 0.5;
          const x = cx - barW * 0.5;
          const barH =
            pt.minutes > 0 ? Math.max(3, (pt.minutes / maxVal) * chartH) : 0;
          const isToday = idx === summary.dailyPoints.length - 1;
          return (
            <g key={pt.dateKey}>
              <title>{`${pt.dateKey}: ${isPositive ? '+' : '−'}${pt.minutes}m`}</title>
              {barH > 0 && (
                <rect
                  x={x}
                  y={padTop + chartH - barH}
                  width={barW}
                  height={barH}
                  rx={2.5}
                  fill={isPositive && idx % 2 === 0 ? '#38bdf8' : accentHex}
                  fillOpacity={isToday ? 0.92 : 0.6}
                />
              )}
              <text
                x={cx}
                y={height - 3}
                textAnchor="middle"
                fontSize="8.5"
                fill={isToday ? '#e4e4e7' : '#71717a'}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* Dashed Daily Average Reference Line */}
        {summary.dailyAvg7d > 0 && (
          <g>
            <line
              x1={padX}
              y1={avgY}
              x2={width - padX}
              y2={avgY}
              stroke={accentHex}
              strokeWidth="1"
              strokeDasharray="3 3"
              strokeOpacity="0.85"
            />
            <text
              x={width - padX}
              y={Math.max(padTop + 6, avgY - 3)}
              textAnchor="end"
              fontSize="7.5"
              fill={isPositive ? '#a7f3d0' : '#fecdd3'}
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              avg {summary.dailyAvg7d}m
            </text>
          </g>
        )}
      </svg>

      {/* Per-Habit Daily Average Bars */}
      <div className="mt-1.5 flex max-h-[82px] flex-col gap-1 overflow-y-auto pr-0.5 neuro-scroll">
        {summary.habits.length === 0 ? (
          <div className="text-[10px] text-zinc-500">No habits configured.</div>
        ) : (
          summary.habits.slice(0, 5).map((h) => {
            const pct = Math.min(
              100,
              Math.round((h.dailyAvgMinutes / maxHabitAvg) * 100),
            );
            return (
              <div key={h.id} className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2 text-[9.5px]">
                  <span className="truncate text-zinc-400">{h.name}</span>
                  <span className={`shrink-0 font-mono ${accentText}`}>
                    {h.dailyAvgMinutes}m/d
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barFillClass}`}
                    style={{ width: `${h.dailyAvgMinutes > 0 ? Math.max(4, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Optional compact net avg footer on Negative card */}
      {compactNetPerDay !== undefined && (
        <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[9.5px]">
          <span className="text-zinc-500">Net 7d Daily Avg</span>
          <span
            className={
              compactNetPerDay >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }
          >
            {compactNetPerDay >= 0 ? '+' : ''}
            {compactNetPerDay}m/d
          </span>
        </div>
      )}
    </section>
  );
}
