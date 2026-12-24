import { formatLocalDateKey } from './neuroplasticity';
import type {
  AccuracyMetrics,
  ActivitySession,
  DailyBalancePoint,
  HabitDayStatus,
  HabitDefinition,
  HabitPolarity,
  HabitSummary,
  PolarityDailyAverageSummary,
} from '../types/neuro';

export const DEFAULT_HABITS: HabitDefinition[] = [
  {
    id: 'local-habit-studying',
    slug: 'studying',
    name: 'Studying',
    defaultDurationMinutes: 60,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 7,
    color: '#34d399',
    sortOrder: 1,
    polarity: 'positive',
  },
  {
    id: 'local-habit-exercising',
    slug: 'exercising',
    name: 'Exercising',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 6,
    color: '#34d399',
    sortOrder: 2,
    polarity: 'positive',
  },
  {
    id: 'local-habit-guitar',
    slug: 'playing-guitar',
    name: 'Playing Guitar',
    defaultDurationMinutes: 30,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 6,
    color: '#34d399',
    sortOrder: 3,
    polarity: 'positive',
  },
  {
    id: 'local-habit-swimming',
    slug: 'swimming',
    name: 'Swimming',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 5,
    color: '#34d399',
    sortOrder: 4,
    polarity: 'positive',
  },
  {
    id: 'local-habit-table-tennis',
    slug: 'playing-table-tennis',
    name: 'Playing Table Tennis',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 5,
    color: '#34d399',
    sortOrder: 5,
    polarity: 'positive',
  },
  {
    id: 'local-habit-screen-time',
    slug: 'screen-time',
    name: 'Screen Time',
    defaultDurationMinutes: 60,
    defaultIntensity: 'low',
    targetDaysPerWeek: 7,
    color: '#f43f5e',
    sortOrder: 6,
    polarity: 'negative',
  },
];

export function slugifyHabitName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getLast7DateKeys(
  referenceDate: Date = new Date(),
): Array<{ dateKey: string; label: string }> {
  const days: Array<{ dateKey: string; label: string }> = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(referenceDate);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - offset);
    days.push({
      dateKey: formatLocalDateKey(d),
      label: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
    });
  }
  return days;
}

export function doesSessionMatchHabit(
  session: ActivitySession,
  habit: HabitDefinition,
): boolean {
  if (session.habitId && session.habitId === habit.id) {
    return true;
  }
  const taskNorm = session.taskName.trim().toLowerCase();
  const habitNorm = habit.name.trim().toLowerCase();
  if (!taskNorm || !habitNorm) return false;
  if (taskNorm === habitNorm) return true;
  if (taskNorm.includes(habitNorm)) return true;
  if (habit.slug === 'exercising' && taskNorm === 'exercise') return true;
  return false;
}

