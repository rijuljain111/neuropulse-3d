import {
  ACTIVITY_PRESETS,
  BRAIN_REGION_LIST,
  BRAIN_REGIONS,
  NEURAL_PATHWAYS,
} from '../data/brainAtlas';
import type {
  ActivitySession,
  BrainRegionId,
  DailyGrowthPoint,
  FunctionalNetwork,
  NeuroTelemetry,
  PathwayNeuroState,
  PersistedNeuroStore,
  RegionNeuroState,
  TaskMappingResult,
} from '../types/neuro';

export const STORAGE_KEY = 'neuropulse_state_v1';

const BASELINE_SYNAPTIC_STRENGTH = 0.15;
const MAX_SYNAPTIC_STRENGTH = 3.0;
const MAX_PATHWAY_STRENGTH = 2.5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDemoSessions(now: Date = new Date()): ActivitySession[] {
  const dateKey = formatLocalDateKey(now);
  const studyingTs = new Date(now.getTime() - 90 * 60_000).toISOString();
  const guitarTs = new Date(now.getTime() - 30 * 60_000).toISOString();

  return [
    {
      id: 'demo-studying-1',
      taskName: ACTIVITY_PRESETS.studying.label,
      durationMinutes: 60,
      intensity: 'deep_flow',
      timestamp: studyingTs,
      dateKey,
      mapping: {
        ...ACTIVITY_PRESETS.studying.mapping,
        regionWeights: { ...ACTIVITY_PRESETS.studying.mapping.regionWeights },
        regionRationales: { ...ACTIVITY_PRESETS.studying.mapping.regionRationales },
      },
    },
    {
      id: 'demo-guitar-2',
      taskName: ACTIVITY_PRESETS.playing_guitar.label,
      durationMinutes: 30,
      intensity: 'deep_flow',
      timestamp: guitarTs,
      dateKey,
      mapping: {
        ...ACTIVITY_PRESETS.playing_guitar.mapping,
        regionWeights: {
          ...ACTIVITY_PRESETS.playing_guitar.mapping.regionWeights,
        },
        regionRationales: {
          ...ACTIVITY_PRESETS.playing_guitar.mapping.regionRationales,
        },
      },
    },
  ];
}

function isValidSession(item: unknown): item is ActivitySession {
  if (!item || typeof item !== 'object') return false;
  const s = item as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    typeof s.taskName === 'string' &&
    typeof s.durationMinutes === 'number' &&
    Number.isFinite(s.durationMinutes) &&
    s.durationMinutes > 0 &&
    (s.intensity === 'low' || s.intensity === 'deep_flow') &&
    typeof s.timestamp === 'string' &&
    typeof s.dateKey === 'string' &&
    Boolean(s.mapping) &&
    typeof s.mapping === 'object' &&
    Boolean((s.mapping as Record<string, unknown>).regionWeights) &&
    typeof (s.mapping as Record<string, unknown>).regionWeights === 'object'
  );
}

export function saveNeuroStore(store: PersistedNeuroStore): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // Ignore storage quota / restricted environment errors
  }
}

export const ACTIVATION_HALF_LIFE_HOURS = 2.0;
const ACTIVATION_DECAY_FLOOR = 0.08;

/**
 * Models physiological cooling after an activity ends: acute cortical
 * activation peaks immediately (1.0), halves every 2 hours, and returns to
 * calm resting baseline (0) once it drops below 8% (~7.3 hours).
 * Cumulative LTP (`synapticStrength`) remains preserved long-term.
 */
export function computeSessionDecayFactor(
  session: ActivitySession,
  now: Date = new Date(),
): number {
  const ts = Date.parse(session.timestamp);
  if (!Number.isFinite(ts)) return 0;
  const ageHours = (now.getTime() - ts) / 3_600_000;
  if (ageHours <= 0) return 1;
  const factor = Math.exp((-Math.LN2 * ageHours) / ACTIVATION_HALF_LIFE_HOURS);
  return factor < ACTIVATION_DECAY_FLOOR ? 0 : factor;
}

