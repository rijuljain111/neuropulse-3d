import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  BrainCircuit,
  Calendar,
  ExternalLink,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { predictGoalCompletion } from '../../services/habitML';
import { generateNeuroCoachPlan } from '../../services/neuroCoach';
import { retrieveNeuroEvidence } from '../../services/neuroRag';
import type {
  AccuracyMetrics,
  GoalKind,
  HabitDefinition,
  HabitOutcomePrediction,
  HabitSummary,
  LearningGoal,
  NeuroTelemetry,
} from '../../types/neuro';

interface GoalsMLPanelProps {
  habits: HabitDefinition[];
  habitSummaries: HabitSummary[];
  habitPredictions: Record<string, HabitOutcomePrediction>;
  accuracy: AccuracyMetrics;
  telemetry: NeuroTelemetry;
  goals: LearningGoal[];
  onStartCoachBlock: (taskName: string) => void;
  onAddGoal: (input: {
    habitId?: string | null;
    title: string;
    kind: GoalKind;
    unit: string;
    targetAmount: number;
    completedAmount: number;
    baselineDailyRate: number;
  }) => Promise<void>;
  onLogGoalProgress: (
    goalId: string,
    amount: number,
    note?: string,
  ) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const DEFAULT_UNITS: Record<GoalKind, string> = {
  book: 'pages',
  video: 'mins',
  skill: 'sessions',
  custom: 'units',
};

export function GoalsMLPanel({
  habits,
  habitSummaries,
  habitPredictions,
  accuracy,
  telemetry,
  goals,
  onStartCoachBlock,
  onAddGoal,
  onLogGoalProgress,
  onDeleteGoal,
}: GoalsMLPanelProps) {
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalKind, setGoalKind] = useState<GoalKind>('book');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('300');
  const [goalUnit, setGoalUnit] = useState('pages');
  const [goalCompleted, setGoalCompleted] = useState('0');
  const [goalRate, setGoalRate] = useState('10');
  const [goalHabitId, setGoalHabitId] = useState<string>('');
  const [savingGoal, setSavingGoal] = useState(false);

  const [activeLogGoalId, setActiveLogGoalId] = useState<string | null>(null);
  const [logAmountInput, setLogAmountInput] = useState('10');
  const [logNoteInput, setLogNoteInput] = useState('');

  const [ragQuery, setRagQuery] = useState('guitar memory exercise');

  const ragResults = useMemo(
    () => retrieveNeuroEvidence({ query: ragQuery, topK: 3 }),
    [ragQuery],
  );

  const coachPlan = useMemo(
    () =>
      generateNeuroCoachPlan({
        accuracy,
        telemetry,
        habitSummaries,
        goals,
      }),
    [accuracy, telemetry, habitSummaries, goals],
  );

  const handleKindChange = (kind: GoalKind) => {
    setGoalKind(kind);
    setGoalUnit(DEFAULT_UNITS[kind]);
    if (kind === 'book') {
      setGoalTarget('300');
      setGoalRate('10');
    } else if (kind === 'video') {
      setGoalTarget('600');
      setGoalRate('30');
    } else if (kind === 'skill') {
      setGoalTarget('40');
      setGoalRate('1');
    }
  };

