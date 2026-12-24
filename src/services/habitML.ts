import { formatLocalDateKey } from './neuroplasticity';
import type {
  GoalPrediction,
  HabitOutcomePrediction,
  HabitSummary,
  LearningGoal,
} from '../types/neuro';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseDateKeyMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0).getTime();
}

function addDaysToDate(base: Date, days: number): Date {
  const next = new Date(base);
  next.setHours(12, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Aggregates daily logged amounts chronologically, fits EWMA + OLS linear
 * regression over cumulative progress, and forecasts completion date.
 */
export function predictGoalCompletion(
  goal: LearningGoal,
  referenceDate: Date = new Date(),
): GoalPrediction {
  const target = Math.max(0.01, goal.targetAmount);
  const completed = Math.max(0, goal.completedAmount);
  const remaining = Math.max(0, round2(target - completed));
  const percentComplete = Math.min(100, Math.round((completed / target) * 100));
  const baselineRate = Math.max(0.01, goal.baselineDailyRate || 1);

  if (remaining <= 0) {
    return {
      remaining: 0,
      percentComplete: 100,
      learnedDailyRate: round2(baselineRate),
      olsSlope: 0,
      rSquared: 1,
      modelMode: 'baseline',
      trendLabel: 'steady',
      predictedDaysRemaining: 0,
      predictedFinishDateKey: formatLocalDateKey(referenceDate),
      predictedFinishLabel: 'Completed!',
      faster20DaysSaved: 0,
      confidencePct: 100,
      expectedOutcomeNote: `Target reached (${completed}/${target} ${goal.unit}).`,
    };
  }

  // Group logs by calendar date.
  const dailyTotals = new Map<string, number>();
  for (const log of goal.logs) {
    if (!Number.isFinite(log.amount) || log.amount <= 0) continue;
    dailyTotals.set(log.dateKey, (dailyTotals.get(log.dateKey) ?? 0) + log.amount);
  }

  const sortedDates = Array.from(dailyTotals.keys()).sort();
  let learnedDailyRate = baselineRate;
  let olsSlope = baselineRate;
  let rSquared = 0;
  let modelMode: GoalPrediction['modelMode'] = 'baseline';
  let trendLabel: GoalPrediction['trendLabel'] = 'steady';
  let confidencePct = 35;

  if (sortedDates.length === 1) {
    const onlyAmount = dailyTotals.get(sortedDates[0]) ?? baselineRate;
    learnedDailyRate = 0.6 * onlyAmount + 0.4 * baselineRate;
    olsSlope = learnedDailyRate;
    rSquared = 0.5;
    modelMode = 'ewma-blend';
    confidencePct = 52;
  } else if (sortedDates.length >= 2) {
    const startMs = parseDateKeyMs(sortedDates[0]);
    const endMs = Math.max(
      parseDateKeyMs(sortedDates[sortedDates.length - 1]),
      parseDateKeyMs(formatLocalDateKey(referenceDate)),
    );
    const totalSpanDays = Math.max(
      1,
      Math.round((endMs - startMs) / 86_400_000) + 1,
    );

    // Build dense daily series & cumulative curve for OLS regression.
    const xs: number[] = [];
    const ysCum: number[] = [];
    let cum = 0;
    let ewma = dailyTotals.get(sortedDates[0]) ?? baselineRate;
    const alpha = 0.35;

    for (let i = 0; i < totalSpanDays; i += 1) {
      const d = addDaysToDate(new Date(startMs), i);
      const key = formatLocalDateKey(d);
      const amt = dailyTotals.get(key) ?? 0;
      cum += amt;
      xs.push(i);
      ysCum.push(cum);
      if (i > 0) {
        ewma = alpha * amt + (1 - alpha) * ewma;
      }
    }

    const n = xs.length;
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ysCum.reduce((a, b) => a + b, 0) / n;
    let sXX = 0;
    let sXY = 0;
    for (let i = 0; i < n; i += 1) {
      const dx = xs[i] - meanX;
      sXX += dx * dx;
      sXY += dx * (ysCum[i] - meanY);
    }

    olsSlope = sXX > 0 ? Math.max(0, sXY / sXX) : baselineRate;
    const intercept = meanY - olsSlope * meanX;
    let ssRes = 0;
    let ssTot = 0;
    for (let i = 0; i < n; i += 1) {
      const pred = intercept + olsSlope * xs[i];
      ssRes += (ysCum[i] - pred) ** 2;
      ssTot += (ysCum[i] - meanY) ** 2;
    }
    rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0.5;

    // Blend OLS slope with recent EWMA pace and a tiny prior on baseline so
    // inactive single-gap days do not collapse the forecast to infinity.
    const rawRate = 0.55 * olsSlope + 0.45 * Math.max(ewma, 0);
    learnedDailyRate = Math.max(0.05, rawRate > 0.05 ? rawRate : baselineRate * 0.5);
    modelMode = 'ols-regression';

    // Trend comparing recent half vs earlier half of observed logs.
    const mid = Math.floor(sortedDates.length / 2);
    const earlyAvg =
      sortedDates
        .slice(0, mid)
        .reduce((s, k) => s + (dailyTotals.get(k) ?? 0), 0) / Math.max(1, mid);
    const lateAvg =
      sortedDates
        .slice(mid)
        .reduce((s, k) => s + (dailyTotals.get(k) ?? 0), 0) /
      Math.max(1, sortedDates.length - mid);

    if (lateAvg > earlyAvg * 1.12) {
      trendLabel = 'accelerating';
    } else if (lateAvg < earlyAvg * 0.85) {
      trendLabel = 'slowing';
    } else {
      trendLabel = 'steady';
    }

    confidencePct = Math.round(
      Math.min(96, 42 + sortedDates.length * 6 + rSquared * 22),
    );
  }

  const predictedDaysRemaining = Math.max(
    1,
    Math.ceil(remaining / Math.max(0.05, learnedDailyRate)),
  );
  const fasterDays = Math.max(
    1,
    Math.ceil(remaining / Math.max(0.05, learnedDailyRate * 1.2)),
  );
  const faster20DaysSaved = Math.max(0, predictedDaysRemaining - fasterDays);
  const finishDate = addDaysToDate(referenceDate, predictedDaysRemaining);
  const predictedFinishDateKey = formatLocalDateKey(finishDate);
  const predictedFinishLabel = formatShortDate(finishDate);

  const unitLabel = goal.unit.trim() || 'units';
  const expectedOutcomeNote =
    modelMode === 'baseline'
      ? `Using baseline ${round2(learnedDailyRate)} ${unitLabel}/day — log progress to train your pace.`
      : `Learned pace ${round2(learnedDailyRate)} ${unitLabel}/day (${modelMode === 'ols-regression' ? `R²=${rSquared.toFixed(2)}` : 'initial EWMA'}) · ${trendLabel}.`;

  return {
    remaining,
    percentComplete,
    learnedDailyRate: round2(learnedDailyRate),
    olsSlope: round2(olsSlope),
    rSquared: round2(rSquared),
    modelMode,
    trendLabel,
    predictedDaysRemaining,
    predictedFinishDateKey,
    predictedFinishLabel,
    faster20DaysSaved,
    confidencePct,
    expectedOutcomeNote,
  };
}

/**
 * Forecasts 30-day and 90-day outcomes for a tracked habit based on observed
 * weekly frequency, average duration, and recent 7-day momentum.
 */
export function predictHabitOutcome(
  summary: HabitSummary,
): HabitOutcomePrediction {
  const { habit, daysThisWeek, totalMinutes, totalSessions, last7Days } = summary;
  const avgMinutesPerSession =
    totalSessions > 0
      ? Math.round(totalMinutes / totalSessions)
      : habit.defaultDurationMinutes;

  // Weekly cadence falls back gently toward target cadence when zero sessions logged.
  const observedRate =
    daysThisWeek > 0 ? daysThisWeek : Math.max(1, Math.round(habit.targetDaysPerWeek * 0.5));
  const weeklyFrequency = round2(
    daysThisWeek > 0 ? daysThisWeek : observedRate,
  );

  // Compare last 3 days vs prior 4 days for momentum trend.
  const earlierMins = last7Days.slice(0, 4).reduce((s, d) => s + d.minutes, 0) / 4;
  const recentMins = last7Days.slice(4).reduce((s, d) => s + d.minutes, 0) / 3;
  let trendLabel: HabitOutcomePrediction['trendLabel'] = 'steady';
  if (recentMins > earlierMins * 1.2 && recentMins > 0) {
    trendLabel = 'accelerating';
  } else if (earlierMins > 0 && recentMins < earlierMins * 0.7) {
    trendLabel = 'slowing';
  }

  const projectedSessions30d = Math.round((weeklyFrequency / 7) * 30);
  const projectedHours30d = round2(
    (projectedSessions30d * avgMinutesPerSession) / 60,
  );
  const projectedHours90d = round2(projectedHours30d * 3);

  let masteryStage: HabitOutcomePrediction['masteryStage'] = 'Initiation';
  const totalHoursProjected = totalMinutes / 60 + projectedHours30d;
  if (totalHoursProjected >= 40) {
    masteryStage = 'Automated Flow';
  } else if (totalHoursProjected >= 20) {
    masteryStage = 'Myelinating';
  } else if (totalHoursProjected >= 8) {
    masteryStage = 'Consolidating';
  }

  const confidencePct = Math.round(
    Math.min(95, 25 + totalSessions * 9 + daysThisWeek * 6),
  );

  const nameLower = habit.name.toLowerCase();
  let outcomeForecast: string;
  if (daysThisWeek === 0) {
    outcomeForecast = `Log your first session to replace the ${habit.targetDaysPerWeek}d/wk target estimate with learned predictions.`;
  } else if (nameLower.includes('guitar') || nameLower.includes('music')) {
    outcomeForecast =
      weeklyFrequency >= 4
        ? `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), expect strong auditory-motor & bimanual fluency gains in 4–8 weeks.`
        : `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), steady chord/rhythm retention — +1 day/wk speeds myelination noticeably.`;
  } else if (nameLower.includes('swim')) {
    outcomeForecast = `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), aerobic pacing, hippocampal BDNF & breath-control endurance rise within 6 weeks.`;
  } else if (nameLower.includes('table tennis') || nameLower.includes('tennis')) {
    outcomeForecast = `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), visuomotor reaction speed, cerebellar timing & spin prediction sharpen over 30–60 days.`;
  } else if (nameLower.includes('exercis') || nameLower.includes('gym') || nameLower.includes('sport')) {
    outcomeForecast = `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), expect elevated executive alertness, sleep quality & basal ganglia stamina.`;
  } else if (nameLower.includes('study') || nameLower.includes('cod') || nameLower.includes('read')) {
    outcomeForecast = `At ${weeklyFrequency}d/wk (~${projectedHours30d}h/mo), sustained DLPFC–hippocampal coupling projects ~${projectedHours90d}h deep consolidation in 90 days.`;
  } else {
    outcomeForecast = `At ${weeklyFrequency}d/wk (${avgMinutesPerSession}m avg), projecting ${projectedSessions30d} sessions / ${projectedHours30d}h in 30 days (${masteryStage}).`;
  }

  return {
    weeklyFrequency,
    avgMinutesPerSession,
    projectedSessions30d,
    projectedHours30d,
    projectedHours90d,
    masteryStage,
    trendLabel,
    confidencePct,
    outcomeForecast,
  };
}