export function loadNeuroStore(): PersistedNeuroStore {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (
            obj.version === 1 &&
            Array.isArray(obj.sessions) &&
            obj.sessions.every(isValidSession)
          ) {
            return {
              version: 1,
              sessions: obj.sessions,
              seeded: typeof obj.seeded === 'boolean' ? obj.seeded : true,
            };
          }
        }
      }
    }
  } catch {
    // Corrupt JSON or inaccessible localStorage falls back to calm resting state
  }

  const resting: PersistedNeuroStore = {
    version: 1,
    sessions: [],
    seeded: true,
  };
  saveNeuroStore(resting);
  return resting;
}

export function clearNeuroStore(): PersistedNeuroStore {
  const cleared: PersistedNeuroStore = {
    version: 1,
    sessions: [],
    seeded: true,
  };
  saveNeuroStore(cleared);
  return cleared;
}

function computeCumulativeSynapticStrengths(
  sessions: ActivitySession[],
): {
  strengths: Record<BrainRegionId, number>;
  counts: Record<BrainRegionId, number>;
} {
  const strengths = {} as Record<BrainRegionId, number>;
  const counts = {} as Record<BrainRegionId, number>;

  for (const region of BRAIN_REGION_LIST) {
    strengths[region.id] = BASELINE_SYNAPTIC_STRENGTH;
    counts[region.id] = 0;
  }

  for (const session of sessions) {
    if (session.polarity === 'negative') continue;
    const multiplier = session.intensity === 'deep_flow' ? 1.65 : 1.0;
    const durationFactor = Math.pow(Math.max(1, session.durationMinutes) / 30, 0.75);

    for (const region of BRAIN_REGION_LIST) {
      const weight = session.mapping?.regionWeights?.[region.id] ?? 0;
      if (weight <= 0 || !Number.isFinite(weight)) continue;

      counts[region.id] += 1;
      const n = counts[region.id];
      const repBonus = 1 + 0.12 * Math.min(n - 1, 5);
      const deltaS = durationFactor * multiplier * weight * 0.35 * repBonus;
      strengths[region.id] = Math.min(
        MAX_SYNAPTIC_STRENGTH,
        strengths[region.id] + deltaS,
      );
    }
  }

  return { strengths, counts };
}

export function computeRegionStates(
  allSessions: ActivitySession[],
  inspectedSessions: ActivitySession[],
  previewMapping?: TaskMappingResult | null,
  options?: { ignoreDecay?: boolean; now?: Date },
): Record<BrainRegionId, RegionNeuroState> {
  const { strengths, counts } = computeCumulativeSynapticStrengths(allSessions);
  const states = {} as Record<BrainRegionId, RegionNeuroState>;
  const now = options?.now ?? new Date();
  const ignoreDecay = options?.ignoreDecay ?? false;

  for (const region of BRAIN_REGION_LIST) {
    const id = region.id;
    let currentActivation = 0;
    let activationPolarity: 'positive' | 'negative' | 'none' = 'none';
    let rationale = region.description;

    if (previewMapping) {
      const previewWeight = previewMapping.regionWeights?.[id] ?? 0;
      if (previewWeight > 0 && Number.isFinite(previewWeight)) {
        currentActivation = clamp(previewWeight, 0, 1);
        activationPolarity = 'positive';
        rationale =
          previewMapping.regionRationales?.[id]?.trim() || region.description;
      }
    } else {
      let bestWeight = 0;
      for (const session of inspectedSessions) {
        const rawW = session.mapping?.regionWeights?.[id] ?? 0;
        if (rawW <= 0 || !Number.isFinite(rawW)) continue;
        const decay = ignoreDecay ? 1 : computeSessionDecayFactor(session, now);
        const w = rawW * decay;
        if (w > bestWeight) {
          bestWeight = w;
          activationPolarity =
            session.polarity === 'negative' ? 'negative' : 'positive';
          const r = session.mapping?.regionRationales?.[id];
          if (typeof r === 'string' && r.trim().length > 0) {
            rationale = r.trim();
          }
        }
      }
      currentActivation = clamp(bestWeight, 0, 1);
      if (currentActivation <= 0) {
        activationPolarity = 'none';
      }
    }

    states[id] = {
      regionId: id,
      synapticStrength: strengths[id],
      currentActivation,
      activationPolarity,
      sessionCount: counts[id],
      rationale,
    };
  }

  return states;
}

