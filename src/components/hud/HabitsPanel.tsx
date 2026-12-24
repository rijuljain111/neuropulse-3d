import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatLocalDateKey } from '../../services/neuroplasticity';
import type {
  ActivitySession,
  CognitiveIntensity,
  HabitDefinition,
  HabitPolarity,
  HabitSummary,
} from '../../types/neuro';

interface HabitsPanelProps {
  habits: HabitDefinition[];
  habitSummaries: HabitSummary[];
  sessions: ActivitySession[];
  isClassifying: boolean;
  onLogActivity: (
    taskName: string,
    durationMinutes: number,
    intensity: CognitiveIntensity,
    options?: {
      habitId?: string | null;
      notes?: string;
      polarity?: HabitPolarity;
    },
  ) => Promise<void>;
  onAddHabit: (input: {
    name: string;
    defaultDurationMinutes: number;
    defaultIntensity: CognitiveIntensity;
    targetDaysPerWeek: number;
    color: HabitDefinition['color'];
    polarity: HabitPolarity;
  }) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

export function HabitsPanel({
  habitSummaries,
  sessions,
  isClassifying,
  onLogActivity,
  onAddHabit,
  onDeleteHabit,
  onDeleteSession,
}: HabitsPanelProps) {
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [quickMinutes, setQuickMinutes] = useState<string>('45');
  const [quickIntensity, setQuickIntensity] =
    useState<CognitiveIntensity>('deep_flow');
  const [quickNotes, setQuickNotes] = useState<string>('');

  const [showAddHabit, setShowAddHabit] = useState<boolean>(false);
  const [newHabitName, setNewHabitName] = useState<string>('');
  const [newHabitMins, setNewHabitMins] = useState<string>('30');
  const [newHabitPolarity, setNewHabitPolarity] =
    useState<HabitPolarity>('positive');
  const [savingHabit, setSavingHabit] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(true);

  const todayKey = formatLocalDateKey();
  const positiveSummaries = habitSummaries.filter(
    (h) => h.habit.polarity !== 'negative',
  );
  const negativeSummaries = habitSummaries.filter(
    (h) => h.habit.polarity === 'negative',
  );

  const completedPos = positiveSummaries.filter((h) => h.completedToday).length;
  const progressPct =
    positiveSummaries.length > 0
      ? Math.round((completedPos / positiveSummaries.length) * 100)
      : 0;

  const recentSessions = [...sessions].reverse().slice(0, 10);

  const toggleExpand = (summary: HabitSummary) => {
    if (expandedHabitId === summary.habit.id) {
      setExpandedHabitId(null);
      return;
    }
    setExpandedHabitId(summary.habit.id);
    setQuickMinutes(String(summary.habit.defaultDurationMinutes));
    setQuickIntensity(summary.habit.defaultIntensity);
    setQuickNotes('');
  };

  const handleQuickLog = async (e: FormEvent, habit: HabitDefinition) => {
    e.preventDefault();
    if (isClassifying) return;
    const parsed = Number.parseInt(quickMinutes, 10);
    const duration = Number.isFinite(parsed)
      ? Math.max(1, Math.min(720, parsed))
      : habit.defaultDurationMinutes;
    await onLogActivity(habit.name, duration, quickIntensity, {
      habitId: habit.id,
      notes: quickNotes.trim() || undefined,
      polarity: habit.polarity,
    });
    setQuickNotes('');
    setExpandedHabitId(null);
  };

  const handleCreateHabit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newHabitName.trim();
    if (!clean || savingHabit) return;
    const parsed = Number.parseInt(newHabitMins, 10);
    const mins = Number.isFinite(parsed)
      ? Math.max(1, Math.min(720, parsed))
      : 30;
    setSavingHabit(true);
    try {
      await onAddHabit({
        name: clean,
        defaultDurationMinutes: mins,
        defaultIntensity: newHabitPolarity === 'negative' ? 'low' : 'deep_flow',
        targetDaysPerWeek: 7,
        color: newHabitPolarity === 'negative' ? '#f43f5e' : '#34d399',
        polarity: newHabitPolarity,
      });
      setNewHabitName('');
      setNewHabitMins('30');
      setShowAddHabit(false);
    } finally {
      setSavingHabit(false);
    }
  };

