import { Cpu, Gauge, Layers, Network } from 'lucide-react';
import type { NeuroTelemetry } from '../../types/neuro';
import { SparklineChart } from './SparklineChart';

interface TelemetryPanelProps {
  telemetry: NeuroTelemetry;
  scopeLabel: string;
}

export function TelemetryPanel({ telemetry, scopeLabel }: TelemetryPanelProps) {
  const {
    overallScore,
    scoreBreakdown,
    hemisphereBalance,
    activeBrodmannAreas,
    dominantNetwork,
    totalMinutes,
    deepFlowMinutes,
    sparkline,
  } = telemetry;

  const volumePct = Math.min(100, (scoreBreakdown.volumeScore / 40) * 100);
  const diversityPct = Math.min(
    100,
    (scoreBreakdown.diversityScore / 35) * 100,
  );
  const consistencyPct = Math.min(
    100,
    (scoreBreakdown.consistencyScore / 25) * 100,
  );

  return (
    <aside
      aria-label="Neuro-Telemetry and Productivity Score"
      className="pointer-events-auto flex max-h-[42vh] w-full flex-col gap-3 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#070b14]/75 p-4 shadow-2xl backdrop-blur-md md:max-h-[calc(100vh-6.5rem)] md:w-72 lg:w-80 neuro-scroll"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-cyan-400" />
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-200">
            Neural Telemetry
          </h2>
        </div>
        <span className="max-w-[130px] truncate rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
          {scopeLabel}
        </span>
      </div>

      {/* Productivity & Neuro-Balance Score */}
      <div className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-3">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Neuro-Balance Score
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span
                data-testid="overall-score"
                className="bg-gradient-to-r from-cyan-300 via-sky-200 to-violet-300 bg-clip-text font-mono text-3xl font-bold text-transparent"
              >
                {overallScore}
              </span>
              <span className="font-mono text-xs text-slate-500">/ 100</span>
            </div>
          </div>

          <div className="text-right font-mono text-[10px] text-slate-400">
            <div>{totalMinutes}m total</div>
            <div className="text-amber-300/90">{deepFlowMinutes}m flow</div>
          </div>
        </div>

        {/* Sub-score Breakdown Bars */}
        <div className="mt-3 flex flex-col gap-2">
          <div>
            <div className="mb-0.5 flex justify-between font-mono text-[10px] text-slate-400">
              <span>Volume</span>
              <span className="text-cyan-300">
                {scoreBreakdown.volumeScore.toFixed(1)} / 40
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-400 transition-all duration-500"
                style={{ width: `${volumePct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-0.5 flex justify-between font-mono text-[10px] text-slate-400">
              <span>Diversity</span>
              <span className="text-violet-300">
                {scoreBreakdown.diversityScore.toFixed(1)} / 35
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all duration-500"
                style={{ width: `${diversityPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-0.5 flex justify-between font-mono text-[10px] text-slate-400">
              <span>Consistency</span>
              <span className="text-amber-300">
                {scoreBreakdown.consistencyScore.toFixed(1)} / 25
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-500"
                style={{ width: `${consistencyPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Hemisphere Balance */}
      <div className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-medium uppercase tracking-wider text-slate-400">
            Hemisphere Balance
          </span>
        </div>

        <div className="mb-1.5 flex items-center justify-between font-mono text-xs">
          <span data-testid="hemisphere-left-pct" className="text-cyan-300">
            Left {hemisphereBalance.leftPct}%
          </span>
          <span data-testid="hemisphere-right-pct" className="text-violet-300">
            Right {hemisphereBalance.rightPct}%
          </span>
        </div>

        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-cyan-500 transition-all duration-500"
            style={{ width: `${hemisphereBalance.leftPct}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-500"
            style={{ width: `${hemisphereBalance.rightPct}%` }}
          />
        </div>
      </div>

      {/* Dominant Functional Network */}
      <div className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-3">
        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
          <Network className="h-3.5 w-3.5 text-violet-400" />
          Dominant Functional Network
        </div>
        <div
          data-testid="dominant-network"
          className="text-xs font-semibold text-slate-100"
        >
          {dominantNetwork}
        </div>
      </div>

      {/* Active Brodmann Areas */}
      <div className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            Active Brodmann Areas
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            {activeBrodmannAreas.length}
          </span>
        </div>

        <div data-testid="brodmann-areas" className="flex flex-wrap gap-1.5">
          {activeBrodmannAreas.length === 0 ? (
            <span className="flex items-center gap-1 text-[11px] text-slate-500">
              <Cpu className="h-3 w-3" />
              Resting baseline (none active)
            </span>
          ) : (
            activeBrodmannAreas.map((ba) => (
              <span
                key={ba}
                className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200"
              >
                {ba}
              </span>
            ))
          )}
        </div>
      </div>

      {/* 7-Day Neuroplasticity Growth Sparkline */}
      <SparklineChart data={sparkline} />
    </aside>
  );
}
