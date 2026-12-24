import { predictGoalCompletion } from './habitML';
import type {
  AccuracyMetrics,
  HabitSummary,
  LearningGoal,
  NeuroTelemetry,
} from '../types/neuro';

export interface CoachAction {
  id: string;
  taskName: string;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  polarity: 'positive' | 'negative';
}

export interface CoachPlan {
  headline: string;
  reasoningSteps: string[];
  recommendedActions: CoachAction[];
}

/**
 * Multi-step agentic planner operating strictly on live telemetry, habit
 * accuracy, screen-time balance, and ML goal completion forecasts.
 * Step 1: Observe deficits & imbalance.
 * Step 2: Diagnose top bottleneck.
 * Step 3: Emit prioritized, executable next-block actions.
 */
export function generateNeuroCoachPlan(params: {
  accuracy: AccuracyMetrics;
  telemetry: NeuroTelemetry;
  habitSummaries: HabitSummary[];
  goals: LearningGoal[];
  now?: Date;
}): CoachPlan {
  const { accuracy, telemetry, habitSummaries, goals, now = new Date() } = params;
  const reasoningSteps: string[] = [];
  const recommendedActions: CoachAction[] = [];

  // Step 1: Observe daily balance & screen time load
  reasoningSteps.push(
    `Observed today: +${accuracy.todayPositiveMinutes}m positive, −${accuracy.todayNegativeMinutes}m screen time (net ${accuracy.todayNetMinutes >= 0 ? '+' : ''}${accuracy.todayNetMinutes}m), ${accuracy.todayAccuracyPct}% accuracy.`,
  );

  const pendingPositive = habitSummaries.filter(
    (h) => h.habit.polarity !== 'negative' && !h.completedToday,
  );
  const { leftPct, rightPct } = telemetry.hemisphereBalance;

  // Step 2: Diagnose screen-time drag
  if (accuracy.todayNegativeMinutes > accuracy.todayPositiveMinutes && accuracy.todayNegativeMinutes > 0) {
    const gap = accuracy.todayNegativeMinutes - accuracy.todayPositiveMinutes;
    reasoningSteps.push(
      `Diagnosis: Screen time exceeds positive study/habit time by ${gap}m today — prioritize one focused positive block to turn net score positive.`,
    );
    const recoveryHabit = pendingPositive[0]?.habit;
    recommendedActions.push({
      id: 'coach-offset-screen',
      taskName: recoveryHabit?.name ?? 'Studying',
      durationMinutes: Math.min(60, Math.max(25, gap)),
      priority: 'high',
      reason: `Offsets today's −${accuracy.todayNegativeMinutes}m screen time and restores positive net momentum.`,
      polarity: 'positive',
    });
  }

  // Step 3: Diagnose hemisphere imbalance (heavy left-hemisphere study without right/motor break)
  if (leftPct >= 62 && telemetry.totalMinutes >= 30) {
    reasoningSteps.push(
      `Diagnosis: Left-hemisphere analytical load is high (L ${leftPct}% / R ${rightPct}%). A motor or creative block rebalances inter-hemispheric coordination.`,
    );
    const balanceCandidate = pendingPositive.find((h) =>
      /guitar|swim|table tennis|exercis|art|music/i.test(h.habit.name),
    );
    recommendedActions.push({
      id: 'coach-balance-right',
      taskName: balanceCandidate?.habit.name ?? 'Playing Guitar',
      durationMinutes: balanceCandidate?.habit.defaultDurationMinutes ?? 30,
      priority: 'high',
      reason: `Balances heavy analytical load (L ${leftPct}%) using bilateral motor/auditory circuits.`,
      polarity: 'positive',
    });
  }

  // Step 4: Inspect urgent ML learning goals
  const activeGoals = goals
    .map((g) => ({ goal: g, pred: predictGoalCompletion(g, now) }))
    .filter(({ pred }) => pred.remaining > 0)
    .sort(
      (a, b) =>
        (a.pred.predictedDaysRemaining ?? 999) -
        (b.pred.predictedDaysRemaining ?? 999),
    );

  if (activeGoals.length > 0) {
    const top = activeGoals[0];
    reasoningSteps.push(
      `Goal check: "${top.goal.title}" has ${top.pred.remaining} ${top.goal.unit} left (~${top.pred.predictedDaysRemaining}d at ${top.pred.learnedDailyRate}/day).`,
    );
    if (recommendedActions.length < 3) {
      const suggestedMins =
        top.goal.kind === 'video'
          ? Math.min(60, Math.max(15, Math.round(top.pred.learnedDailyRate)))
          : 30;
      recommendedActions.push({
        id: `coach-goal-${top.goal.id}`,
        taskName: `Studying: ${top.goal.title}`,
        durationMinutes: suggestedMins,
        priority: 'medium',
        reason: `Keeps "${top.goal.title}" on track for ${top.pred.predictedFinishLabel} (+20% pace saves ${top.pred.faster20DaysSaved}d).`,
        polarity: 'positive',
      });
    }
  }

  // Step 5: Fill remaining slot with top pending daily habit
  for (const item of pendingPositive) {
    if (recommendedActions.length >= 3) break;
    if (recommendedActions.some((a) => a.taskName.toLowerCase().includes(item.habit.name.toLowerCase()))) {
      continue;
    }
    recommendedActions.push({
      id: `coach-habit-${item.habit.slug}`,
      taskName: item.habit.name,
      durationMinutes: item.habit.defaultDurationMinutes,
      priority: 'low',
      reason: `Unchecked today (${item.daysThisWeek}/7 this week) — protects your streak & daily accuracy %.`,
      polarity: 'positive',
    });
  }

  if (recommendedActions.length === 0) {
    reasoningSteps.push(
      'All tracked targets look balanced today. Keep your screen time low and protect sleep for offline memory consolidation.',
    );
    recommendedActions.push({
      id: 'coach-maintain',
      taskName: 'Studying',
      durationMinutes: 25,
      priority: 'low',
      reason: 'Optional short review block to reinforce hippocampal consolidation.',
      polarity: 'positive',
    });
  }

  const headline =
    accuracy.todayNegativeMinutes > accuracy.todayPositiveMinutes && accuracy.todayNegativeMinutes > 0
      ? 'Reclaim positive balance with one focused block'
      : leftPct >= 62 && telemetry.totalMinutes >= 30
        ? 'Rebalance left-hemisphere load with movement or music'
        : pendingPositive.length > 0
          ? `${pendingPositive.length} positive habit${pendingPositive.length === 1 ? '' : 's'} left today`
          : 'Daily balance on track — protect recovery';

  return {
    headline,
    reasoningSteps,
    recommendedActions,
  };
}
