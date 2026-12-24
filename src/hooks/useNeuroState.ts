import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearNeuroStore,
  computePathwayStates,
  computeRegionStates,
  computeTelemetry,
  createDemoSessions,
  formatLocalDateKey,
  loadNeuroStore,
  saveNeuroStore,
} from '../services/neuroplasticity';
import {
  computeAccuracyMetrics,
  computeHabitSummaries,
  DEFAULT_HABITS,
  slugifyHabitName,
} from '../services/habits';
import { predictHabitOutcome } from '../services/habitML';
import {
  clearRemoteSessions,
  deleteRemoteGoal,
  deleteRemoteHabit,
  deleteRemoteSession,
  fetchRemoteGoals,
  fetchRemoteHabits,
  fetchRemoteSessions,
  insertRemoteGoal,
  insertRemoteHabit,
  insertRemoteSession,
  isRemoteSyncEnabled,
  subscribeNeuroRealtime,
  updateRemoteGoalProgress,
} from '../services/neuroSupabase';
import {
  classifyTask,
  classifyTaskLocal,
  GEMINI_API_KEY_STORAGE_KEY,
} from '../services/taskClassifier';
import type {
  AccuracyMetrics,
  ActivitySession,
  BrainRegionId,
  CameraPreset,
  CloudSyncStatus,
  CognitiveIntensity,
  GoalKind,
  HabitDefinition,
  HabitOutcomePrediction,
  HabitPolarity,
  HabitSummary,
  LearningGoal,
  NeuroTelemetry,
  PathwayNeuroState,
  RegionNeuroState,
} from '../types/neuro';

const HABITS_STORAGE_KEY = 'neuropulse_habits_v1';
const GOALS_STORAGE_KEY = 'neuropulse_goals_v1';

function readStoredGeminiKey(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY) ?? '';
    }
  } catch {
    // Ignore storage access errors
  }
  return '';
}

function writeStoredGeminiKey(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const trimmed = key.trim();
      if (trimmed) {
        localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

function loadLocalHabits(): HabitDefinition[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(HABITS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as HabitDefinition[];
        }
      }
    }
  } catch {
    // Fall back to default habits
  }
  return DEFAULT_HABITS;
}

function saveLocalHabits(habits: HabitDefinition[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HABITS_STORAGE_KEY, JSON.stringify(habits));
    }
  } catch {
    // Ignore storage access errors
  }
}

function loadLocalGoals(): LearningGoal[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(GOALS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed as LearningGoal[];
        }
      }
    }
  } catch {
    // Fall back to empty goals
  }
  return [];
}

function saveLocalGoals(goals: LearningGoal[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
    }
  } catch {
    // Ignore storage access errors
  }
}

