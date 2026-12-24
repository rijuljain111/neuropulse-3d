import { BRAIN_REGIONS } from '../../data/brainAtlas';
import type { BrainRegionId, RegionNeuroState } from '../../types/neuro';

interface RegionTooltipProps {
  selectedRegionId: BrainRegionId | null;
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  onClose: () => void;
}

/**
 * Minimal active-region indicator pill — intentionally omits prose explanations
 * and only displays regions that are currently active.
 */
export function RegionTooltip({
  selectedRegionId,
  regionStates,
}: RegionTooltipProps) {
  if (selectedRegionId === null) {
    return null;
  }

  const region = BRAIN_REGIONS[selectedRegionId];
  const state = regionStates[selectedRegionId];
  if (!region || !state || state.currentActivation <= 0.01) {
    return null;
  }

  const activationPct = Math.round(state.currentActivation * 100);

  return (
    <div
      data-testid="region-tooltip"
      aria-label={`Active region: ${region.name}`}
      className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-zinc-950/90 px-3.5 py-1.5 backdrop-blur-md"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
      <span className="text-xs font-medium tracking-wide text-zinc-100">
        {region.shortName}
      </span>
      <span className="font-mono text-[11px] text-zinc-400">
        {activationPct}% active
      </span>
    </div>
  );
}
