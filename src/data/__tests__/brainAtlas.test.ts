import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_PRESETS,
  BRAIN_REGION_LIST,
  BRAIN_REGIONS,
  CAMERA_PRESETS,
  NEURAL_PATHWAYS,
} from '../brainAtlas';
import type { BrainRegionId, CameraPreset } from '../../types/neuro';

const EXPECTED_REGION_IDS: BrainRegionId[] = [
  'dlpfc_left',
  'dlpfc_right',
  'broca_left',
  'prefrontal_assoc_right',
  'mpfc_dmn',
  'acc',
  'motor_left',
  'motor_right',
  'somatosensory_left',
  'somatosensory_right',
  'angular_left',
  'tpj_right',
  'pcc_precuneus',
  'wernicke_left',
  'auditory_right',
  'occipital_bilateral',
  'hippocampus',
  'amygdala',
  'basal_ganglia',
  'nucleus_accumbens',
  'thalamus',
  'cerebellum',
  'brainstem',
  'corpus_callosum',
];

const VALID_COLORS = new Set(['#00f0ff', '#a855f7', '#fbbf24']);
const VALID_NETWORKS = new Set([
  'Central Executive (CEN)',
  'Default Mode (DMN)',
  'Salience',
  'Sensorimotor',
  'Auditory / Language',
  'Limbic / Reward',
  'Visual',
]);

function isWithinBrainBounds([x, y, z]: [number, number, number]): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(z) &&
    x >= -1.2 &&
    x <= 1.2 &&
    y >= -1.0 &&
    y <= 1.3 &&
    z >= -1.65 &&
    z <= 1.25
  );
}

describe('brainAtlas', () => {
  it('defines all 24 BrainRegionIds consistently across BRAIN_REGIONS and BRAIN_REGION_LIST', () => {
    const keys = Object.keys(BRAIN_REGIONS) as BrainRegionId[];
    expect(keys).toHaveLength(24);
    expect(BRAIN_REGION_LIST).toHaveLength(24);

    for (const id of EXPECTED_REGION_IDS) {
      expect(BRAIN_REGIONS[id]).toBeDefined();
      expect(BRAIN_REGIONS[id].id).toBe(id);
    }

    const listIds = new Set(BRAIN_REGION_LIST.map((r) => r.id));
    expect(listIds.size).toBe(24);
  });

  it('gives every region valid Allen structure, HCP network, Brodmann areas, and MNI-transformed coordinates', () => {
    for (const region of BRAIN_REGION_LIST) {
      expect(region.name.trim().length).toBeGreaterThan(2);
      expect(region.shortName.trim().length).toBeGreaterThan(1);
      expect(region.allenStructure.trim().length).toBeGreaterThan(3);
      expect(region.description.trim().length).toBeGreaterThan(10);
      expect(VALID_NETWORKS.has(region.network)).toBe(true);
      expect(VALID_COLORS.has(region.color)).toBe(true);
      expect(['left', 'right', 'bilateral']).toContain(region.hemisphere);
      expect(isWithinBrainBounds(region.position)).toBe(true);

      if (!region.isSubcortical) {
        expect(region.brodmannAreas.length).toBeGreaterThan(0);
      }
      for (const ba of region.brodmannAreas) {
        expect(ba).toMatch(/^BA \d+$/);
      }
    }
  });

  it('ensures every NeuralPathway references valid distinct regions and bounded interior waypoints', () => {
    expect(NEURAL_PATHWAYS.length).toBeGreaterThanOrEqual(20);
    const pathwayIds = new Set<string>();

    for (const pathway of NEURAL_PATHWAYS) {
      expect(pathwayIds.has(pathway.id)).toBe(false);
      pathwayIds.add(pathway.id);

      expect(BRAIN_REGIONS[pathway.from]).toBeDefined();
      expect(BRAIN_REGIONS[pathway.to]).toBeDefined();
      expect(pathway.from).not.toBe(pathway.to);
      expect(VALID_COLORS.has(pathway.color)).toBe(true);
      expect(pathway.name.trim().length).toBeGreaterThan(2);
      expect(pathway.tractAnatomy.trim().length).toBeGreaterThan(5);
      expect(pathway.waypoints.length).toBeGreaterThanOrEqual(1);

      for (const wp of pathway.waypoints) {
        expect(isWithinBrainBounds(wp)).toBe(true);
      }
    }
  });

  it('defines all 6 well-formed CAMERA_PRESETS', () => {
    const expectedPresets: CameraPreset[] = [
      'connectome',
      'frontal',
      'temporal',
      'parietal',
      'occipital',
      'cerebellum',
    ];
    expect(Object.keys(CAMERA_PRESETS).sort()).toEqual([...expectedPresets].sort());

    for (const key of expectedPresets) {
      const preset = CAMERA_PRESETS[key];
      expect(preset.label.trim().length).toBeGreaterThan(0);
      expect(preset.position).toHaveLength(3);
      expect(preset.target).toHaveLength(3);
      preset.position.forEach((v) => expect(Number.isFinite(v)).toBe(true));
      preset.target.forEach((v) => expect(Number.isFinite(v)).toBe(true));
      const dist = Math.hypot(
        preset.position[0] - preset.target[0],
        preset.position[1] - preset.target[1],
        preset.position[2] - preset.target[2],
      );
      expect(dist).toBeGreaterThan(1.0);
    }
  });

  it('defines all 4 ACTIVITY_PRESETS with valid region weights and rationales', () => {
    expect(Object.keys(ACTIVITY_PRESETS).sort()).toEqual([
      'creative_writing',
      'exercise',
      'playing_guitar',
      'studying',
    ]);

    for (const preset of Object.values(ACTIVITY_PRESETS)) {
      expect(preset.label.trim().length).toBeGreaterThan(0);
      expect(preset.defaultMinutes).toBeGreaterThan(0);
      expect(['low', 'deep_flow']).toContain(preset.defaultIntensity);
      expect(preset.mapping.source).toBe('preset');
      expect(preset.mapping.summary.trim().length).toBeGreaterThan(10);

      const entries = Object.entries(preset.mapping.regionWeights) as [
        BrainRegionId,
        number,
      ][];
      expect(entries.length).toBeGreaterThanOrEqual(5);

      for (const [regionId, weight] of entries) {
        expect(BRAIN_REGIONS[regionId]).toBeDefined();
        expect(weight).toBeGreaterThanOrEqual(0.2);
        expect(weight).toBeLessThanOrEqual(1.0);
        expect(preset.mapping.regionRationales[regionId]?.trim().length).toBeGreaterThan(
          5,
        );
      }
    }
  });
});