function createId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `np-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface NeuroStateApi {
  sessions: ActivitySession[];
  inspectedSessions: ActivitySession[];
  habits: HabitDefinition[];
  habitSummaries: HabitSummary[];
  habitPredictions: Record<string, HabitOutcomePrediction>;
  accuracyMetrics: AccuracyMetrics;
  goals: LearningGoal[];
  syncStatus: CloudSyncStatus;
  selectedSessionId: string | null;
  setSelectedSessionId: (id: string | null) => void;
  selectedRegionId: BrainRegionId | null;
  setSelectedRegionId: (id: BrainRegionId | null) => void;
  cameraPreset: CameraPreset;
  cameraPresetTrigger: number;
  selectCameraPreset: (preset: CameraPreset) => void;
  autoRotate: boolean;
  setAutoRotate: React.Dispatch<React.SetStateAction<boolean>>;
  geminiApiKey: string;
  saveGeminiApiKey: (key: string) => void;
  isClassifying: boolean;
  draftTaskName: string;
  setDraftTaskName: (name: string) => void;
  isFocusTimerRunning: boolean;
  elapsedSeconds: number;
  toggleFocusTimer: () => void;
  resetFocusTimer: () => void;
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  pathwayStates: Record<string, PathwayNeuroState>;
  telemetry: NeuroTelemetry;
  logActivity: (
    taskName: string,
    durationMinutes: number,
    intensity: CognitiveIntensity,
    options?: {
      habitId?: string | null;
      notes?: string;
      polarity?: HabitPolarity;
    },
  ) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  addHabit: (input: {
    name: string;
    defaultDurationMinutes: number;
    defaultIntensity: CognitiveIntensity;
    targetDaysPerWeek: number;
    color: HabitDefinition['color'];
    polarity: HabitPolarity;
  }) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  addGoal: (input: {
    habitId?: string | null;
    title: string;
    kind: GoalKind;
    unit: string;
    targetAmount: number;
    completedAmount: number;
    baselineDailyRate: number;
  }) => Promise<void>;
  logGoalProgress: (
    goalId: string,
    amount: number,
    note?: string,
  ) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  clearSessions: () => void;
  restoreDemoSessions: () => void;
}

export function useNeuroState(): NeuroStateApi {
  const [sessions, setSessions] = useState<ActivitySession[]>(
    () => loadNeuroStore().sessions,
  );
  const [habits, setHabits] = useState<HabitDefinition[]>(() =>
    loadLocalHabits(),
  );
  const [goals, setGoals] = useState<LearningGoal[]>(() => loadLocalGoals());
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(() =>
    isRemoteSyncEnabled() ? 'connecting' : 'offline',
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );
  const [selectedRegionId, setSelectedRegionId] =
    useState<BrainRegionId | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('connectome');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() =>
    readStoredGeminiKey(),
  );
  const [isClassifying, setIsClassifying] = useState<boolean>(false);
  const [draftTaskName, setDraftTaskName] = useState<string>('');
  const [isFocusTimerRunning, setIsFocusTimerRunning] =
    useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [decayClock, setDecayClock] = useState<number>(() => Date.now());

  const remoteEnabled = isRemoteSyncEnabled();
  const suppressReloadRef = useRef<boolean>(false);

  // Tick every 60s so acute brain activation cools naturally back to resting baseline.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setDecayClock(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const pullFromSupabase = useCallback(async (isInitial: boolean) => {
    if (!remoteEnabled) return;
    if (isInitial) setSyncStatus('connecting');
    try {
      const [remoteHabits, remoteSessions, remoteGoals] = await Promise.all([
        fetchRemoteHabits(),
        fetchRemoteSessions(),
        fetchRemoteGoals(),
      ]);

      if (remoteHabits.length > 0) {
        setHabits(remoteHabits);
        saveLocalHabits(remoteHabits);
      }

      if (remoteGoals.length > 0 || !isInitial) {
        setGoals(remoteGoals);
        saveLocalGoals(remoteGoals);
      }

      if (remoteSessions.length > 0 || !isInitial) {
        setSessions(remoteSessions);
        saveNeuroStore({
          version: 1,
          sessions: remoteSessions,
          seeded: true,
        });
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, [remoteEnabled]);

  useEffect(() => {
    if (!remoteEnabled) return;
    void pullFromSupabase(true);
    const unsubscribe = subscribeNeuroRealtime(() => {
      if (suppressReloadRef.current) return;
      void pullFromSupabase(false);
    });
    return unsubscribe;
  }, [remoteEnabled, pullFromSupabase]);

  useEffect(() => {
    if (!isFocusTimerRunning) return;
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isFocusTimerRunning]);

  const selectCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetTrigger((prev) => prev + 1);
  }, []);

  const saveGeminiApiKey = useCallback((key: string) => {
    const trimmed = key.trim();
    setGeminiApiKey(trimmed);
    writeStoredGeminiKey(trimmed);
  }, []);

  const toggleFocusTimer = useCallback(() => {
    setIsFocusTimerRunning((prev) => !prev);
  }, []);

  const resetFocusTimer = useCallback(() => {
    setIsFocusTimerRunning(false);
    setElapsedSeconds(0);
  }, []);

  const inspectedSessions = useMemo(() => {
    if (selectedSessionId === null) {
      return sessions;
    }
    return sessions.filter((s) => s.id === selectedSessionId);
  }, [sessions, selectedSessionId]);

  const previewMapping = useMemo(() => {
    if (isFocusTimerRunning && inspectedSessions.length === 0) {
      return classifyTaskLocal(draftTaskName.trim() || 'Studying');
    }
    return null;
  }, [isFocusTimerRunning, inspectedSessions.length, draftTaskName]);

  const regionStates = useMemo(
    () =>
      computeRegionStates(sessions, inspectedSessions, previewMapping, {
        ignoreDecay: selectedSessionId !== null,
        now: new Date(decayClock),
      }),
    [sessions, inspectedSessions, previewMapping, selectedSessionId, decayClock],
  );

  const pathwayStates = useMemo(
    () => computePathwayStates(regionStates),
    [regionStates],
  );

  const telemetry = useMemo(
    () => computeTelemetry(sessions, inspectedSessions),
    [sessions, inspectedSessions],
  );

  const habitSummaries = useMemo(
    () => computeHabitSummaries(habits, sessions, new Date(decayClock)),
    [habits, sessions, decayClock],
  );

  const accuracyMetrics = useMemo(
    () => computeAccuracyMetrics(habits, sessions, new Date(decayClock)),
    [habits, sessions, decayClock],
  );

  const habitPredictions = useMemo(() => {
    const map: Record<string, HabitOutcomePrediction> = {};
    for (const s of habitSummaries) {
      map[s.habit.id] = predictHabitOutcome(s);
    }
    return map;
  }, [habitSummaries]);

  const logActivity = useCallback(
    async (
      taskName: string,
      durationMinutes: number,
      intensity: CognitiveIntensity,
      options?: {
        habitId?: string | null;
        notes?: string;
        polarity?: HabitPolarity;
      },
    ) => {
      const cleanName = taskName.trim() || 'Studying';
      const clampedDuration = Math.max(
        1,
        Math.min(
          720,
          Math.round(Number.isFinite(durationMinutes) ? durationMinutes : 25),
        ),
      );
      const polarity: HabitPolarity = options?.polarity ?? 'positive';

      setIsClassifying(true);
      try {
        const mapping = await classifyTask(cleanName, geminiApiKey);
        const now = new Date();
        const optimistic: ActivitySession = {
          id: createId(),
          habitId: options?.habitId ?? null,
          taskName: cleanName,
          durationMinutes: clampedDuration,
          intensity,
          timestamp: now.toISOString(),
          dateKey: formatLocalDateKey(now),
          notes: options?.notes?.trim() || undefined,
          mapping,
          polarity,
        };

        let savedSession = optimistic;
        if (remoteEnabled) {
          suppressReloadRef.current = true;
          try {
            savedSession = await insertRemoteSession(optimistic);
            setSyncStatus('synced');
          } catch {
            setSyncStatus('error');
          } finally {
            window.setTimeout(() => {
              suppressReloadRef.current = false;
            }, 400);
          }
        }

        setSessions((prev) => {
          const next = [...prev, savedSession];
          saveNeuroStore({
            version: 1,
            sessions: next,
            seeded: true,
          });
          return next;
        });
        setSelectedSessionId(null);
      } finally {
        setIsClassifying(false);
      }
    },
    [geminiApiKey, remoteEnabled],
  );

  const deleteSession = useCallback(
    async (id: string) => {
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        saveNeuroStore({
          version: 1,
          sessions: next,
          seeded: true,
        });
        return next;
      });
      setSelectedSessionId((prev) => (prev === id ? null : prev));

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          await deleteRemoteSession(id);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }
    },
    [remoteEnabled],
  );

  const addHabit = useCallback(
    async (input: {
      name: string;
      defaultDurationMinutes: number;
      defaultIntensity: CognitiveIntensity;
      targetDaysPerWeek: number;
      color: HabitDefinition['color'];
      polarity: HabitPolarity;
    }) => {
      const cleanName = input.name.trim();
      if (!cleanName) return;

      const sortOrder = habits.length + 1;
      let created: HabitDefinition = {
        id: `local-habit-${slugifyHabitName(cleanName)}-${Date.now()}`,
        slug: `${slugifyHabitName(cleanName) || 'habit'}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        defaultDurationMinutes: input.defaultDurationMinutes,
        defaultIntensity: input.defaultIntensity,
        targetDaysPerWeek: input.targetDaysPerWeek,
        color: input.color,
        sortOrder,
        polarity: input.polarity,
      };

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          created = await insertRemoteHabit({ ...input, name: cleanName, sortOrder });
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }

      setHabits((prev) => {
        const next = [...prev, created];
        saveLocalHabits(next);
        return next;
      });
    },
    [habits.length, remoteEnabled],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      setHabits((prev) => {
        const next = prev.filter((h) => h.id !== id);
        saveLocalHabits(next);
        return next;
      });

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          await deleteRemoteHabit(id);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }
    },
    [remoteEnabled],
  );

  const addGoal = useCallback(
    async (input: {
      habitId?: string | null;
      title: string;
      kind: GoalKind;
      unit: string;
      targetAmount: number;
      completedAmount: number;
      baselineDailyRate: number;
    }) => {
      const nowIso = new Date().toISOString();
      const todayKey = formatLocalDateKey();
      const initialLogs =
        input.completedAmount > 0
          ? [{ dateKey: todayKey, amount: input.completedAmount, note: 'Starting progress' }]
          : [];

      let created: LearningGoal = {
        id: `local-goal-${createId()}`,
        habitId: input.habitId ?? null,
        title: input.title.trim(),
        kind: input.kind,
        unit: input.unit.trim() || 'units',
        targetAmount: input.targetAmount,
        completedAmount: input.completedAmount,
        baselineDailyRate: input.baselineDailyRate,
        logs: initialLogs,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          created = await insertRemoteGoal({
            ...input,
            logs: initialLogs,
          });
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }

      setGoals((prev) => {
        const next = [created, ...prev];
        saveLocalGoals(next);
        return next;
      });
    },
    [remoteEnabled],
  );

  const logGoalProgress = useCallback(
    async (goalId: string, amount: number, note?: string) => {
      const existing = goals.find((g) => g.id === goalId);
      if (!existing) return;
      const dateKey = formatLocalDateKey();
      const nextCompleted = Math.min(
        existing.targetAmount,
        Math.round((existing.completedAmount + amount) * 100) / 100,
      );
      const nextLogs = [
        ...existing.logs,
        { dateKey, amount, ...(note ? { note } : {}) },
      ];
      const nowIso = new Date().toISOString();

      setGoals((prev) => {
        const next = prev.map((g) =>
          g.id === goalId
            ? { ...g, completedAmount: nextCompleted, logs: nextLogs, updatedAt: nowIso }
            : g,
        );
        saveLocalGoals(next);
        return next;
      });

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          const updated = await updateRemoteGoalProgress(
            goalId,
            nextCompleted,
            nextLogs,
          );
          setGoals((prev) => {
            const next = prev.map((g) => (g.id === goalId ? updated : g));
            saveLocalGoals(next);
            return next;
          });
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }
    },
    [goals, remoteEnabled],
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      setGoals((prev) => {
        const next = prev.filter((g) => g.id !== id);
        saveLocalGoals(next);
        return next;
      });

      if (remoteEnabled) {
        suppressReloadRef.current = true;
        try {
          await deleteRemoteGoal(id);
          setSyncStatus('synced');
        } catch {
          setSyncStatus('error');
        } finally {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        }
      }
    },
    [remoteEnabled],
  );

  const clearSessions = useCallback(() => {
    clearNeuroStore();
    setSessions([]);
    setSelectedSessionId(null);
    setSelectedRegionId(null);
    setIsFocusTimerRunning(false);
    setElapsedSeconds(0);

    if (remoteEnabled) {
      suppressReloadRef.current = true;
      void clearRemoteSessions()
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'))
        .finally(() => {
          window.setTimeout(() => {
            suppressReloadRef.current = false;
          }, 400);
        });
    }
  }, [remoteEnabled]);

  const restoreDemoSessions = useCallback(() => {
    const demo = createDemoSessions();
    saveNeuroStore({
      version: 1,
      sessions: demo,
      seeded: true,
    });
    setSessions(demo);
    setSelectedSessionId(null);
    setSelectedRegionId(null);
  }, []);

  return {
    sessions,
    inspectedSessions,
    habits,
    habitSummaries,
    habitPredictions,
    accuracyMetrics,
    goals,
    syncStatus,
    selectedSessionId,
    setSelectedSessionId,
    selectedRegionId,
    setSelectedRegionId,
    cameraPreset,
    cameraPresetTrigger,
    selectCameraPreset,
    autoRotate,
    setAutoRotate,
    geminiApiKey,
    saveGeminiApiKey,
    isClassifying,
    draftTaskName,
    setDraftTaskName,
    isFocusTimerRunning,
    elapsedSeconds,
    toggleFocusTimer,
    resetFocusTimer,
    regionStates,
    pathwayStates,
    telemetry,
    logActivity,
    deleteSession,
    addHabit,
    deleteHabit,
    addGoal,
    logGoalProgress,
    deleteGoal,
    clearSessions,
    restoreDemoSessions,
  };
}
