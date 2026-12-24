import { describe, expect, it } from 'vitest';
import { classifyTaskLocal } from '../taskClassifier';
import {
  computeHabitStreak,
  computeHabitSummaries,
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
  it('includes all five requested daily habits by default', () => {
    const names = DEFAULT_HABITS.map((h) => h.name);
    expect(names).toEqual([
      'Studying',
      'Exercising',
      'Playing Guitar',
      'Swimming',
      'Playing Table Tennis',
    ]);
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
});
