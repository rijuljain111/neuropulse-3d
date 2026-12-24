import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatLocalDateKey } from '../../services/neuroplasticity';
import type {
  ActivitySession,
  CognitiveIntensity,
  HabitDefinition,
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
    options?: { habitId?: string | null; notes?: string },
  ) => Promise<void>;
  onAddHabit: (input: {
    name: string;
    defaultDurationMinutes: number;
    defaultIntensity: CognitiveIntensity;
    targetDaysPerWeek: number;
    color: '#00f0ff' | '#a855f7' | '#fbbf24';
  }) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

const COLOR_OPTIONS: Array<{
  hex: '#00f0ff' | '#a855f7' | '#fbbf24';
  label: string;
}> = [
  { hex: '#00f0ff', label: 'Cyan' },
  { hex: '#a855f7', label: 'Violet' },
  { hex: '#fbbf24', label: 'Gold' },
];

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
  const [newHabitColor, setNewHabitColor] = useState<
    '#00f0ff' | '#a855f7' | '#fbbf24'
  >('#00f0ff');
  const [savingHabit, setSavingHabit] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(true);

  const todayKey = formatLocalDateKey();
  const completedCount = habitSummaries.filter((h) => h.completedToday).length;
  const totalHabits = habitSummaries.length;
  const todayTotalMinutes = sessions
    .filter((s) => s.dateKey === todayKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const progressPct =
    totalHabits > 0 ? Math.round((completedCount / totalHabits) * 100) : 0;

  const recentSessions = [...sessions].reverse().slice(0, 12);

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
        defaultIntensity: 'deep_flow',
        targetDaysPerWeek: 7,
        color: newHabitColor,
      });
      setNewHabitName('');
      setNewHabitMins('30');
      setShowAddHabit(false);
    } finally {
      setSavingHabit(false);
    }
  };

  return (
    <div data-testid="habits-panel" className="flex flex-col gap-3">
      {/* Today's Progress Summary */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#04070f]/85 p-3">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium uppercase tracking-wider text-slate-400">
            Today · {todayKey}
          </span>
          <span className="font-mono text-cyan-300">
            {todayTotalMinutes}m logged
          </span>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span
            data-testid="habits-today-count"
            className="font-mono text-lg font-bold text-slate-100"
          >
            {completedCount} / {totalHabits}
          </span>
          <span className="text-[11px] text-slate-400">habits completed</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800/90">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-400 to-amber-300 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Daily Habit Cards */}
      <div className="flex flex-col gap-2">
        {habitSummaries.map((summary) => {
          const { habit } = summary;
          const isExpanded = expandedHabitId === habit.id;
          return (
            <div
              key={habit.id}
              data-testid={`habit-card-${habit.slug}`}
              className={`rounded-xl border p-2.5 transition ${
                summary.completedToday
                  ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                  : 'border-slate-800/90 bg-[#04070f]/75 hover:border-cyan-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: habit.color,
                        boxShadow: `0 0 8px ${habit.color}`,
                      }}
                    />
                    <span className="truncate text-xs font-semibold text-slate-100">
                      {habit.name}
                    </span>
                    {summary.completedToday && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-slate-400">
                    <span className="flex items-center gap-0.5 text-amber-300/90">
                      <Flame className="h-2.5 w-2.5" />
                      {summary.currentStreak}d
                    </span>
                    <span>{summary.daysThisWeek}/7 wk</span>
                    <span>
                      {summary.completedToday
                        ? `${summary.todayMinutes}m today`
                        : `${habit.defaultDurationMinutes}m goal`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`habit-log-toggle-${habit.slug}`}
                    disabled={isClassifying}
                    onClick={() => toggleExpand(summary)}
                    className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                      isExpanded
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                        : summary.completedToday
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                          : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                    }`}
                  >
                    {isExpanded
                      ? 'Close'
                      : summary.completedToday
                        ? '+ More'
                        : '+ Log'}
                  </button>
                  <button
                    type="button"
                    title={`Remove ${habit.name}`}
                    aria-label={`Remove ${habit.name}`}
                    onClick={() => void onDeleteHabit(habit.id)}
                    className="rounded-lg p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* 7-Day Completion Dots */}
              <div className="mt-2 flex items-center justify-between gap-1">
                {summary.last7Days.map((day) => (
                  <div
                    key={day.dateKey}
                    title={`${day.dateKey}: ${day.completed ? `${day.minutes}m` : 'Missed'}`}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <span
                      className={`h-2 w-4 rounded-sm transition ${
                        day.completed ? '' : 'bg-slate-800/90'
                      }`}
                      style={
                        day.completed
                          ? {
                              backgroundColor: habit.color,
                              opacity: 0.9,
                              boxShadow: `0 0 6px ${habit.color}80`,
                            }
                          : undefined
                      }
                    />
                    <span className="font-mono text-[8px] text-slate-500">
                      {day.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Quick Check-In Form */}
              {isExpanded && (
                <form
                  onSubmit={(e) => void handleQuickLog(e, habit)}
                  className="mt-2.5 flex flex-col gap-2 border-t border-slate-800/80 pt-2.5"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1">
                      <Clock className="h-3 w-3 text-cyan-400" />
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={quickMinutes}
                        onChange={(e) => setQuickMinutes(e.target.value)}
                        aria-label={`${habit.name} minutes`}
                        className="w-full bg-transparent font-mono text-[11px] text-slate-100 outline-none"
                      />
                      <span className="font-mono text-[10px] text-slate-500">
                        m
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-slate-700/80 bg-slate-950/90 p-0.5">
                      <button
                        type="button"
                        onClick={() => setQuickIntensity('low')}
                        className={`rounded py-0.5 text-[10px] font-medium ${
                          quickIntensity === 'low'
                            ? 'bg-slate-700 text-slate-100'
                            : 'text-slate-400'
                        }`}
                      >
                        Low
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickIntensity('deep_flow')}
                        className={`rounded py-0.5 text-[10px] font-medium ${
                          quickIntensity === 'deep_flow'
                            ? 'bg-violet-500/30 text-violet-200'
                            : 'text-slate-400'
                        }`}
                      >
                        Flow
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={quickNotes}
                    onChange={(e) => setQuickNotes(e.target.value)}
                    placeholder="Daily note (e.g., 20 laps, chord changes...)"
                    className="w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400/70"
                  />

                  <button
                    type="submit"
                    data-testid={`habit-save-${habit.slug}`}
                    disabled={isClassifying}
                    className="w-full rounded-lg border border-cyan-400/50 bg-cyan-500/20 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50"
                  >
                    {isClassifying ? 'Saving...' : `Save ${habit.name} Log`}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Custom Habit */}
      {showAddHabit ? (
        <form
          onSubmit={(e) => void handleCreateHabit(e)}
          className="flex flex-col gap-2 rounded-xl border border-cyan-500/25 bg-[#04070f]/90 p-2.5"
        >
          <input
            type="text"
            data-testid="new-habit-name-input"
            value={newHabitName}
            onChange={(e) => setNewHabitName(e.target.value)}
            placeholder="New habit (e.g., Meditation, Chess)"
            required
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400/70"
          />
          <div className="flex items-center justify-between gap-2">
            <input
              type="number"
              min={1}
              max={720}
              value={newHabitMins}
              onChange={(e) => setNewHabitMins(e.target.value)}
              className="w-20 rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 outline-none"
            />
            <div className="flex items-center gap-1.5">
              {COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.hex}
                  type="button"
                  title={opt.label}
                  onClick={() => setNewHabitColor(opt.hex)}
                  className={`h-5 w-5 rounded-full border-2 transition ${
                    newHabitColor === opt.hex
                      ? 'scale-110 border-white'
                      : 'border-transparent opacity-65'
                  }`}
                  style={{ backgroundColor: opt.hex }}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddHabit(false)}
              className="flex-1 rounded-lg border border-slate-700 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="new-habit-submit-btn"
              disabled={savingHabit}
              className="flex-1 rounded-lg border border-cyan-400/50 bg-cyan-500/20 py-1 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
            >
              {savingHabit ? 'Adding...' : 'Add Habit'}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          data-testid="add-habit-open-btn"
          onClick={() => setShowAddHabit(true)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-cyan-500/35 bg-cyan-500/5 py-1.5 text-[11px] font-medium text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/15"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Custom Habit
        </button>
      )}

      {/* Everyday Log History */}
      <div className="border-t border-cyan-500/15 pt-2.5">
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="flex w-full items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400 hover:text-slate-200"
        >
          <span>Daily Log History ({sessions.length})</span>
          {showHistory ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showHistory && (
          <div className="mt-2 flex flex-col gap-1.5">
            {recentSessions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 px-2.5 py-2 text-center text-[11px] text-slate-500">
                No sessions logged yet. Check in a habit above.
              </div>
            ) : (
              recentSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#04070f]/70 px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-slate-200">
                      {s.taskName}{' '}
                      <span className="font-mono text-[10px] text-cyan-300/80">
                        · {s.durationMinutes}m
                      </span>
                    </div>
                    <div className="font-mono text-[9px] text-slate-500">
                      {s.dateKey} · {s.intensity === 'deep_flow' ? 'Flow' : 'Low'}
                    </div>
                    {s.notes && (
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {s.notes}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${s.taskName} log`}
                    onClick={() => void onDeleteSession(s.id)}
                    className="rounded p-1 text-slate-600 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
