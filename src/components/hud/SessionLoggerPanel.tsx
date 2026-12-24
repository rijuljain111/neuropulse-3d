import { useState, type FormEvent } from 'react';
import {
  Brain,
  BrainCircuit,
  CheckSquare,
  Clock,
  Cloud,
  CloudOff,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ACTIVITY_PRESETS, type ActivityPresetKey } from '../../data/brainAtlas';
import type {
  AccuracyMetrics,
  ActivitySession,
  CloudSyncStatus,
  CognitiveIntensity,
  GoalKind,
  HabitDefinition,
  HabitOutcomePrediction,
  HabitPolarity,
  HabitSummary,
  LearningGoal,
  NeuroTelemetry,
} from '../../types/neuro';
import { GoalsMLPanel } from './GoalsMLPanel';
import { HabitsPanel } from './HabitsPanel';

interface SessionLoggerPanelProps {
  sessions: ActivitySession[];
  habits: HabitDefinition[];
  habitSummaries: HabitSummary[];
  habitPredictions: Record<string, HabitOutcomePrediction>;
  accuracy: AccuracyMetrics;
  telemetry: NeuroTelemetry;
  goals: LearningGoal[];
  syncStatus: CloudSyncStatus;
  selectedSessionId: string | null;
  onSelectSession: (id: string | null) => void;
  draftTaskName: string;
  onChangeDraftTaskName: (name: string) => void;
  isFocusTimerRunning: boolean;
  elapsedSeconds: number;
  onToggleFocusTimer: () => void;
  onResetFocusTimer: () => void;
  isClassifying: boolean;
  hasGeminiKey: boolean;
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
  onDeleteSession: (id: string) => Promise<void>;
  onAddHabit: (input: {
    name: string;
    defaultDurationMinutes: number;
    defaultIntensity: CognitiveIntensity;
    targetDaysPerWeek: number;
    color: HabitDefinition['color'];
    polarity: HabitPolarity;
  }) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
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
  onClearSessions: () => void;
  onRestoreDemo: () => void;
  onOpenSettings: () => void;
}

