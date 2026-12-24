import { formatLocalDateKey } from './neuroplasticity';
import type {
  ActivitySession,
  HabitDayStatus,
  HabitDefinition,
  HabitSummary,
} from '../types/neuro';

export const DEFAULT_HABITS: HabitDefinition[] = [
  {
    id: 'local-habit-studying',
    slug: 'studying',
    name: 'Studying',
    defaultDurationMinutes: 60,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 7,
    color: '#00f0ff',
    sortOrder: 1,
  },
  {
    id: 'local-habit-exercising',
    slug: 'exercising',
    name: 'Exercising',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 6,
    color: '#fbbf24',
    sortOrder: 2,
  },
  {
    id: 'local-habit-guitar',
    slug: 'playing-guitar',
    name: 'Playing Guitar',
    defaultDurationMinutes: 30,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 6,
    color: '#a855f7',
    sortOrder: 3,
  },
  {
    id: 'local-habit-swimming',
    slug: 'swimming',
    name: 'Swimming',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 5,
    color: '#00f0ff',
    sortOrder: 4,
  },
  {
    id: 'local-habit-table-tennis',
    slug: 'playing-table-tennis',
    name: 'Playing Table Tennis',
    defaultDurationMinutes: 45,
    defaultIntensity: 'deep_flow',
    targetDaysPerWeek: 5,
    color: '#fbbf24',
    sortOrder: 5,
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
