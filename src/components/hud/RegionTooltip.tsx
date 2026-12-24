import {
  Activity,
  BookOpen,
  ExternalLink,
  Layers,
  Network,
  Sparkles,
  X,
} from 'lucide-react';
import { BRAIN_REGIONS } from '../../data/brainAtlas';
import { retrieveNeuroEvidence } from '../../services/neuroRag';
import type { BrainRegionId, RegionNeuroState } from '../../types/neuro';

interface RegionTooltipProps {
  selectedRegionId: BrainRegionId | null;
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  onClose: () => void;
}

export function RegionTooltip({
  selectedRegionId,
  regionStates,
  onClose,
}: RegionTooltipProps) {
  if (selectedRegionId === null) {
    return null;
  }

  const region = BRAIN_REGIONS[selectedRegionId];
  const state = regionStates[selectedRegionId];
  if (!region || !state) {
    return null;
  }

  const activationPct = Math.round(state.currentActivation * 100);
  const strengthPct = Math.min(100, (state.synapticStrength / 3.0) * 100);
  const isActive = state.currentActivation > 0;
  const ragEvidence = retrieveNeuroEvidence({
    query: state.rationale,
    regionId: selectedRegionId,
    topK: 2,
  });

  return (
    <section
      data-testid="region-tooltip"
      aria-label={`Anatomical details for ${region.name}`}
      className="pointer-events-auto absolute left-1/2 top-3 z-30 max-h-[calc(100vh-8rem)] w-[min(360px,calc(100vw-1.5rem))] -translate-x-1/2 overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#070b14]/90 p-4 shadow-[0_0_32px_rgba(0,240,255,0.18)] backdrop-blur-md sm:top-4 neuro-scroll"
    >
      <div className="flex items-start justify-between gap-3 border-b border-cyan-500/15 pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: region.color,
                boxShadow: `0 0 10px ${region.color}`,
              }}
            />
            <h3 className="text-sm font-bold text-slate-100">{region.name}</h3>
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {region.shortName}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            <span>Lobe: {region.lobe}</span>
            <span>·</span>
            <span>Hemisphere: {region.hemisphere}</span>
            <span>·</span>
            <span className={isActive ? 'text-cyan-300' : 'text-slate-500'}>
              {isActive ? `${activationPct}% Active` : 'Dormant'}
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="region-tooltip-close"
          onClick={onClose}
          aria-label="Close region details"
          className="rounded-lg border border-slate-700/70 bg-slate-900/70 p-1 text-slate-400 transition hover:border-cyan-400/50 hover:text-cyan-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Network, Brodmann & Allen Structure */}
      <div className="mt-2.5 grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#04070f]/80 px-2.5 py-1.5">
          <Network className="h-3.5 w-3.5 shrink-0 text-violet-400" />
          <div className="min-w-0 truncate text-slate-200">
            <span className="text-slate-500">Network: </span>
            {region.network}
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#04070f]/80 px-2.5 py-1.5">
          <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <div className="min-w-0 truncate font-mono text-[10px] text-cyan-200">
            {region.brodmannAreas.length > 0
              ? region.brodmannAreas.join(', ')
              : 'Subcortical Nucleus'}
          </div>
        </div>
      </div>

      <div className="mt-1.5 truncate font-mono text-[10px] text-slate-400">
        Allen Atlas: <span className="text-slate-300">{region.allenStructure}</span>
      </div>

      {/* LTP Synaptic Strength Meter */}
      <div className="mt-2.5 rounded-xl border border-cyan-500/15 bg-[#04070f]/80 px-3 py-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1 font-medium text-slate-300">
            <Activity className="h-3.5 w-3.5 text-amber-400" />
            LTP Synaptic Strength
          </span>
          <span className="font-mono text-amber-300">
            {state.synapticStrength.toFixed(2)} / 3.00 ({state.sessionCount}{' '}
            {state.sessionCount === 1 ? 'session' : 'sessions'})
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-400 to-amber-400 transition-all duration-500"
            style={{ width: `${strengthPct}%` }}
          />
        </div>
      </div>

      {/* Task-specific rationale */}
      <div className="mt-2.5 rounded-xl border border-violet-500/20 bg-violet-950/20 p-2.5">
        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
          <Sparkles className="h-3 w-3" />
          {isActive ? 'Why Active & Task Coupling' : 'Anatomical Function'}
        </div>
        <p className="text-xs leading-relaxed text-slate-200">
          {state.rationale}
        </p>
      </div>

      {/* RAG-Grounded Neuroscience Citations */}
      {ragEvidence.length > 0 && (
        <div
          data-testid="region-rag-evidence"
          className="mt-2.5 rounded-xl border border-cyan-500/20 bg-[#04070f]/85 p-2.5"
        >
          <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            <BookOpen className="h-3 w-3" />
            RAG Literature Evidence
          </div>
          <div className="flex flex-col gap-2">
            {ragEvidence.map(({ chunk }) => (
              <div
                key={chunk.id}
                className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2"
              >
                <a
                  href={chunk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-1 text-[11px] font-semibold text-cyan-200 hover:text-cyan-100"
                >
                  <span className="leading-snug">
                    {chunk.authors} ({chunk.year}) — {chunk.title}
                  </span>
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" />
                </a>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                  {chunk.summary}
                </p>
                <div className="mt-1 font-mono text-[9px] text-slate-500">
                  {chunk.journal}
                  {chunk.doi ? ` · DOI: ${chunk.doi}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