const PRESET_ORDER: ActivityPresetKey[] = [
  'studying',
  'playing_guitar',
  'exercise',
  'creative_writing',
];

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SessionLoggerPanel({
  sessions,
  habits,
  habitSummaries,
  habitPredictions,
  accuracy,
  telemetry,
  goals,
  syncStatus,
  selectedSessionId,
  onSelectSession,
  draftTaskName,
  onChangeDraftTaskName,
  isFocusTimerRunning,
  elapsedSeconds,
  onToggleFocusTimer,
  onResetFocusTimer,
  isClassifying,
  hasGeminiKey,
  onLogActivity,
  onDeleteSession,
  onAddHabit,
  onDeleteHabit,
  onAddGoal,
  onLogGoalProgress,
  onDeleteGoal,
  onClearSessions,
  onRestoreDemo,
  onOpenSettings,
}: SessionLoggerPanelProps) {
  const [activeTab, setActiveTab] = useState<'log' | 'habits' | 'ml'>('log');
  const [entryPolarity, setEntryPolarity] = useState<HabitPolarity>('positive');
  const [durationInput, setDurationInput] = useState<string>('45');
  const [intensity, setIntensity] = useState<CognitiveIntensity>('deep_flow');

  const positiveSummaries = habitSummaries.filter(
    (h) => h.habit.polarity !== 'negative',
  );
  const doneTodayCount = positiveSummaries.filter((h) => h.completedToday).length;

  const parsedDuration = Number.parseInt(durationInput, 10);
  const clampedDuration = Number.isFinite(parsedDuration)
    ? Math.max(1, Math.min(720, parsedDuration))
    : 25;

  const handlePresetClick = (key: ActivityPresetKey) => {
    const preset = ACTIVITY_PRESETS[key];
    setEntryPolarity('positive');
    onChangeDraftTaskName(preset.label);
    setDurationInput(String(preset.defaultMinutes));
    setIntensity(preset.defaultIntensity);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isClassifying) return;
    const task =
      draftTaskName.trim() ||
      (entryPolarity === 'negative' ? 'Screen Time' : 'Studying');
    await onLogActivity(
      task,
      clampedDuration,
      entryPolarity === 'negative' ? 'low' : intensity,
      { polarity: entryPolarity },
    );
  };

  const handleLogElapsed = async () => {
    if (isClassifying) return;
    const committedMinutes = Math.max(
      1,
      Math.min(720, Math.round(elapsedSeconds / 60)),
    );
    const task = draftTaskName.trim() || 'Studying';
    await onLogActivity(task, committedMinutes, intensity, {
      polarity: 'positive',
    });
    onResetFocusTimer();
  };

  return (
    <aside
      aria-label="Activity Logger, Habits, and Predictions"
      className="pointer-events-auto flex max-h-[42vh] w-full flex-col gap-3 overflow-y-auto rounded-2xl border border-white/[0.08] bg-zinc-950/85 p-3.5 backdrop-blur-md md:max-h-[calc(100vh-6.5rem)] md:w-72 lg:w-80 neuro-scroll"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200">
            <Brain className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-xs font-semibold tracking-wider text-zinc-100">
              NEUROPULSE
            </h1>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9px] text-zinc-500">
              <span
                data-testid="cloud-sync-badge"
                className={`inline-flex items-center gap-0.5 ${
                  syncStatus === 'synced' ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              >
                {syncStatus === 'synced' ? (
                  <Cloud className="h-2.5 w-2.5" />
                ) : (
                  <CloudOff className="h-2.5 w-2.5" />
                )}
                {syncStatus === 'synced'
                  ? 'Synced'
                  : syncStatus === 'connecting'
                    ? 'Syncing'
                    : 'Local'}
              </span>
              {hasGeminiKey && <span>· AI</span>}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="settings-btn"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-white/20 hover:text-zinc-100"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-black p-1">
        <button
          type="button"
          data-testid="tab-log-btn"
          onClick={() => setActiveTab('log')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition ${
            activeTab === 'log'
              ? 'bg-zinc-800 text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Log
        </button>
        <button
          type="button"
          data-testid="tab-habits-btn"
          onClick={() => setActiveTab('habits')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition ${
            activeTab === 'habits'
              ? 'bg-zinc-800 text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <CheckSquare className="h-3 w-3" />
          Habits {doneTodayCount}/{positiveSummaries.length}
        </button>
        <button
          type="button"
          data-testid="tab-ml-btn"
          onClick={() => setActiveTab('ml')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition ${
            activeTab === 'ml'
              ? 'bg-zinc-800 text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <BrainCircuit className="h-3 w-3" />
          ML &amp; RAG
        </button>
      </div>

      {activeTab === 'habits' ? (
        <HabitsPanel
          habits={habits}
          habitSummaries={habitSummaries}
          sessions={sessions}
          isClassifying={isClassifying}
          onLogActivity={onLogActivity}
          onAddHabit={onAddHabit}
          onDeleteHabit={onDeleteHabit}
          onDeleteSession={onDeleteSession}
        />
      ) : activeTab === 'ml' ? (
        <GoalsMLPanel
          habits={habits}
          habitSummaries={habitSummaries}
          habitPredictions={habitPredictions}
          accuracy={accuracy}
          telemetry={telemetry}
          goals={goals}
          onStartCoachBlock={(taskName) => {
            onChangeDraftTaskName(taskName);
            setEntryPolarity('positive');
            if (!isFocusTimerRunning) onToggleFocusTimer();
            setActiveTab('log');
          }}
          onAddGoal={onAddGoal}
          onLogGoalProgress={onLogGoalProgress}
          onDeleteGoal={onDeleteGoal}
        />
      ) : (
        <>
          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
            {/* Positive vs Negative / Screen Time toggle */}
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-black p-1">
              <button
                type="button"
                data-testid="polarity-positive-btn"
                onClick={() => setEntryPolarity('positive')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-medium transition ${
                  entryPolarity === 'positive'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Plus className="h-3 w-3" />
                Study / Positive
              </button>
              <button
                type="button"
                data-testid="polarity-negative-btn"
                onClick={() => {
                  setEntryPolarity('negative');
                  if (!draftTaskName.trim()) onChangeDraftTaskName('Screen Time');
                }}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-medium transition ${
                  entryPolarity === 'negative'
                    ? 'bg-rose-500/20 text-rose-200'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Minus className="h-3 w-3" />
                Screen Time (−)
              </button>
            </div>

            <div>
              <input
                id="task-name-input"
                data-testid="task-name-input"
                type="text"
                value={draftTaskName}
                onChange={(e) => onChangeDraftTaskName(e.target.value)}
                placeholder={
                  entryPolarity === 'negative'
                    ? 'Screen Time, Social Media, YouTube...'
                    : 'Studying, Guitar, Swimming, Table Tennis...'
                }
                className="w-full rounded-xl border border-white/[0.1] bg-black px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-white/25"
              />

              {entryPolarity === 'positive' && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {PRESET_ORDER.map((key) => {
                    const preset = ACTIVITY_PRESETS[key];
                    const isMatch =
                      draftTaskName.trim().toLowerCase() ===
                      preset.label.toLowerCase();
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handlePresetClick(key)}
                        className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                          isMatch
                            ? 'border-white/30 bg-zinc-800 text-zinc-100'
                            : 'border-white/[0.08] bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Duration + Intensity */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-black px-2.5 py-1.5">
                <Clock className="h-3 w-3 text-zinc-500" />
                <input
                  id="duration-input"
                  data-testid="duration-input"
                  type="number"
                  min={1}
                  max={720}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  onBlur={() => setDurationInput(String(clampedDuration))}
                  className="w-full bg-transparent font-mono text-xs text-zinc-100 outline-none"
                />
                <span className="font-mono text-[10px] text-zinc-500">m</span>
              </div>

              {entryPolarity === 'positive' ? (
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.1] bg-black p-0.5">
                  <button
                    type="button"
                    data-testid="intensity-low"
                    onClick={() => setIntensity('low')}
                    className={`rounded-lg py-1 text-[10px] font-medium transition ${
                      intensity === 'low'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Low
                  </button>
                  <button
                    type="button"
                    data-testid="intensity-deep-flow"
                    onClick={() => setIntensity('deep_flow')}
                    className={`rounded-lg py-1 text-[10px] font-medium transition ${
                      intensity === 'deep_flow'
                        ? 'bg-zinc-700 text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Flow
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 font-mono text-[10px] text-rose-300">
                  Negative Score
                </div>
              )}
            </div>

            {/* Minimal Live Focus Timer */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-zinc-950/90 px-3 py-2">
              <div
                data-testid="focus-timer-readout"
                className={`font-mono text-base font-medium tracking-wider ${
                  isFocusTimerRunning ? 'text-emerald-300' : 'text-zinc-200'
                }`}
              >
                {formatTimer(elapsedSeconds)}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="focus-timer-toggle"
                  onClick={onToggleFocusTimer}
                  className="flex items-center gap-1 rounded-lg border border-white/[0.1] bg-zinc-900 px-2 py-1 text-[10px] font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  {isFocusTimerRunning ? (
                    <>
                      <Pause className="h-3 w-3" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      Start
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="focus-timer-log"
                  disabled={isClassifying}
                  onClick={() => void handleLogElapsed()}
                  className="rounded-lg border border-white/[0.1] bg-zinc-900 px-2 py-1 text-[10px] font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            </div>

            <button
              type="submit"
              data-testid="log-activity-btn"
              disabled={isClassifying}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition disabled:opacity-60 ${
                entryPolarity === 'negative'
                  ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/30 hover:bg-rose-500/30'
                  : 'bg-zinc-100 text-zinc-950 hover:bg-white'
              }`}
            >
              {isClassifying ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : entryPolarity === 'negative' ? (
                'Log Screen Time (−)'
              ) : (
                'Log Activity (+)'
              )}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="clear-sessions-btn"
                onClick={onClearSessions}
                className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-white/[0.08] py-1.5 text-[10px] text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
              >
                <Trash2 className="h-3 w-3" />
                Clear / New Session
              </button>
              {sessions.length === 0 && (
                <button
                  type="button"
                  data-testid="restore-demo-btn"
                  onClick={onRestoreDemo}
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/[0.08] px-2.5 py-1.5 text-[10px] text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  Demo
                </button>
              )}
            </div>
          </form>

          {/* Compact Timeline / Session Switcher */}
          <div className="border-t border-white/[0.07] pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              <span>Timeline</span>
              <span className="font-mono">{sessions.length}</span>
            </div>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                data-testid="timeline-combined"
                onClick={() => onSelectSession(null)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                  selectedSessionId === null
                    ? 'border-white/20 bg-zinc-800/80 text-zinc-100'
                    : 'border-white/[0.06] bg-zinc-950/60 text-zinc-400 hover:border-white/15'
                }`}
              >
                <span>Live Brain (Fading)</span>
                <span className="font-mono text-[10px] text-zinc-400">
                  {sessions.filter((s) => s.polarity !== 'negative').length} pos
                </span>
              </button>

              {sessions.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/[0.08] px-2.5 py-2 text-center text-[10px] text-zinc-500">
                  Resting baseline.
                </div>
              ) : (
                sessions.map((session, idx) => {
                  const isSelected = selectedSessionId === session.id;
                  const neg = session.polarity === 'negative';
                  return (
                    <button
                      key={session.id}
                      type="button"
                      data-testid={`timeline-session-${idx}`}
                      onClick={() => onSelectSession(session.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                        isSelected
                          ? 'border-white/25 bg-zinc-800 text-zinc-100'
                          : 'border-white/[0.06] bg-zinc-950/60 text-zinc-400 hover:border-white/15'
                      }`}
                    >
                      <span className="truncate">{session.taskName}</span>
                      <span
                        className={`shrink-0 font-mono text-[10px] ${
                          neg ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {neg ? '−' : '+'}
                        {session.durationMinutes}m
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
