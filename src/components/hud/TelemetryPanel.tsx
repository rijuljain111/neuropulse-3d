import { Target } from 'lucide-react';
import { BRAIN_REGIONS } from '../../data/brainAtlas';
import type {
  AccuracyMetrics,
  BrainRegionId,
  NeuroTelemetry,
  RegionNeuroState,
} from '../../types/neuro';
import { getRegionColorPalette } from '../../utils/brainColors';
import { BalanceGraph } from './BalanceGraph';
import { SparklineChart } from './SparklineChart';

interface TelemetryPanelProps {
  telemetry: NeuroTelemetry;
  accuracy: AccuracyMetrics;
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  scopeLabel: string;
}

export function TelemetryPanel({
  telemetry,
  accuracy,
  regionStates,
  scopeLabel,
}: TelemetryPanelProps) {
  const {
    overallScore,
    hemisphereBalance,
    sparkline,
  } = telemetry;

  const activeShortNames = Object.values(regionStates)
    .filter((s) => s.currentActivation > 0.05)
    .sort((a, b) => b.currentActivation - a.currentActivation)
    .slice(0, 4)
    .map((s) => {
      const region = BRAIN_REGIONS[s.regionId];
      const palette = getRegionColorPalette(
        region.hemisphere,
        s.activationPolarity ?? 'positive',
      );
      return {
        id: s.regionId,
        label: region.shortName,
        pct: Math.round(s.currentActivation * 100),
        isNegative: s.activationPolarity === 'negative',
        dotClass: palette.dotClass,
        chipClass: palette.chipClass,
      };
    });

  const netSign = accuracy.todayNetMinutes >= 0 ? '+' : '';
  const totalToday =
    accuracy.todayPositiveMinutes + accuracy.todayNegativeMinutes;
  const posBarPct =
    totalToday > 0 ? Math.round((accuracy.todayPositiveMinutes / totalToday) * 100) : 0;
  const negBarPct = totalToday > 0 ? 100 - posBarPct : 0;

  return (
    <aside
      aria-label="Habit Balance, Accuracy, and Brain Telemetry"
      className="pointer-events-auto flex max-h-[42vh] w-full flex-col gap-2.5 overflow-y-auto rounded-2xl border border-white/[0.08] bg-zinc-950/85 p-3.5 backdrop-blur-md md:max-h-[calc(100vh-6.5rem)] md:w-72 lg:w-80 neuro-scroll"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <span className="text-xs font-semibold tracking-wide text-zinc-200">
          Score &amp; Accuracy
        </span>
        <span className="max-w-[130px] truncate rounded-full border border-white/[0.08] bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
          {scopeLabel}
        </span>
      </div>

      {/* Today's Net Score (Positive/Study - Screen Time) */}
      <div className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Today&apos;s Net Score
            </div>
            <div
              data-testid="today-net-score"
              className={`mt-0.5 font-mono text-3xl font-semibold tracking-tight ${
                accuracy.todayNetMinutes > 0
                  ? 'text-emerald-300'
                  : accuracy.todayNetMinutes < 0
                    ? 'text-rose-300'
                    : 'text-zinc-200'
              }`}
            >
              {netSign}
              {accuracy.todayNetMinutes}m
            </div>
          </div>

          <div className="text-right font-mono text-[11px]">
            <div className="text-emerald-300">
              +{accuracy.todayPositiveMinutes}m good
            </div>
            <div className="text-rose-300">
              −{accuracy.todayNegativeMinutes}m screen
            </div>
          </div>
        </div>

        {/* Positive vs Negative daily ratio bar */}
        <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          {posBarPct > 0 && (
            <div
              className="h-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${posBarPct}%` }}
            />
          )}
          {negBarPct > 0 && (
            <div
              className="h-full bg-rose-400 transition-all duration-500"
              style={{ width: `${negBarPct}%` }}
            />
          )}
        </div>
      </div>

      {/* Accuracy Tracker */}
      <div
        data-testid="accuracy-tracker"
        className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
            <Target className="h-3.5 w-3.5 text-zinc-400" />
            Habit Accuracy
          </span>
          <span className="font-mono text-[10px] text-zinc-500">
            {accuracy.todayPositiveDone}/{accuracy.todayPositiveTarget} today
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-white/[0.06] bg-zinc-900/60 px-2.5 py-2">
            <div className="text-[10px] text-zinc-500">Today</div>
            <div className="font-mono text-lg font-semibold text-zinc-100">
              {accuracy.todayAccuracyPct}%
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-zinc-900/60 px-2.5 py-2">
            <div className="text-[10px] text-zinc-500">7-Day Avg</div>
            <div className="font-mono text-lg font-semibold text-zinc-100">
              {accuracy.weeklyAccuracyPct}%
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Positive vs Negative Balance Graph */}
      <BalanceGraph data={accuracy.dailySeries} />

      {/* Minimal Currently Active Focal Parts (names only — no explanation clutter) */}
      <div className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-medium text-zinc-300">Active Brain Parts</span>
          <span data-testid="overall-score" className="font-mono text-[10px] text-zinc-400">
            Focus {overallScore}/100
          </span>
        </div>

        {activeShortNames.length === 0 ? (
          <div className="text-[11px] text-zinc-500">
            Resting baseline — no active zones.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {activeShortNames.map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${item.chipClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${item.dotClass}`} />
                {item.label} {item.isNegative ? '−' : ''}
                {item.pct}%
              </span>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between font-mono text-[10px]">
          <span data-testid="hemisphere-left-pct" className="text-sky-300">
            L {hemisphereBalance.leftPct}%
          </span>
          <span data-testid="hemisphere-right-pct" className="text-emerald-300">
            R {hemisphereBalance.rightPct}%
          </span>
        </div>
        <div className="mt-1 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full bg-sky-400 transition-all duration-500"
            style={{ width: `${hemisphereBalance.leftPct}%` }}
          />
          <div
            className="h-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${hemisphereBalance.rightPct}%` }}
          />
        </div>

        <div
          data-testid="brain-color-legend"
          className="mt-2 flex flex-wrap items-center gap-2.5 font-mono text-[9px] text-zinc-400"
        >
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
            Left (+)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Right (+)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            Negative (−)
          </span>
        </div>
      </div>

      {/* Compact 7-Day LTP Growth */}
      <SparklineChart data={sparkline} />
    </aside>
  );
}
