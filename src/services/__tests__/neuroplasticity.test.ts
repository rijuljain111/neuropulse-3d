import { beforeEach, describe, expect, it } from 'vitest';
import { ACTIVITY_PRESETS, BRAIN_REGION_LIST } from '../../data/brainAtlas';
import type { ActivitySession } from '../../types/neuro';
import {
  STORAGE_KEY,
  clearNeuroStore,
  computePathwayStates,
  computeRegionStates,
  computeTelemetry,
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
    it('seeds Studying (60m) and Playing Guitar (30m) on first launch', () => {
      const store = loadNeuroStore();
      expect(store.version).toBe(1);
      expect(store.seeded).toBe(true);
      expect(store.sessions).toHaveLength(2);
      expect(store.sessions[0].taskName).toBe('Studying');
      expect(store.sessions[0].durationMinutes).toBe(60);
      expect(store.sessions[0].intensity).toBe('deep_flow');
      expect(store.sessions[1].taskName).toBe('Playing Guitar');
      expect(store.sessions[1].durationMinutes).toBe(30);
      expect(store.sessions[1].intensity).toBe('deep_flow');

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
      expect(recovered.sessions).toHaveLength(2);
      expect(recovered.sessions[0].taskName).toBe('Studying');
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

      const flowInspected = computeRegionStates(
        [makeSession('f1', 'Studying', 30, 'deep_flow', today)],
        [makeSession('f1', 'Studying', 30, 'deep_flow', today)],
      );
      const pathways = computePathwayStates(flowInspected);
      expect(pathways.slf_left.active).toBe(true);
      expect(pathways.slf_left.strength).toBeGreaterThan(0.15);
      expect(pathways.slf_left.strength).toBeLessThanOrEqual(2.5);
      expect(pathways.corticospinal_right.active).toBe(false);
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
      const store = loadNeuroStore();
      const [studying, guitar] = store.sessions;

      const studyingTel = computeTelemetry(store.sessions, [studying]);
      const guitarTel = computeTelemetry(store.sessions, [guitar]);

      expect(studyingTel.hemisphereBalance.leftPct).toBeGreaterThan(
        guitarTel.hemisphereBalance.leftPct,
      );
      expect(studyingTel.dominantNetwork).toBe('Central Executive (CEN)');
      expect(guitarTel.dominantNetwork).toBe('Sensorimotor');

      const studyingRegions = computeRegionStates(store.sessions, [studying]);
      const combinedRegions = computeRegionStates(store.sessions, store.sessions);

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
      expect(preview.mpfc_dmn.synapticStrength).toBe(0.15);
    });
  });
});
