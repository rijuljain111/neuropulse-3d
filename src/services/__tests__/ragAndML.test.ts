import { describe, expect, it } from 'vitest';
import { predictGoalCompletion, predictHabitOutcome } from '../habitML';
import { generateNeuroCoachPlan } from '../neuroCoach';
import { buildRagGroundedContext, retrieveNeuroEvidence } from '../neuroRag';
import { computeAccuracyMetrics, computeHabitSummaries, DEFAULT_HABITS } from '../habits';
import { classifyTaskLocal } from '../taskClassifier';
import type { ActivitySession, LearningGoal } from '../../types/neuro';

function makeGoal(partial: Partial<LearningGoal>): LearningGoal {
  return {
    id: 'goal-1',
    title: 'Atomic Habits',
    kind: 'book',
    unit: 'pages',
    targetAmount: 300,
    completedAmount: 0,
    baselineDailyRate: 10,
    logs: [],
    createdAt: '2026-12-24T00:00:00.000Z',
    updatedAt: '2026-12-24T00:00:00.000Z',
    ...partial,
  };
}

describe('RAG neuroscience retrieval', () => {
  it('retrieves Zatorre 2007 for guitar/music queries', () => {
    const hits = retrieveNeuroEvidence({
      query: 'playing guitar rhythm and chords',
      domain: 'musical',
      topK: 2,
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].chunk.doi).toBe('10.1038/nrn2152');
  });

  it('retrieves Bliss & Lomo 1973 for hippocampus LTP queries', () => {
    const hits = retrieveNeuroEvidence({
      query: 'long-term potentiation memory',
      regionId: 'hippocampus',
      topK: 2,
    });
    expect(hits.some((h) => h.chunk.doi === '10.1113/jphysiol.1973.sp010273')).toBe(
      true,
    );
  });

  it('retrieves Erickson 2011 for swimming aerobic memory queries', () => {
    const hits = retrieveNeuroEvidence({
      query: 'swimming aerobic exercise hippocampal BDNF memory',
      domain: 'physical',
      topK: 2,
    });
    expect(hits.some((h) => h.chunk.doi === '10.1073/pnas.1015950108')).toBe(
      true,
    );
    const context = buildRagGroundedContext(hits);
    expect(context).toContain('DOI:');
  });
});

describe('ML goal & habit forecasting', () => {
  it('predicts 30 days remaining for a 300-page book at 10 pages/day baseline', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const pred = predictGoalCompletion(makeGoal({}), ref);
    expect(pred.predictedDaysRemaining).toBe(30);
    expect(pred.modelMode).toBe('baseline');
    expect(pred.predictedFinishDateKey).toBe('2027-01-23');
    expect(pred.faster20DaysSaved).toBeGreaterThan(0);
  });

  it('predicts 20 days remaining for a 600-minute (10 hr) video course at 30 min/day', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const video = makeGoal({
      kind: 'video',
      title: 'Physics Course',
      unit: 'mins',
      targetAmount: 600,
      completedAmount: 0,
      baselineDailyRate: 30,
    });
    const pred = predictGoalCompletion(video, ref);
    expect(pred.predictedDaysRemaining).toBe(20);
    expect(pred.predictedFinishDateKey).toBe('2027-01-13');
  });

  it('fits OLS regression over multi-day logs and detects acceleration', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const goal = makeGoal({
      targetAmount: 300,
      completedAmount: 60,
      baselineDailyRate: 10,
      logs: [
        { dateKey: '2026-12-21', amount: 10 },
        { dateKey: '2026-12-22', amount: 12 },
        { dateKey: '2026-12-23', amount: 18 },
        { dateKey: '2026-12-24', amount: 20 },
      ],
    });
    const pred = predictGoalCompletion(goal, ref);
    expect(pred.modelMode).toBe('ols-regression');
    expect(pred.trendLabel).toBe('accelerating');
    expect(pred.rSquared).toBeGreaterThan(0.8);
    expect(pred.learnedDailyRate).toBeGreaterThan(12);
    expect(pred.predictedDaysRemaining).toBeLessThan(24);
  });

  it('handles completed goals cleanly', () => {
    const pred = predictGoalCompletion(
      makeGoal({ targetAmount: 100, completedAmount: 100 }),
    );
    expect(pred.remaining).toBe(0);
    expect(pred.predictedDaysRemaining).toBe(0);
    expect(pred.predictedFinishLabel).toBe('Completed!');
  });

  it('forecasts 30-day and 90-day outcomes for guitar practiced 4 days/week', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const sessions: ActivitySession[] = [
      '2026-12-24',
      '2026-12-22',
      '2026-12-20',
      '2026-12-18',
    ].map((dateKey, idx) => ({
      id: `g-${idx}`,
      taskName: 'Playing Guitar',
      durationMinutes: 45,
      intensity: 'deep_flow',
      timestamp: `${dateKey}T10:00:00.000Z`,
      dateKey,
      mapping: classifyTaskLocal('Playing Guitar'),
    }));
    const summary = computeHabitSummaries(DEFAULT_HABITS, sessions, ref).find(
      (s) => s.habit.slug === 'playing-guitar',
    )!;
    const forecast = predictHabitOutcome(summary);
    expect(forecast.weeklyFrequency).toBe(4);
    expect(forecast.avgMinutesPerSession).toBe(45);
    expect(forecast.projectedHours30d).toBeGreaterThan(10);
    expect(forecast.projectedHours90d).toBeGreaterThan(30);
    expect(forecast.outcomeForecast).toContain('auditory-motor');
  });

  it('produces an agentic coach recovery plan when screen time exceeds positive time', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const sessions: ActivitySession[] = [
      {
        id: 's1',
        taskName: 'Studying',
        durationMinutes: 30,
        intensity: 'deep_flow',
        timestamp: ref.toISOString(),
        dateKey: '2026-12-24',
        polarity: 'positive',
        mapping: classifyTaskLocal('Studying'),
      },
      {
        id: 'n1',
        taskName: 'Screen Time',
        durationMinutes: 90,
        intensity: 'low',
        timestamp: ref.toISOString(),
        dateKey: '2026-12-24',
        polarity: 'negative',
        mapping: classifyTaskLocal('Screen Time'),
      },
    ];
    const accuracy = computeAccuracyMetrics(DEFAULT_HABITS, sessions, ref);
    const habitSummaries = computeHabitSummaries(DEFAULT_HABITS, sessions, ref);
    const plan = generateNeuroCoachPlan({
      accuracy,
      telemetry: {
        overallScore: 30,
        scoreBreakdown: { volumeScore: 10, diversityScore: 10, consistencyScore: 10 },
        hemisphereBalance: { leftPct: 74, rightPct: 26 },
        activeBrodmannAreas: ['BA 9', 'BA 46'],
        dominantNetwork: 'Central Executive (CEN)',
        totalMinutes: 30,
        deepFlowMinutes: 30,
        sparkline: [],
      },
      habitSummaries,
      goals: [],
      now: ref,
    });

    expect(plan.headline.toLowerCase()).toContain('positive');
    expect(plan.recommendedActions.length).toBeGreaterThanOrEqual(2);
    expect(plan.reasoningSteps.length).toBeGreaterThanOrEqual(2);
  });
});
