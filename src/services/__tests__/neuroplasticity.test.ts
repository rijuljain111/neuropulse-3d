import { beforeEach, describe, expect, it } from 'vitest';
import { ACTIVITY_PRESETS, BRAIN_REGION_LIST } from '../../data/brainAtlas';
import type { ActivitySession } from '../../types/neuro';
import {
  STORAGE_KEY,
  clearNeuroStore,
  computePathwayStates,
  computeRegionStates,
  computeSessionDecayFactor,
  computeTelemetry,
  createDemoSessions,
  formatLocalDateKey,
  loadNeuroStore,
  saveNeuroStore,
} from '../neuroplasticity';
import { classifyTaskLocal } from '../taskClassifier';

function makeSession(
  id: string,
  taskName: string,
  durationMinutes: number,
  intensity: 'low' | 'deep_flow',
  dateKey: string,
): ActivitySession {
  return {
    id,
    taskName,
    durationMinutes,
    intensity,
    timestamp: `${dateKey}T12:00:00.000Z`,
    dateKey,
    mapping: classifyTaskLocal(taskName),
  };
}

describe('neuroplasticity engine & persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('localStorage seeding, roundtrip, corruption resilience & clearing', () => {
    it('starts calm and empty on first launch (no rainbow demo sessions)', () => {
      const store = loadNeuroStore();
      expect(store.version).toBe(1);
      expect(store.seeded).toBe(true);
      expect(store.sessions).toEqual([]);

      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    });

    it('roundtrips saved stores and recovers cleanly from corrupt JSON', () => {
      const today = formatLocalDateKey(new Date());
      const customSession = makeSession('s1', 'Exercise', 45, 'deep_flow', today);
      saveNeuroStore({
        version: 1,
        sessions: [customSession],
        seeded: true,
      });

      const reloaded = loadNeuroStore();
      expect(reloaded.sessions).toHaveLength(1);
      expect(reloaded.sessions[0].taskName).toBe('Exercise');

      localStorage.setItem(STORAGE_KEY, '{corrupt-json!!!');
      const recovered = loadNeuroStore();
      expect(recovered.sessions).toEqual([]);
      expect(recovered.seeded).toBe(true);
    });

    it('persists empty sessions with seeded=true on clearNeuroStore so reload stays cleared', () => {
      loadNeuroStore();
      const cleared = clearNeuroStore();
      expect(cleared).toEqual({ version: 1, sessions: [], seeded: true });

      const afterReload = loadNeuroStore();
      expect(afterReload.version).toBe(1);
      expect(afterReload.seeded).toBe(true);
      expect(afterReload.sessions).toEqual([]);
    });
  });

  describe('Hebbian LTP accumulation & pathway state', () => {
    it('keeps resting baseline 0.15 when empty and strengthens with intensity, duration, and repetition', () => {
      const emptyRegions = computeRegionStates([], []);
      const emptyPathways = computePathwayStates(emptyRegions);
      for (const r of BRAIN_REGION_LIST) {
        expect(emptyRegions[r.id].synapticStrength).toBe(0.15);
        expect(emptyRegions[r.id].currentActivation).toBe(0);
      }
      for (const p of Object.values(emptyPathways)) {
        expect(p.strength).toBe(0.15);
        expect(p.active).toBe(false);
      }

      const today = formatLocalDateKey(new Date());
      const low30 = computeRegionStates(
        [makeSession('l1', 'Studying', 30, 'low', today)],
        [],
      );
      const flow30 = computeRegionStates(
        [makeSession('f1', 'Studying', 30, 'deep_flow', today)],
        [],
      );
      const flow90 = computeRegionStates(
        [makeSession('f2', 'Studying', 90, 'deep_flow', today)],
        [],
      );
      const repeatedFlow = computeRegionStates(
        [
          makeSession('r1', 'Studying', 30, 'deep_flow', today),
          makeSession('r2', 'Studying', 30, 'deep_flow', today),
          makeSession('r3', 'Studying', 30, 'deep_flow', today),
        ],
        [],
      );

      expect(flow30.dlpfc_left.synapticStrength).toBeGreaterThan(
        low30.dlpfc_left.synapticStrength,
      );
      expect(flow90.dlpfc_left.synapticStrength).toBeGreaterThan(
        flow30.dlpfc_left.synapticStrength,
      );
      expect(repeatedFlow.dlpfc_left.synapticStrength).toBeGreaterThan(
        flow30.dlpfc_left.synapticStrength,
      );
      expect(repeatedFlow.dlpfc_left.sessionCount).toBe(3);
      expect(repeatedFlow.dlpfc_left.synapticStrength).toBeLessThanOrEqual(3.0);

      const flowSession = makeSession('f1', 'Studying', 30, 'deep_flow', today);
      const flowInspected = computeRegionStates(
        [flowSession],
        [flowSession],
        null,
        { ignoreDecay: true },
      );
      const pathways = computePathwayStates(flowInspected);
      expect(pathways.slf_left.active).toBe(true);
      expect(pathways.slf_left.strength).toBeGreaterThan(0.15);
      expect(pathways.slf_left.strength).toBeLessThanOrEqual(2.5);
      expect(pathways.corticospinal_right.active).toBe(false);
    });

    it('cools acute activation back to resting baseline after several hours while preserving LTP', () => {
      const now = new Date('2026-12-24T18:00:00.000Z');
      const freshSession: ActivitySession = {
        ...makeSession('fresh', 'Studying', 60, 'deep_flow', '2026-12-24'),
        timestamp: now.toISOString(),
      };
      const twoHoursAgo: ActivitySession = {
        ...makeSession('two-hr', 'Studying', 60, 'deep_flow', '2026-12-24'),
        timestamp: new Date(now.getTime() - 2 * 3_600_000).toISOString(),
      };
      const tenHoursAgo: ActivitySession = {
        ...makeSession('ten-hr', 'Studying', 60, 'deep_flow', '2026-12-24'),
        timestamp: new Date(now.getTime() - 10 * 3_600_000).toISOString(),
      };

      expect(computeSessionDecayFactor(freshSession, now)).toBeCloseTo(1, 2);
      expect(computeSessionDecayFactor(twoHoursAgo, now)).toBeCloseTo(0.5, 2);
      expect(computeSessionDecayFactor(tenHoursAgo, now)).toBe(0);

      const cooled = computeRegionStates([tenHoursAgo], [tenHoursAgo], null, {
        now,
      });
      expect(cooled.dlpfc_left.currentActivation).toBe(0);
      expect(cooled.dlpfc_left.synapticStrength).toBeGreaterThan(0.15);

      const replayed = computeRegionStates([tenHoursAgo], [tenHoursAgo], null, {
        ignoreDecay: true,
        now,
      });
      expect(replayed.dlpfc_left.currentActivation).toBeGreaterThan(0.8);
    });
  });

  describe('computeTelemetry, scope switching & Focus Timer preview', () => {
    it('returns Resting State defaults and 7-day sparkline when inspectedSessions is empty', () => {
      const now = new Date(2026, 11, 24, 12, 0, 0);
      const telemetry = computeTelemetry([], [], now);
      expect(telemetry.overallScore).toBe(0);
      expect(telemetry.hemisphereBalance).toEqual({ leftPct: 50, rightPct: 50 });
      expect(telemetry.dominantNetwork).toBe('Resting State');
      expect(telemetry.activeBrodmannAreas).toEqual([]);
      expect(telemetry.sparkline).toHaveLength(7);
      expect(telemetry.sparkline.every((p) => p.ltpIndex === 0 && p.minutes === 0)).toBe(true);
    });

    it('computes 0-100 score, 100% hemisphere sum, sorted Brodmann areas, and monotonic 7-day sparkline', () => {
      const now = new Date(2026, 11, 24, 12, 0, 0);
      const dayMinus4 = formatLocalDateKey(new Date(2026, 11, 20, 12, 0, 0));
      const dayMinus2 = formatLocalDateKey(new Date(2026, 11, 22, 12, 0, 0));
      const today = formatLocalDateKey(now);

      const sessions = [
        makeSession('s1', 'Studying', 60, 'deep_flow', dayMinus4),
        makeSession('s2', 'Playing Guitar', 30, 'deep_flow', dayMinus2),
        makeSession('s3', 'Creative Writing', 45, 'deep_flow', today),
      ];

      const telemetry = computeTelemetry(sessions, sessions, now);

      expect(telemetry.overallScore).toBeGreaterThan(0);
      expect(telemetry.overallScore).toBeLessThanOrEqual(100);
      const sumComponents =
        telemetry.scoreBreakdown.volumeScore +
        telemetry.scoreBreakdown.diversityScore +
        telemetry.scoreBreakdown.consistencyScore;
      expect(Math.abs(telemetry.overallScore - Math.round(sumComponents))).toBeLessThanOrEqual(1);

      expect(
        telemetry.hemisphereBalance.leftPct + telemetry.hemisphereBalance.rightPct,
      ).toBe(100);
      expect(telemetry.activeBrodmannAreas.length).toBeGreaterThan(5);
      expect(telemetry.dominantNetwork).not.toBe('Resting State');
      expect(telemetry.totalMinutes).toBe(135);
      expect(telemetry.deepFlowMinutes).toBe(135);

      expect(telemetry.sparkline).toHaveLength(7);
      for (let i = 1; i < telemetry.sparkline.length; i += 1) {
        expect(telemetry.sparkline[i].ltpIndex).toBeGreaterThanOrEqual(
          telemetry.sparkline[i - 1].ltpIndex,
        );
      }
      expect(telemetry.sparkline[6].dateKey).toBe(today);
      expect(telemetry.sparkline[6].minutes).toBe(45);
    });

    it('separates single-session telemetry/activation from cumulative LTP and supports Focus Timer previewMapping', () => {
      const demoSessions = createDemoSessions();
      const [studying, guitar] = demoSessions;

      const studyingTel = computeTelemetry(demoSessions, [studying]);
      const guitarTel = computeTelemetry(demoSessions, [guitar]);

      expect(studyingTel.hemisphereBalance.leftPct).toBeGreaterThan(
        guitarTel.hemisphereBalance.leftPct,
      );
      expect(studyingTel.dominantNetwork).toBe('Central Executive (CEN)');
      expect(guitarTel.dominantNetwork).toBe('Sensorimotor');

      const studyingRegions = computeRegionStates(demoSessions, [studying], null, {
        ignoreDecay: true,
      });
      const combinedRegions = computeRegionStates(demoSessions, demoSessions, null, {
        ignoreDecay: true,
      });

      expect(studyingRegions.cerebellum.currentActivation).toBe(0);
      expect(combinedRegions.cerebellum.currentActivation).toBeGreaterThan(0.9);
      // Cumulative synapticStrength stays identical across single-session vs combined view
      expect(studyingRegions.cerebellum.synapticStrength).toBe(
        combinedRegions.cerebellum.synapticStrength,
      );

      // Focus Timer live preview on empty sessions
      const preview = computeRegionStates(
        [],
        [],
        ACTIVITY_PRESETS.creative_writing.mapping,
      );
      expect(preview.mpfc_dmn.currentActivation).toBeGreaterThan(0.9);
      expect(preview.mpfc_dmn.activationPolarity).toBe('positive');
      expect(preview.mpfc_dmn.synapticStrength).toBe(0.15);
    });

    it('tags negative sessions with negative activationPolarity without boosting LTP or Focus Score', () => {
      const now = new Date('2026-12-24T18:00:00.000Z');
      const negSession: ActivitySession = {
        ...makeSession('neg-1', 'Screen Time', 60, 'low', '2026-12-24'),
        timestamp: now.toISOString(),
        polarity: 'negative',
      };

      const states = computeRegionStates([negSession], [negSession], null, {
        now,
      });
      const activeNegRegions = Object.values(states).filter(
        (s) => s.currentActivation > 0,
      );
      expect(activeNegRegions.length).toBeGreaterThan(0);
      for (const regionState of activeNegRegions) {
        expect(regionState.activationPolarity).toBe('negative');
        expect(regionState.synapticStrength).toBe(0.15);
      }

      const pathways = computePathwayStates(states);
      const activePathways = Object.values(pathways).filter((p) => p.active);
      for (const pw of activePathways) {
        expect(pw.polarity).toBe('negative');
      }

      const tel = computeTelemetry([negSession], [negSession], now);
      expect(tel.overallScore).toBe(0);
    });
  });
});