export function computePathwayStates(
  regionStates: Record<BrainRegionId, RegionNeuroState>,
): Record<string, PathwayNeuroState> {
  const pathwayStates: Record<string, PathwayNeuroState> = {};

  for (const pathway of NEURAL_PATHWAYS) {
    const fromState = regionStates[pathway.from];
    const toState = regionStates[pathway.to];
    const sU = fromState?.synapticStrength ?? BASELINE_SYNAPTIC_STRENGTH;
    const sV = toState?.synapticStrength ?? BASELINE_SYNAPTIC_STRENGTH;
    const actU = fromState?.currentActivation ?? 0;
    const actV = toState?.currentActivation ?? 0;

    const strength = Math.min(MAX_PATHWAY_STRENGTH, Math.sqrt(sU * sV));
    const active = actU >= 0.25 && actV >= 0.25;
    const isNegative =
      active &&
      (fromState?.activationPolarity === 'negative' ||
        toState?.activationPolarity === 'negative');
    const polarity: 'positive' | 'negative' | 'none' = !active
      ? 'none'
      : isNegative
        ? 'negative'
        : 'positive';
    const avgActivation = (actU + actV) * 0.5;
    const pulseSpeed = active
      ? 0.24 + avgActivation * 0.48 + Math.min(strength, MAX_PATHWAY_STRENGTH) * 0.04
      : 0.1;

    pathwayStates[pathway.id] = {
      pathwayId: pathway.id,
      strength,
      active,
      polarity,
      pulseSpeed,
    };
  }

  return pathwayStates;
}

function buildSparkline(
  allSessions: ActivitySession[],
  now: Date,
): DailyGrowthPoint[] {
  const points: DailyGrowthPoint[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - offset,
    );
    const dateKey = formatLocalDateKey(dayDate);
    const label = dayDate.toLocaleDateString('en-US', { weekday: 'short' });

    const sessionsUpToDay = allSessions.filter((s) => s.dateKey <= dateKey);
    const { strengths } = computeCumulativeSynapticStrengths(sessionsUpToDay);

    let sumDelta = 0;
    for (const region of BRAIN_REGION_LIST) {
      sumDelta += strengths[region.id] - BASELINE_SYNAPTIC_STRENGTH;
    }

    const ltpIndex = Math.round(clamp((sumDelta / 12.0) * 100, 0, 100));
    const minutes = allSessions
      .filter((s) => s.dateKey === dateKey)
      .reduce((acc, s) => acc + Math.max(0, s.durationMinutes), 0);

    points.push({
      dateKey,
      label,
      ltpIndex,
      minutes,
    });
  }

  return points;
}

function parseBrodmannNumber(ba: string): number {
  const match = ba.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : 999;
}