  const renderHabitCard = (summary: HabitSummary) => {
    const { habit } = summary;
    const isNegative = habit.polarity === 'negative';
    const isExpanded = expandedHabitId === habit.id;
    const dotColor = isNegative ? '#f43f5e' : '#34d399';

    return (
      <div
        key={habit.id}
        data-testid={`habit-card-${habit.slug}`}
        className={`rounded-xl border p-2.5 transition ${
          summary.completedToday
            ? isNegative
              ? 'border-rose-500/25 bg-rose-500/[0.05]'
              : 'border-emerald-500/25 bg-emerald-500/[0.05]'
            : 'border-white/[0.07] bg-zinc-950/80 hover:border-white/15'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
              />
              <span className="truncate text-xs font-medium text-zinc-100">
                {habit.name}
              </span>
              {summary.completedToday && !isNegative && (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
              )}
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
              {!isNegative && (
                <span className="flex items-center gap-0.5 text-zinc-400">
                  <Flame className="h-2.5 w-2.5" />
                  {summary.currentStreak}d
                </span>
              )}
              <span>{summary.daysThisWeek}/7 wk</span>
              <span className={summary.completedToday ? (isNegative ? 'text-rose-300' : 'text-emerald-300') : ''}>
                {summary.completedToday
                  ? `${isNegative ? '−' : '+'}${summary.todayMinutes}m today`
                  : `${habit.defaultDurationMinutes}m`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid={`habit-log-toggle-${habit.slug}`}
              disabled={isClassifying}
              onClick={() => toggleExpand(summary)}
              className={`rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
                isExpanded
                  ? 'border-white/25 bg-zinc-800 text-zinc-100'
                  : isNegative
                    ? 'border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                    : 'border-white/[0.1] bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {isExpanded ? 'Close' : isNegative ? '− Log' : '+ Log'}
            </button>
            <button
              type="button"
              aria-label={`Remove ${habit.name}`}
              onClick={() => void onDeleteHabit(habit.id)}
              className="rounded-lg p-1 text-zinc-600 transition hover:bg-zinc-800 hover:text-zinc-300"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Minimal 7-Day Completion Dots */}
        <div className="mt-2 flex items-center justify-between gap-1">
          {summary.last7Days.map((day) => (
            <div
              key={day.dateKey}
              title={`${day.dateKey}: ${day.completed ? `${isNegative ? '−' : '+'}${day.minutes}m` : 'None'}`}
              className="flex flex-col items-center gap-0.5"
            >
              <span
                className={`h-1.5 w-4 rounded-sm ${day.completed ? '' : 'bg-zinc-800'}`}
                style={
                  day.completed
                    ? { backgroundColor: dotColor, opacity: 0.85 }
                    : undefined
                }
              />
              <span className="font-mono text-[8px] text-zinc-600">
                {day.label}
              </span>
            </div>
          ))}
        </div>

        {isExpanded && (
          <form
            onSubmit={(e) => void handleQuickLog(e, habit)}
            className="mt-2.5 flex flex-col gap-2 border-t border-white/[0.06] pt-2.5"
          >
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.1] bg-black px-2 py-1">
                <Clock className="h-3 w-3 text-zinc-500" />
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={quickMinutes}
                  onChange={(e) => setQuickMinutes(e.target.value)}
                  className="w-full bg-transparent font-mono text-[11px] text-zinc-100 outline-none"
                />
                <span className="font-mono text-[10px] text-zinc-500">m</span>
              </div>

              {!isNegative ? (
                <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-white/[0.1] bg-black p-0.5">
                  <button
                    type="button"
                    onClick={() => setQuickIntensity('low')}
                    className={`rounded py-0.5 text-[10px] ${
                      quickIntensity === 'low'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-500'
                    }`}
                  >
                    Low
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickIntensity('deep_flow')}
                    className={`rounded py-0.5 text-[10px] ${
                      quickIntensity === 'deep_flow'
                        ? 'bg-zinc-700 text-zinc-100'
                        : 'text-zinc-500'
                    }`}
                  >
                    Flow
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 font-mono text-[10px] text-rose-300">
                  Negative (−)
                </div>
              )}
            </div>

            <input
              type="text"
              value={quickNotes}
              onChange={(e) => setQuickNotes(e.target.value)}
              placeholder={
                isNegative
                  ? 'Note (e.g., YouTube / Instagram...)'
                  : 'Note (e.g., 20 laps, ch. 3...)'
              }
              className="w-full rounded-lg border border-white/[0.1] bg-black px-2.5 py-1.5 text-[11px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/25"
            />

            <button
              type="submit"
              data-testid={`habit-save-${habit.slug}`}
              disabled={isClassifying}
              className={`w-full rounded-lg py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                isNegative
                  ? 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
              }`}
            >
              {isClassifying ? 'Saving...' : `Save ${habit.name}`}
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div data-testid="habits-panel" className="flex flex-col gap-3">
      {/* Today Progress */}
      <div className="rounded-xl border border-white/[0.08] bg-zinc-950/90 p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-zinc-400">Positive Habits</span>
          <span className="font-mono text-zinc-500">{todayKey}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between">
          <span
            data-testid="habits-today-count"
            className="font-mono text-lg font-semibold text-zinc-100"
          >
            {completedPos} / {positiveSummaries.length}
          </span>
          <span className="font-mono text-[11px] text-emerald-300">
            {progressPct}%
          </span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Positive Habits */}
      <div className="flex flex-col gap-1.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          Positive (+)
        </div>
        {positiveSummaries.map(renderHabitCard)}
      </div>

      {/* Negative Habits / Screen Time */}
      <div className="flex flex-col gap-1.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-rose-400/80">
          Negative / Screen Time (−)
        </div>
        {negativeSummaries.map(renderHabitCard)}
      </div>

      {/* Add Custom Habit */}
      {showAddHabit ? (
        <form
          onSubmit={(e) => void handleCreateHabit(e)}
          className="flex flex-col gap-2 rounded-xl border border-white/[0.1] bg-zinc-950 p-2.5"
        >
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-black p-0.5">
            <button
              type="button"
              onClick={() => setNewHabitPolarity('positive')}
              className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-medium ${
                newHabitPolarity === 'positive'
                  ? 'bg-emerald-500/20 text-emerald-200'
                  : 'text-zinc-500'
              }`}
            >
              <Plus className="h-2.5 w-2.5" />
              Positive
            </button>
            <button
              type="button"
              onClick={() => setNewHabitPolarity('negative')}
              className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-medium ${
                newHabitPolarity === 'negative'
                  ? 'bg-rose-500/20 text-rose-200'
                  : 'text-zinc-500'
              }`}
            >
              <Minus className="h-2.5 w-2.5" />
              Negative
            </button>
          </div>

          <input
            type="text"
            data-testid="new-habit-name-input"
            value={newHabitName}
            onChange={(e) => setNewHabitName(e.target.value)}
            placeholder={
              newHabitPolarity === 'negative'
                ? 'e.g., Doomscrolling, Gaming'
                : 'e.g., Reading, Chess'
            }
            required
            className="w-full rounded-lg border border-white/[0.1] bg-black px-2.5 py-1.5 text-[11px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/25"
          />
          <div className="flex items-center justify-between gap-2">
            <input
              type="number"
              min={1}
              max={720}
              value={newHabitMins}
              onChange={(e) => setNewHabitMins(e.target.value)}
              className="w-20 rounded-lg border border-white/[0.1] bg-black px-2 py-1 font-mono text-[11px] text-zinc-100 outline-none"
            />
            <div className="flex flex-1 gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddHabit(false)}
                className="flex-1 rounded-lg border border-white/[0.1] py-1 text-[11px] text-zinc-400 hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="new-habit-submit-btn"
                disabled={savingHabit}
                className="flex-1 rounded-lg bg-zinc-100 py-1 text-[11px] font-medium text-zinc-950 hover:bg-white disabled:opacity-50"
              >
                {savingHabit ? '...' : 'Add'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <button
          type="button"
          data-testid="add-habit-open-btn"
          onClick={() => setShowAddHabit(true)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 py-1.5 text-[11px] text-zinc-400 transition hover:border-white/30 hover:text-zinc-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Positive or Negative Habit
        </button>
      )}

      {/* Everyday History */}
      <div className="border-t border-white/[0.06] pt-2.5">
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="flex w-full items-center justify-between text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
        >
          <span>Daily Log ({sessions.length})</span>
          {showHistory ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showHistory && (
          <div className="mt-2 flex flex-col gap-1.5">
            {recentSessions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/[0.08] px-2.5 py-2 text-center text-[11px] text-zinc-500">
                No entries yet.
              </div>
            ) : (
              recentSessions.map((s) => {
                const neg = s.polarity === 'negative';
                return (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.06] bg-zinc-950/70 px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-zinc-200">
                        {s.taskName}{' '}
                        <span
                          className={`font-mono text-[10px] ${neg ? 'text-rose-300' : 'text-emerald-300'}`}
                        >
                          {neg ? '−' : '+'}
                          {s.durationMinutes}m
                        </span>
                      </div>
                      <div className="font-mono text-[9px] text-zinc-500">
                        {s.dateKey}
                      </div>
                      {s.notes && (
                        <div className="mt-0.5 text-[10px] text-zinc-400">
                          {s.notes}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${s.taskName} log`}
                      onClick={() => void onDeleteSession(s.id)}
                      className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