  const handleCreateGoal = async (e: FormEvent) => {
    e.preventDefault();
    const title = goalTitle.trim();
    if (!title || savingGoal) return;
    const targetAmount = Math.max(1, Number.parseFloat(goalTarget) || 1);
    const completedAmount = Math.max(
      0,
      Math.min(targetAmount, Number.parseFloat(goalCompleted) || 0),
    );
    const baselineDailyRate = Math.max(0.1, Number.parseFloat(goalRate) || 1);

    setSavingGoal(true);
    try {
      await onAddGoal({
        habitId: goalHabitId || null,
        title,
        kind: goalKind,
        unit: goalUnit.trim() || DEFAULT_UNITS[goalKind],
        targetAmount,
        completedAmount,
        baselineDailyRate,
      });
      setGoalTitle('');
      setGoalCompleted('0');
      setShowAddGoal(false);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSubmitProgress = async (e: FormEvent, goalId: string) => {
    e.preventDefault();
    const amt = Number.parseFloat(logAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await onLogGoalProgress(goalId, amt, logNoteInput.trim() || undefined);
    setLogNoteInput('');
    setActiveLogGoalId(null);
  };

  return (
    <div data-testid="goals-ml-panel" className="flex flex-col gap-3">
      {/* Agentic Neuro Coach */}
      <div
        data-testid="agentic-neuro-coach"
        className="rounded-xl border border-white/[0.1] bg-zinc-950/90 p-3"
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            Agentic Neuro Coach
          </span>
          <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[9px] text-zinc-400">
            Plan
          </span>
        </div>
        <p className="text-[11px] font-medium text-emerald-300">
          {coachPlan.headline}
        </p>
        <ul className="mt-1.5 space-y-1 text-[10px] leading-relaxed text-zinc-400">
          {coachPlan.reasoningSteps.map((step, idx) => (
            <li key={idx}>• {step}</li>
          ))}
        </ul>
        <div className="mt-2.5 flex flex-col gap-1.5">
          {coachPlan.recommendedActions.map((act) => (
            <div
              key={act.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-black/70 px-2.5 py-1.5"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-medium text-zinc-100">
                  {act.taskName}{' '}
                  <span className="font-mono text-[10px] text-zinc-400">
                    · {act.durationMinutes}m
                  </span>
                </div>
                <div className="truncate text-[9px] text-zinc-500">
                  {act.reason}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartCoachBlock(act.taskName)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-[10px] font-medium text-zinc-950 hover:bg-white"
              >
                <Play className="h-2.5 w-2.5" />
                Start
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Learning Goals Completion Predictor */}
      <div className="rounded-xl border border-violet-500/25 bg-[#04070f]/85 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
            <Calendar className="h-3.5 w-3.5" />
            ML Finish-Date Predictor
          </span>
          <button
            type="button"
            data-testid="add-goal-open-btn"
            onClick={() => setShowAddGoal((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200 hover:bg-violet-500/25"
          >
            <Plus className="h-3 w-3" />
            {showAddGoal ? 'Close' : 'Add Goal'}
          </button>
        </div>

        {showAddGoal && (
          <form
            onSubmit={(e) => void handleCreateGoal(e)}
            className="mb-2.5 flex flex-col gap-2 rounded-lg border border-violet-500/25 bg-slate-950/80 p-2.5"
          >
            <div className="grid grid-cols-4 gap-1">
              {(['book', 'video', 'skill', 'custom'] as GoalKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleKindChange(k)}
                  className={`rounded-md py-1 text-[10px] font-semibold capitalize transition ${
                    goalKind === k
                      ? 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/50'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <input
              type="text"
              data-testid="goal-title-input"
              required
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder={
                goalKind === 'book'
                  ? 'e.g., Atomic Habits (300 pages)'
                  : goalKind === 'video'
                    ? 'e.g., Physics Lecture Series (10 hrs)'
                    : 'Goal title...'
              }
              className="w-full rounded-lg border border-slate-700/80 bg-[#04070f] px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-violet-400/70"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col gap-0.5 text-[9px] text-slate-400">
                Total
                <input
                  type="number"
                  data-testid="goal-target-input"
                  min={1}
                  step="any"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#04070f] px-2 py-1 font-mono text-[11px] text-slate-100 outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[9px] text-slate-400">
                Unit
                <input
                  type="text"
                  value={goalUnit}
                  onChange={(e) => setGoalUnit(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#04070f] px-2 py-1 font-mono text-[11px] text-slate-100 outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[9px] text-slate-400">
                Daily Pace
                <input
                  type="number"
                  data-testid="goal-rate-input"
                  min={0.1}
                  step="any"
                  value={goalRate}
                  onChange={(e) => setGoalRate(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#04070f] px-2 py-1 font-mono text-[11px] text-slate-100 outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-0.5 text-[9px] text-slate-400">
                Done so far
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={goalCompleted}
                  onChange={(e) => setGoalCompleted(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#04070f] px-2 py-1 font-mono text-[11px] text-slate-100 outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[9px] text-slate-400">
                Linked Habit
                <select
                  value={goalHabitId}
                  onChange={(e) => setGoalHabitId(e.target.value)}
                  className="rounded-lg border border-slate-700/80 bg-[#04070f] px-2 py-1 text-[11px] text-slate-100 outline-none"
                >
                  <option value="">None</option>
                  {habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="submit"
              data-testid="goal-submit-btn"
              disabled={savingGoal}
              className="w-full rounded-lg border border-violet-400/50 bg-violet-500/25 py-1.5 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/35 disabled:opacity-50"
            >
              {savingGoal ? 'Saving...' : 'Save Goal & Predict Date'}
            </button>
          </form>
        )}

        {goals.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-800 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
            Add a book (e.g., <span className="text-cyan-300">300 pages @ 10/day</span>) or video course (e.g.,{' '}
            <span className="text-cyan-300">600 mins @ 30/day</span>) to predict its exact completion date via EWMA + OLS regression.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {goals.map((goal) => {
              const pred = predictGoalCompletion(goal);
              const isLogging = activeLogGoalId === goal.id;
              return (
                <div
                  key={goal.id}
                  data-testid={`goal-card-${goal.id}`}
                  className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-violet-500/20 px-1 py-0.5 font-mono text-[8px] uppercase text-violet-300">
                          {goal.kind}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-100">
                          {goal.title}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-300">
                        {goal.completedAmount} / {goal.targetAmount} {goal.unit}{' '}
                        <span className="text-cyan-300">
                          ({pred.percentComplete}%)
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${goal.title}`}
                      onClick={() => void onDeleteGoal(goal.id)}
                      className="rounded p-1 text-slate-600 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-400 transition-all duration-500"
                      style={{ width: `${pred.percentComplete}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className="font-semibold text-amber-300">
                      Est. {pred.predictedFinishLabel}
                      {pred.predictedDaysRemaining !== null &&
                        pred.predictedDaysRemaining > 0 && (
                          <span className="font-mono text-slate-400">
                            {' '}
                            ({pred.predictedDaysRemaining}d left)
                          </span>
                        )}
                    </span>
                    <span className="font-mono text-[9px] text-slate-400">
                      {pred.confidencePct}% conf
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {pred.expectedOutcomeNote}
                    {pred.faster20DaysSaved > 0 &&
                      ` (+20% pace saves ${pred.faster20DaysSaved}d)`}
                  </p>

                  {pred.remaining > 0 && (
                    <div className="mt-2">
                      {isLogging ? (
                        <form
                          onSubmit={(e) => void handleSubmitProgress(e, goal.id)}
                          className="flex flex-col gap-1.5"
                        >
                          <div className="flex gap-1.5">
                            <input
                              type="number"
                              min={0.1}
                              step="any"
                              value={logAmountInput}
                              onChange={(e) => setLogAmountInput(e.target.value)}
                              className="w-20 rounded border border-slate-700 bg-[#04070f] px-2 py-1 font-mono text-[10px] text-slate-100 outline-none"
                            />
                            <input
                              type="text"
                              value={logNoteInput}
                              onChange={(e) => setLogNoteInput(e.target.value)}
                              placeholder={`Note (${goal.unit})`}
                              className="flex-1 rounded border border-slate-700 bg-[#04070f] px-2 py-1 text-[10px] text-slate-100 placeholder-slate-500 outline-none"
                            />
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setActiveLogGoalId(null)}
                              className="flex-1 rounded border border-slate-700 py-1 text-[10px] text-slate-400"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              data-testid={`goal-log-save-${goal.id}`}
                              className="flex-1 rounded bg-cyan-500/25 py-1 text-[10px] font-semibold text-cyan-100 ring-1 ring-cyan-400/40"
                            >
                              Log +{logAmountInput} {goal.unit}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLogGoalId(goal.id);
                            setLogAmountInput(String(goal.baselineDailyRate));
                          }}
                          className="w-full rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                        >
                          + Log Today&apos;s {goal.unit}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ML Habit Outcome Forecasts */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#04070f]/85 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
          <TrendingUp className="h-3.5 w-3.5" />
          ML Habit Outcome Forecasts
        </div>
        <div className="flex flex-col gap-2">
          {habitSummaries.map((s) => {
            const pred = habitPredictions[s.habit.id];
            if (!pred) return null;
            return (
              <div
                key={s.habit.id}
                className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-semibold text-slate-100">
                    {s.habit.name}
                  </span>
                  <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                    {pred.masteryStage}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[9px] text-slate-400">
                  {pred.weeklyFrequency}d/wk · {pred.projectedHours30d}h/30d ·{' '}
                  {pred.projectedHours90d}h/90d ·{' '}
                  <span
                    className={
                      pred.trendLabel === 'accelerating'
                        ? 'text-emerald-300'
                        : pred.trendLabel === 'slowing'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                    }
                  >
                    {pred.trendLabel}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                  {pred.outcomeForecast}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive RAG Neuroscience Search */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#04070f]/85 p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
          <BrainCircuit className="h-3.5 w-3.5" />
          RAG Neuroscience Search
        </div>
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            data-testid="rag-search-input"
            value={ragQuery}
            onChange={(e) => setRagQuery(e.target.value)}
            placeholder="Query: LTP, guitar, swimming, table tennis..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950 pl-8 pr-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400/70"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          {ragResults.map(({ chunk, score }) => (
            <div
              key={chunk.id}
              className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2"
            >
              <div className="flex items-start justify-between gap-1">
                <a
                  href={chunk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-1 text-[10px] font-semibold text-cyan-200 hover:underline"
                >
                  <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>
                    {chunk.authors} ({chunk.year})
                  </span>
                  <ExternalLink className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                </a>
                <span className="shrink-0 font-mono text-[8px] text-slate-500">
                  {score.toFixed(1)}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">
                {chunk.summary}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