export function computeTelemetry(
  allSessions: ActivitySession[],
  inspectedSessions: ActivitySession[],
  now: Date = new Date(),
): NeuroTelemetry {
  const sparkline = buildSparkline(allSessions, now);

  const positiveInspected = inspectedSessions.filter(
    (s) => s.polarity !== 'negative',
  );

  if (positiveInspected.length === 0) {
    return {
      overallScore: 0,
      scoreBreakdown: {
        volumeScore: 0,
        diversityScore: 0,
        consistencyScore: 0,
      },
      hemisphereBalance: {
        leftPct: 50,
        rightPct: 50,
      },
      activeBrodmannAreas: [],
      dominantNetwork: 'Resting State',
      totalMinutes: 0,
      deepFlowMinutes: 0,
      sparkline,
    };
  }

  let totalMinutes = 0;
  let deepFlowMinutes = 0;
  let effectiveMinutes = 0;

  const regionAccum = new Map<BrainRegionId, number>();

  for (const session of positiveInspected) {
    const mins = Math.max(0, session.durationMinutes);
    totalMinutes += mins;
    if (session.intensity === 'deep_flow') {
      deepFlowMinutes += mins;
    }
    effectiveMinutes += mins * (session.intensity === 'deep_flow' ? 1.5 : 0.75);

    for (const region of BRAIN_REGION_LIST) {
      const w = session.mapping?.regionWeights?.[region.id] ?? 0;
      if (w > 0 && Number.isFinite(w)) {
        const prev = regionAccum.get(region.id) ?? 0;
        regionAccum.set(region.id, prev + w * Math.max(1, mins));
      }
    }
  }

  const rawVolume = 40 * (1 - Math.exp(-effectiveMinutes / 110));

  let leftWeight = 0;
  let rightWeight = 0;
  const uniqueActiveNetworks = new Set<FunctionalNetwork>();
  const networkTotals = new Map<FunctionalNetwork, number>();
  const brodmannSet = new Set<string>();

  for (const [id, weight] of regionAccum.entries()) {
    const region = BRAIN_REGIONS[id];
    if (region.hemisphere === 'left') {
      leftWeight += weight;
    } else if (region.hemisphere === 'right') {
      rightWeight += weight;
    } else {
      leftWeight += 0.5 * weight;
      rightWeight += 0.5 * weight;
    }

    uniqueActiveNetworks.add(region.network);
    networkTotals.set(
      region.network,
      (networkTotals.get(region.network) ?? 0) + weight,
    );

    for (const ba of region.brodmannAreas) {
      brodmannSet.add(ba);
    }
  }

  const totalHemi = leftWeight + rightWeight;
  const balance =
    totalHemi > 0
      ? 1 - Math.abs(leftWeight - rightWeight) / Math.max(1e-6, totalHemi)
      : 1;
  const networkCoverage = Math.min(1.0, uniqueActiveNetworks.size / 5);
  const rawDiversity = 35 * (0.55 * balance + 0.45 * networkCoverage);

  const sessionFactor = Math.min(1.0, positiveInspected.length / 4);
  const flowFactor = deepFlowMinutes / Math.max(1, totalMinutes);
  const rawConsistency = 25 * (0.5 * sessionFactor + 0.5 * flowFactor);

  const overallScore = Math.round(
    clamp(rawVolume + rawDiversity + rawConsistency, 0, 100),
  );

  const leftPct =
    totalHemi > 0 ? Math.round((leftWeight / totalHemi) * 100) : 50;
  const rightPct = 100 - leftPct;

  let dominantNetwork: FunctionalNetwork | 'Resting State' = 'Resting State';
  let maxNetworkWeight = -1;
  for (const [network, total] of networkTotals.entries()) {
    if (total > maxNetworkWeight) {
      maxNetworkWeight = total;
      dominantNetwork = network;
    }
  }

  const activeBrodmannAreas = Array.from(brodmannSet).sort(
    (a, b) => parseBrodmannNumber(a) - parseBrodmannNumber(b),
  );

  return {
    overallScore,
    scoreBreakdown: {
      volumeScore: Math.round(rawVolume * 10) / 10,
      diversityScore: Math.round(rawDiversity * 10) / 10,
      consistencyScore: Math.round(rawConsistency * 10) / 10,
    },
    hemisphereBalance: {
      leftPct,
      rightPct,
    },
    activeBrodmannAreas,
    dominantNetwork,
    totalMinutes,
    deepFlowMinutes,
    sparkline,
  };
}
