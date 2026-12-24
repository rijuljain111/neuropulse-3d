import { useState, type FormEvent } from 'react';
import {
  Activity,
  Brain,
  BrainCircuit,
  CheckSquare,
  Clock,
  Cloud,
  CloudOff,
  Flame,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ACTIVITY_PRESETS, type ActivityPresetKey } from '../../data/brainAtlas';
import type {
  ActivitySession,
  CloudSyncStatus,
  CognitiveIntensity,
  GoalKind,
  HabitDefinition,
  HabitOutcomePrediction,
  HabitSummary,
  LearningGoal,
} from '../../types/neuro';
import { GoalsMLPanel } from './GoalsMLPanel';
import { HabitsPanel } from './HabitsPanel';

interface SessionLoggerPanelProps {
  sessions: ActivitySession[];
  habits: HabitDefinition[];
  habitSummaries: HabitSummary[];
  habitPredictions: Record<string, HabitOutcomePrediction>;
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
    options?: { habitId?: string | null; notes?: string },
  ) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onAddHabit: (input: {
    name: string;
    defaultDurationMinutes: number;
    defaultIntensity: CognitiveIntensity;
    targetDaysPerWeek: number;
    color: '#00f0ff' | '#a855f7' | '#fbbf24';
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
  const [durationInput, setDurationInput] = useState<string>('45');
  const [intensity, setIntensity] = useState<CognitiveIntensity>('deep_flow');

  const doneTodayCount = habitSummaries.filter((h) => h.completedToday).length;

  const parsedDuration = Number.parseInt(durationInput, 10);
  const clampedDuration = Number.isFinite(parsedDuration)
    ? Math.max(1, Math.min(720, parsedDuration))
    : 25;

  const handlePresetClick = (key: ActivityPresetKey) => {
    const preset = ACTIVITY_PRESETS[key];
    onChangeDraftTaskName(preset.label);
    setDurationInput(String(preset.defaultMinutes));
    setIntensity(preset.defaultIntensity);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isClassifying) return;
    const task = draftTaskName.trim() || 'Studying';
    await onLogActivity(task, clampedDuration, intensity);
  };

  const handleLogElapsed = async () => {
    if (isClassifying) return;
    const committedMinutes = Math.max(
      1,
      Math.min(720, Math.round(elapsedSeconds / 60)),
    );
    const task = draftTaskName.trim() || 'Studying';
    await onLogActivity(task, committedMinutes, intensity);
    onResetFocusTimer();
  };

  const activeModeLabel = isFocusTimerRunning
    ? 'LIVE PULSE'
    : selectedSessionId === null
      ? 'COMBINED LTP'
      : 'SESSION VIEW';

  return (
    <aside
      aria-label="Activity Logger and Session Timeline"
      className="pointer-events-auto flex max-h-[42vh] w-full flex-col gap-3 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#070b14]/75 p-4 shadow-2xl backdrop-blur-md md:max-h-[calc(100vh-6.5rem)] md:w-72 lg:w-80 neuro-scroll"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 shadow-[0_0_14px_rgba(0,240,255,0.22)]">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-wider text-slate-100">
              NEUROPULSE <span className="text-cyan-400">3D</span>
            </h1>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  isFocusTimerRunning
                    ? 'animate-ping bg-amber-400'
                    : 'bg-cyan-400'
                }`}
              />
              <span className="font-mono text-[10px] tracking-widest text-cyan-300/85">
                {activeModeLabel}
              </span>
              {hasGeminiKey && (
                <span className="rounded bg-violet-500/20 px-1 py-0.5 font-mono text-[9px] text-violet-300">
                  AI
                </span>
              )}
              <span
                data-testid="cloud-sync-badge"
                title={`Supabase sync: ${syncStatus}`}
                className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-mono text-[9px] ${
                  syncStatus === 'synced'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : syncStatus === 'connecting'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {syncStatus === 'synced' ? (
                  <Cloud className="h-2.5 w-2.5" />
                ) : (
                  <CloudOff className="h-2.5 w-2.5" />
                )}
                {syncStatus === 'synced'
                  ? 'DB'
                  : syncStatus === 'connecting'
                    ? '...'
                    : 'Local'}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="settings-btn"
          onClick={onOpenSettings}
          title="Classifier & Gemini API Settings"
          aria-label="Open settings"
          className="rounded-lg border border-slate-700/70 bg-slate-900/70 p-2 text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-300"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Mode Switcher: Log Activity / Habits / ML & RAG */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#04070f]/90 p-1">
        <button
          type="button"
          data-testid="tab-log-btn"
          onClick={() => setActiveTab('log')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold transition ${
            activeTab === 'log'
              ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Log
        </button>
        <button
          type="button"
          data-testid="tab-habits-btn"
          onClick={() => setActiveTab('habits')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold transition ${
            activeTab === 'habits'
              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <CheckSquare className="h-3 w-3" />
          Habits {doneTodayCount}/{habitSummaries.length}
        </button>
        <button
          type="button"
          data-testid="tab-ml-btn"
          onClick={() => setActiveTab('ml')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold transition ${
            activeTab === 'ml'
              ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40'
              : 'text-slate-400 hover:text-slate-200'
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
          goals={goals}
          onAddGoal={onAddGoal}
          onLogGoalProgress={onLogGoalProgress}
          onDeleteGoal={onDeleteGoal}
        />
      ) : (
        <>
      {/* Activity Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div>
          <label
            htmlFor="task-name-input"
            className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400"
          >
            Cognitive Activity
          </label>
          <input
            id="task-name-input"
            data-testid="task-name-input"
            type="text"
            value={draftTaskName}
            onChange={(e) => onChangeDraftTaskName(e.target.value)}
            placeholder="Studying, Debugging, Guitar, Chess..."
            className="w-full rounded-xl border border-slate-700/80 bg-[#04070f]/90 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-cyan-400/70 focus:ring-1 focus:ring-cyan-400/40"
          />

          {/* Quick-fill preset chips */}
          <div className="mt-2 flex flex-wrap gap-1.5">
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
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                    isMatch
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration + Intensity */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="duration-input"
              className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              <Clock className="h-3 w-3 text-cyan-400" />
              Minutes
            </label>
            <input
              id="duration-input"
              data-testid="duration-input"
              type="number"
              min={1}
              max={720}
              value={durationInput}
              onChange={(e) => setDurationInput(e.target.value)}
              onBlur={() => setDurationInput(String(clampedDuration))}
              className="w-full rounded-xl border border-slate-700/80 bg-[#04070f]/90 px-3 py-1.5 font-mono text-xs text-slate-100 outline-none transition focus:border-cyan-400/70"
            />
          </div>

          <div>
            <span className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Flame className="h-3 w-3 text-amber-400" />
              Intensity
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/80 bg-[#04070f]/90 p-0.5">
              <button
                type="button"
                data-testid="intensity-low"
                onClick={() => setIntensity('low')}
                className={`rounded-lg py-1 text-[11px] font-medium transition ${
                  intensity === 'low'
                    ? 'bg-slate-700/90 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Low
              </button>
              <button
                type="button"
                data-testid="intensity-deep-flow"
                onClick={() => setIntensity('deep_flow')}
                className={`rounded-lg py-1 text-[11px] font-medium transition ${
                  intensity === 'deep_flow'
                    ? 'bg-violet-500/30 text-violet-200 ring-1 ring-violet-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Deep Flow
              </button>
            </div>
          </div>
        </div>

        {/* Live Focus Timer */}
        <div className="rounded-xl border border-cyan-500/15 bg-[#04070f]/80 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Live Focus Timer
              </div>
              <div
                data-testid="focus-timer-readout"
                className={`font-mono text-lg font-semibold tracking-wider ${
                  isFocusTimerRunning ? 'text-amber-300' : 'text-cyan-300'
                }`}
              >
                {formatTimer(elapsedSeconds)}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="focus-timer-toggle"
                onClick={onToggleFocusTimer}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  isFocusTimerRunning
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-cyan-500/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                }`}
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
                title="Commit elapsed minutes (min 1m)"
                className="rounded-lg border border-violet-500/40 bg-violet-500/20 px-2.5 py-1.5 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/30 disabled:opacity-50"
              >
                Log Elapsed
              </button>
            </div>
          </div>
        </div>

        {/* Submit & Clear / Restore Actions */}
        <div className="flex flex-col gap-1.5">
          <button
            type="submit"
            data-testid="log-activity-btn"
            disabled={isClassifying}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-gradient-to-r from-cyan-500/25 via-sky-500/20 to-violet-500/25 px-3 py-2 text-xs font-semibold text-cyan-100 shadow-[0_0_20px_rgba(0,240,255,0.18)] transition hover:border-cyan-300/70 hover:from-cyan-500/35 hover:to-violet-500/35 disabled:opacity-60"
          >
            {isClassifying ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                Mapping Connectome...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Log Activity
              </>
            )}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="clear-sessions-btn"
              onClick={onClearSessions}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
            >
              <Trash2 className="h-3 w-3" />
              Clear / New Session
            </button>

            {sessions.length === 0 && (
              <button
                type="button"
                data-testid="restore-demo-btn"
                onClick={onRestoreDemo}
                className="flex items-center justify-center gap-1 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-500/20"
              >
                <RotateCcw className="h-3 w-3" />
                Restore Demo
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Timeline / Session Switcher */}
      <div className="border-t border-cyan-500/15 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <Activity className="h-3 w-3 text-cyan-400" />
            Timeline / Switcher
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            data-testid="timeline-combined"
            onClick={() => onSelectSession(null)}
            className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-left text-xs transition ${
              selectedSessionId === null
                ? 'border-cyan-400/60 bg-cyan-500/18 text-cyan-100 shadow-[0_0_14px_rgba(0,240,255,0.16)]'
                : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="font-medium">Combined LTP</span>
            <span className="font-mono text-[10px] text-cyan-300/80">
              ALL ({sessions.reduce((acc, s) => acc + s.durationMinutes, 0)}m)
            </span>
          </button>

          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 px-3 py-2 text-center text-[11px] text-slate-500">
              Resting baseline. Log a task or start Focus Timer.
            </div>
          ) : (
            sessions.map((session, idx) => {
              const isSelected = selectedSessionId === session.id;
              return (
                <button
                  key={session.id}
                  type="button"
                  data-testid={`timeline-session-${idx}`}
                  onClick={() => onSelectSession(session.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                    isSelected
                      ? 'border-violet-400/60 bg-violet-500/20 text-violet-100 shadow-[0_0_14px_rgba(168,85,247,0.2)]'
                      : 'border-slate-800/90 bg-slate-950/60 text-slate-300 hover:border-cyan-500/30'
                  }`}
                >
                  <div className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{session.taskName}</span>
                    <span className="ml-1 font-mono text-[11px] text-slate-400">
                      · {session.durationMinutes}m
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                      session.intensity === 'deep_flow'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {session.intensity === 'deep_flow' ? 'Flow' : 'Low'}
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
