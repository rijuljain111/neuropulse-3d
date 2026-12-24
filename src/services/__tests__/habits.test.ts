import { describe, expect, it } from 'vitest';
import { classifyTaskLocal } from '../taskClassifier';
import {
  computeAccuracyMetrics,
  computeHabitStreak,
  computeHabitSummaries,
  computePolarityDailyAverages,
  DEFAULT_HABITS,
  doesSessionMatchHabit,
  getLast7DateKeys,
} from '../habits';
import type { ActivitySession } from '../../types/neuro';

function makeSession(
  id: string,
  taskName: string,
  dateKey: string,
  durationMinutes: number,
  habitId?: string | null,
): ActivitySession {
  return {
    id,
    taskName,
    durationMinutes,
    intensity: 'deep_flow',
    timestamp: `${dateKey}T10:00:00.000Z`,
    dateKey,
    habitId,
    mapping: classifyTaskLocal(taskName),
  };
}

describe('habits service', () => {
  it('includes all five positive habits plus negative Screen Time by default', () => {
    const names = DEFAULT_HABITS.map((h) => h.name);
    expect(names).toEqual([
      'Studying',
      'Exercising',
      'Playing Guitar',
      'Swimming',
      'Playing Table Tennis',
      'Screen Time',
    ]);
    expect(DEFAULT_HABITS.find((h) => h.slug === 'screen-time')?.polarity).toBe(
      'negative',
    );
  });

  it('classifies swimming, exercising, and playing table tennis into physical network', () => {
    expect(classifyTaskLocal('Swimming').domain).toBe('physical');
    expect(classifyTaskLocal('Exercising').domain).toBe('physical');
    expect(classifyTaskLocal('Playing Table Tennis').domain).toBe('physical');
  });

  it('matches sessions by habitId or case-insensitive name', () => {
    const swimHabit = DEFAULT_HABITS.find((h) => h.slug === 'swimming')!;
    const exHabit = DEFAULT_HABITS.find((h) => h.slug === 'exercising')!;

    expect(
      doesSessionMatchHabit(
        makeSession('1', 'Morning pool laps', '2026-12-24', 40, swimHabit.id),
        swimHabit,
      ),
    ).toBe(true);
    expect(
      doesSessionMatchHabit(
        makeSession('2', 'Exercise', '2026-12-24', 30),
        exHabit,
      ),
    ).toBe(true);
    expect(
      doesSessionMatchHabit(
        makeSession('3', 'Studying', '2026-12-24', 60),
        swimHabit,
      ),
    ).toBe(false);
  });

  it('computes active streak across consecutive days including yesterday grace', () => {
    const ref = new Date('2026-12-24T12:00:00');
    expect(
      computeHabitStreak(new Set(['2026-12-24', '2026-12-23', '2026-12-22']), ref),
    ).toBe(3);
    expect(
      computeHabitStreak(new Set(['2026-12-23', '2026-12-22']), ref),
    ).toBe(2);
    expect(computeHabitStreak(new Set(['2026-12-21']), ref)).toBe(0);
  });

  it('builds 7-day habit summaries with today totals and weekly counts', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const days = getLast7DateKeys(ref);
    expect(days).toHaveLength(7);
    expect(days[6].dateKey).toBe('2026-12-24');

    const sessions = [
      makeSession('a', 'Swimming', '2026-12-24', 30),
      makeSession('b', 'Swimming', '2026-12-24', 15),
      makeSession('c', 'Swimming', '2026-12-23', 45),
      makeSession('d', 'Playing Table Tennis', '2026-12-24', 50),
    ];

    const summaries = computeHabitSummaries(DEFAULT_HABITS, sessions, ref);
    const swim = summaries.find((s) => s.habit.slug === 'swimming')!;
    const tt = summaries.find((s) => s.habit.slug === 'playing-table-tennis')!;

    expect(swim.completedToday).toBe(true);
    expect(swim.todayMinutes).toBe(45);
    expect(swim.totalMinutes).toBe(90);
    expect(swim.currentStreak).toBe(2);
    expect(swim.daysThisWeek).toBe(2);
    expect(tt.completedToday).toBe(true);
    expect(tt.todayMinutes).toBe(50);
  });

  it('calculates net positive minus negative screen-time score and accuracy metrics', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const sessions: ActivitySession[] = [
      { ...makeSession('p1', 'Studying', '2026-12-24', 60), polarity: 'positive' },
      { ...makeSession('p2', 'Swimming', '2026-12-24', 30), polarity: 'positive' },
      { ...makeSession('n1', 'Screen Time', '2026-12-24', 45), polarity: 'negative' },
    ];

    const metrics = computeAccuracyMetrics(DEFAULT_HABITS, sessions, ref);
    expect(metrics.todayPositiveMinutes).toBe(90);
    expect(metrics.todayNegativeMinutes).toBe(45);
    expect(metrics.todayNetMinutes).toBe(45);
    expect(metrics.todayPositiveDone).toBe(2);
    expect(metrics.todayPositiveTarget).toBe(5);
    expect(metrics.todayAccuracyPct).toBeGreaterThan(0);
    expect(metrics.todayAccuracyPct).toBeLessThanOrEqual(100);
    expect(metrics.dailySeries).toHaveLength(7);
  });

  it('computes 7-day daily averages and per-habit breakdowns for positive and negative habits', () => {
    const ref = new Date('2026-12-24T12:00:00');
    const sessions: ActivitySession[] = [
      { ...makeSession('p1', 'Studying', '2026-12-24', 70), polarity: 'positive' },
      { ...makeSession('p2', 'Swimming', '2026-12-22', 70), polarity: 'positive' },
      { ...makeSession('n1', 'Screen Time', '2026-12-24', 42), polarity: 'negative' },
      { ...makeSession('n2', 'Screen Time', '2026-12-23', 28), polarity: 'negative' },
    ];

    const posAvg = computePolarityDailyAverages(DEFAULT_HABITS, sessions, 'positive', ref);
    const negAvg = computePolarityDailyAverages(DEFAULT_HABITS, sessions, 'negative', ref);

    expect(posAvg.total7dMinutes).toBe(140);
    expect(posAvg.dailyAvg7d).toBe(20);
    expect(posAvg.activeDays).toBe(2);
    expect(posAvg.activeDayAvg).toBe(70);
    expect(posAvg.habits[0].dailyAvgMinutes).toBe(10);

    expect(negAvg.total7dMinutes).toBe(70);
    expect(negAvg.dailyAvg7d).toBe(10);
    expect(negAvg.activeDays).toBe(2);
    expect(negAvg.activeDayAvg).toBe(35);
    expect(negAvg.habits[0].name).toBe('Screen Time');
    expect(negAvg.habits[0].dailyAvgMinutes).toBe(10);
  });
});