export function computeHabitStreak(
  completedDateKeys: Set<string>,
  referenceDate: Date = new Date(),
): number {
  const cursor = new Date(referenceDate);
  cursor.setHours(12, 0, 0, 0);

  const todayKey = formatLocalDateKey(cursor);
  if (!completedDateKeys.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!completedDateKeys.has(formatLocalDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    const key = formatLocalDateKey(cursor);
    if (!completedDateKeys.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeHabitSummaries(
  habits: HabitDefinition[],
  sessions: ActivitySession[],
  referenceDate: Date = new Date(),
): HabitSummary[] {
  const todayKey = formatLocalDateKey(referenceDate);
  const windowDays = getLast7DateKeys(referenceDate);

  return habits.map((habit) => {
    const matched = sessions.filter((s) => doesSessionMatchHabit(s, habit));
    const minutesByDate = new Map<string, number>();
    const completedDateKeys = new Set<string>();
    let totalMinutes = 0;

    for (const s of matched) {
      totalMinutes += s.durationMinutes;
      completedDateKeys.add(s.dateKey);
      minutesByDate.set(
        s.dateKey,
        (minutesByDate.get(s.dateKey) ?? 0) + s.durationMinutes,
      );
    }

    const last7Days: HabitDayStatus[] = windowDays.map(({ dateKey, label }) => {
      const minutes = minutesByDate.get(dateKey) ?? 0;
      return {
        dateKey,
        label,
        completed: minutes > 0,
        minutes,
      };
    });

    const todayMinutes = minutesByDate.get(todayKey) ?? 0;
    const daysThisWeek = last7Days.filter((d) => d.completed).length;

    return {
      habit,
      completedToday: todayMinutes > 0,
      todayMinutes,
      totalMinutes,
      totalSessions: matched.length,
      currentStreak: computeHabitStreak(completedDateKeys, referenceDate),
      daysThisWeek,
      last7Days,
    };
  });
}

/**
 * Computes positive vs negative (e.g. Screen Time) daily balance & habit accuracy
 * over the trailing 7 days.
 */
export function computeAccuracyMetrics(
  habits: HabitDefinition[],
  sessions: ActivitySession[],
  referenceDate: Date = new Date(),
): AccuracyMetrics {
  const positiveHabits = habits.filter((h) => h.polarity !== 'negative');
  const todayKey = formatLocalDateKey(referenceDate);
  const windowDays = getLast7DateKeys(referenceDate);

  const dailySeries: DailyBalancePoint[] = windowDays.map(({ dateKey, label }) => {
    const daySessions = sessions.filter((s) => s.dateKey === dateKey);
    const positiveMinutes = daySessions
      .filter((s) => s.polarity !== 'negative')
      .reduce((acc, s) => acc + Math.max(0, s.durationMinutes), 0);
    const negativeMinutes = daySessions
      .filter((s) => s.polarity === 'negative')
      .reduce((acc, s) => acc + Math.max(0, s.durationMinutes), 0);
    const netMinutes = positiveMinutes - negativeMinutes;

    const completedPosHabits = positiveHabits.filter((h) =>
      daySessions.some((s) => s.polarity !== 'negative' && doesSessionMatchHabit(s, h)),
    ).length;

    const habitRatio =
      positiveHabits.length > 0 ? completedPosHabits / positiveHabits.length : 0;
    const timeTotal = positiveMinutes + negativeMinutes;
    const timeRatio = timeTotal > 0 ? positiveMinutes / timeTotal : 0;
    const accuracyPct =
      positiveHabits.length === 0 && timeTotal === 0
        ? 0
        : Math.round((0.55 * habitRatio + 0.45 * timeRatio) * 100);

    return {
      dateKey,
      label,
      positiveMinutes,
      negativeMinutes,
      netMinutes,
      accuracyPct,
    };
  });

  const todayPoint = dailySeries.find((d) => d.dateKey === todayKey) ?? {
    positiveMinutes: 0,
    negativeMinutes: 0,
    netMinutes: 0,
    accuracyPct: 0,
  };
  const todayPositiveDone = positiveHabits.filter((h) =>
    sessions.some(
      (s) =>
        s.dateKey === todayKey &&
        s.polarity !== 'negative' &&
        doesSessionMatchHabit(s, h),
    ),
  ).length;

  const weeklyPositiveMinutes = dailySeries.reduce(
    (sum, d) => sum + d.positiveMinutes,
    0,
  );
  const weeklyNegativeMinutes = dailySeries.reduce(
    (sum, d) => sum + d.negativeMinutes,
    0,
  );
  const weeklyNetMinutes = weeklyPositiveMinutes - weeklyNegativeMinutes;
  const activeDays = dailySeries.filter(
    (d) => d.positiveMinutes > 0 || d.negativeMinutes > 0,
  );
  const weeklyAccuracyPct =
    activeDays.length > 0
      ? Math.round(
          activeDays.reduce((sum, d) => sum + d.accuracyPct, 0) /
            activeDays.length,
        )
      : 0;

  return {
    todayPositiveMinutes: todayPoint.positiveMinutes,
    todayNegativeMinutes: todayPoint.negativeMinutes,
    todayNetMinutes: todayPoint.netMinutes,
    todayPositiveDone,
    todayPositiveTarget: positiveHabits.length,
    todayAccuracyPct: todayPoint.accuracyPct,
    weeklyPositiveMinutes,
    weeklyNegativeMinutes,
    weeklyNetMinutes,
    weeklyAccuracyPct,
    dailySeries,
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Computes trailing 7-day daily averages (total / 7 and active-day average)
 * for both positive and negative activities, including per-habit breakdowns.
 */
export function computePolarityDailyAverages(
  habits: HabitDefinition[],
  sessions: ActivitySession[],
  polarity: HabitPolarity,
  referenceDate: Date = new Date(),
): PolarityDailyAverageSummary {
  const windowDays = getLast7DateKeys(referenceDate);
  const filteredSessions = sessions.filter((s) =>
    polarity === 'negative' ? s.polarity === 'negative' : s.polarity !== 'negative',
  );

  const dailyPoints = windowDays.map(({ dateKey, label }) => {
    const minutes = filteredSessions
      .filter((s) => s.dateKey === dateKey)
      .reduce((sum, s) => sum + Math.max(0, s.durationMinutes), 0);
    return { dateKey, label, minutes };
  });

  const total7dMinutes = dailyPoints.reduce((sum, d) => sum + d.minutes, 0);
  const activeDays = dailyPoints.filter((d) => d.minutes > 0).length;
  const dailyAvg7d = round1(total7dMinutes / 7);
  const activeDayAvg = activeDays > 0 ? round1(total7dMinutes / activeDays) : 0;

  const polarityHabits = habits.filter((h) =>
    polarity === 'negative' ? h.polarity === 'negative' : h.polarity !== 'negative',
  );
  const validDateSet = new Set(windowDays.map((d) => d.dateKey));

  const habitItems = polarityHabits
    .map((habit) => {
      const matched = filteredSessions.filter(
        (s) => validDateSet.has(s.dateKey) && doesSessionMatchHabit(s, habit),
      );
      const total = matched.reduce(
        (sum, s) => sum + Math.max(0, s.durationMinutes),
        0,
      );
      const days = new Set(matched.map((s) => s.dateKey)).size;
      return {
        id: habit.id,
        name: habit.name,
        polarity,
        total7dMinutes: total,
        dailyAvgMinutes: round1(total / 7),
        activeDayAvgMinutes: days > 0 ? round1(total / days) : 0,
        activeDays: days,
      };
    })
    .sort((a, b) => b.dailyAvgMinutes - a.dailyAvgMinutes);

  return {
    polarity,
    total7dMinutes,
    dailyAvg7d,
    activeDayAvg,
    activeDays,
    dailyPoints,
    habits: habitItems,
  };
}
