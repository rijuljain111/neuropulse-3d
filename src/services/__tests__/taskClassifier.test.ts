import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRAIN_REGIONS } from '../../data/brainAtlas';
import { classifyTask, classifyTaskLocal } from '../taskClassifier';
import type { BrainRegionId } from '../../types/neuro';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('taskClassifier', () => {
  describe('built-in presets', () => {
    it.each([
      {
        input: 'Studying',
        expectedDomain: 'analytical',
        expectedRegions: ['dlpfc_left', 'angular_left', 'hippocampus', 'acc'] as BrainRegionId[],
      },
      {
        input: '  playing guitar ',
        expectedDomain: 'musical',
        expectedRegions: ['motor_left', 'motor_right', 'cerebellum', 'auditory_right', 'corpus_callosum'] as BrainRegionId[],
      },
      {
        input: 'Exercise',
        expectedDomain: 'physical',
        expectedRegions: ['motor_left', 'motor_right', 'basal_ganglia', 'cerebellum', 'brainstem'] as BrainRegionId[],
      },
      {
        input: 'Creative Writing',
        expectedDomain: 'creative',
        expectedRegions: ['mpfc_dmn', 'pcc_precuneus', 'tpj_right', 'prefrontal_assoc_right'] as BrainRegionId[],
      },
    ])(
      'maps built-in preset "$input" with source "preset"',
      async ({ input, expectedDomain, expectedRegions }) => {
        const local = classifyTaskLocal(input);
        const asyncRes = await classifyTask(input, 'unused-api-key');

        for (const result of [local, asyncRes]) {
          expect(result.source).toBe('preset');
          expect(result.domain).toBe(expectedDomain);
          for (const regionId of expectedRegions) {
            expect(result.regionWeights[regionId]).toBeGreaterThanOrEqual(0.7);
            expect(result.regionRationales[regionId]?.trim().length).toBeGreaterThan(5);
          }
        }
      },
    );
  });

  describe('custom natural-language classification', () => {
    it.each([
      {
        task: 'Debugging TypeScript compilers',
        expectedDomain: 'analytical',
        mustInclude: ['dlpfc_left', 'angular_left', 'acc'] as BrainRegionId[],
      },
      {
        task: 'Mindfulness breathwork meditation',
        expectedDomain: 'mindfulness',
        mustInclude: ['acc', 'mpfc_dmn', 'pcc_precuneus'] as BrainRegionId[],
      },
      {
        task: 'Playing competitive chess',
        expectedDomain: 'visual_spatial',
        mustInclude: ['occipital_bilateral', 'dlpfc_right', 'pcc_precuneus'] as BrainRegionId[],
      },
      {
        task: 'Teaching a design workshop',
        expectedDomain: 'social',
        mustInclude: ['tpj_right', 'broca_left', 'wernicke_left'] as BrainRegionId[],
      },
      {
        task: 'Unknown obscure task',
        expectedDomain: 'mixed',
        mustInclude: ['dlpfc_left', 'acc', 'hippocampus'] as BrainRegionId[],
      },
    ])(
      'classifies "$task" locally into domain "$expectedDomain"',
      async ({ task, expectedDomain, mustInclude }) => {
        const res = await classifyTask(task);
        expect(res.source).toBe('local-classifier');
        expect(res.domain).toBe(expectedDomain);

        for (const id of mustInclude) {
          expect(res.regionWeights[id]).toBeGreaterThanOrEqual(0.2);
          expect(res.regionWeights[id]).toBeLessThanOrEqual(1.0);
          expect(res.regionRationales[id]?.trim().length).toBeGreaterThan(5);
        }

        for (const [id, weight] of Object.entries(res.regionWeights)) {
          expect(BRAIN_REGIONS[id as BrainRegionId]).toBeDefined();
          expect(weight).toBeGreaterThanOrEqual(0.2);
          expect(weight).toBeLessThanOrEqual(1.0);
        }
      },
    );

    it('does not false-match short keyword prefix "ready" -> "read" on "Getting ready for sleep", while keeping "Reading a scientific paper" analytical', async () => {
      const sleepPrep = await classifyTask('Getting ready for sleep');
      expect(sleepPrep.source).toBe('local-classifier');
      expect(sleepPrep.domain).not.toBe('analytical');
      expect(sleepPrep.domain).toBe('mixed');

      const readingPaper = await classifyTask('Reading a scientific paper');
      expect(readingPaper.source).toBe('local-classifier');
      expect(readingPaper.domain).toBe('analytical');
      expect(readingPaper.regionWeights.dlpfc_left).toBeGreaterThanOrEqual(0.7);
    });
  });

  describe('Gemini API integration and fallback', () => {
    it('maps valid Gemini JSON response with source "gemini" and clamps/filters regions', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      domain: 'visual_spatial',
                      regionWeights: {
                        occipital_bilateral: 1.4,
                        dlpfc_right: 0.9,
                        cerebellum: 0.05,
                        nonexistent_region: 0.95,
                      },
                      regionRationales: {
                        occipital_bilateral: 'Processes spatial schematics.',
                        dlpfc_right: 'Holds 3D layout in visuospatial working memory.',
                      },
                      summary: 'Gemini spatial engineering mapping.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
      globalThis.fetch = mockFetch as unknown as typeof fetch;

      const result = await classifyTask('Architecting 3D cityscapes', 'test-gemini-key');

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('gemini-2.5-flash:generateContent?key=test-gemini-key');
      expect(init.method).toBe('POST');

      expect(result.source).toBe('gemini');
      expect(result.domain).toBe('visual_spatial');
      expect(result.regionWeights.occipital_bilateral).toBe(1.0);
      expect(result.regionWeights.dlpfc_right).toBe(0.9);
      expect(result.regionWeights.cerebellum).toBe(0.2);
      expect((result.regionWeights as Record<string, number>).nonexistent_region).toBeUndefined();
      expect(result.regionRationales.occipital_bilateral).toBe('Processes spatial schematics.');
      expect(result.regionRationales.cerebellum).toBe(BRAIN_REGIONS.cerebellum.description);
    });

    it.each([
      {
        name: 'network rejection',
        mockImpl: () => Promise.reject(new Error('Network offline')),
      },
      {
        name: 'HTTP 500 error',
        mockImpl: () =>
          Promise.resolve({
            ok: false,
            status: 500,
            json: async () => ({}),
          }),
      },
      {
        name: 'malformed JSON response',
        mockImpl: () =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [{ content: { parts: [{ text: '{not-valid-json' }] } }],
            }),
          }),
      },
      {
        name: 'invalid schema (too few valid regions)',
        mockImpl: () =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          domain: 'analytical',
                          regionWeights: { dlpfc_left: 0.8 },
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          }),
      },
      {
        name: 'request timeout / AbortError',
        mockImpl: () => Promise.reject(new DOMException('Aborted', 'AbortError')),
      },
    ])('falls back cleanly to "local-fallback" on $name without throwing', async ({ mockImpl }) => {
      globalThis.fetch = vi.fn().mockImplementation(mockImpl) as unknown as typeof fetch;

      const result = await classifyTask('Debugging TypeScript compilers', 'test-gemini-key');

      expect(result.source).toBe('local-fallback');
      expect(result.domain).toBe('analytical');
      expect(result.regionWeights.dlpfc_left).toBeGreaterThan(0.5);
    });
  });
});
