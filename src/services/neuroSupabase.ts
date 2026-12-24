import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { slugifyHabitName } from './habits';
import type {
  ActivitySession,
  CognitiveIntensity,
  GoalKind,
  GoalProgressLog,
  HabitDefinition,
  HabitPolarity,
  LearningGoal,
  TaskMappingResult,
} from '../types/neuro';

interface HabitRow {
  id: string;
  slug: string;
  name: string;
  default_duration_minutes: number;
  default_intensity: CognitiveIntensity;
  target_days_per_week: number;
  color: string;
  sort_order: number;
  polarity?: HabitPolarity;
}

interface SessionRow {
  id: string;
  habit_id: string | null;
  task_name: string;
  duration_minutes: number;
  intensity: CognitiveIntensity;
  date_key: string;
  notes: string | null;
  mapping: TaskMappingResult;
  created_at: string;
  polarity?: HabitPolarity;
}

interface GoalRow {
  id: string;
  habit_id: string | null;
  title: string;
  kind: GoalKind;
  unit: string;
  target_amount: number | string;
  completed_amount: number | string;
  baseline_daily_rate: number | string;
  logs: GoalProgressLog[] | null;
  created_at: string;
  updated_at: string;
}

function rowToGoal(row: GoalRow): LearningGoal {
  return {
    id: row.id,
    habitId: row.habit_id,
    title: row.title,
    kind: row.kind,
    unit: row.unit,
    targetAmount: Number(row.target_amount) || 0,
    completedAmount: Number(row.completed_amount) || 0,
    baselineDailyRate: Number(row.baseline_daily_rate) || 1,
    logs: Array.isArray(row.logs) ? row.logs : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const VALID_COLORS = new Set<HabitDefinition['color']>([
  '#00f0ff',
  '#a855f7',
  '#fbbf24',
  '#f43f5e',
  '#34d399',
]);

function normalizeColor(raw: string): HabitDefinition['color'] {
  return VALID_COLORS.has(raw as HabitDefinition['color'])
    ? (raw as HabitDefinition['color'])
    : '#34d399';
}

function rowToHabit(row: HabitRow): HabitDefinition {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    defaultDurationMinutes: row.default_duration_minutes,
    defaultIntensity: row.default_intensity,
    targetDaysPerWeek: row.target_days_per_week,
    color: normalizeColor(row.color),
    sortOrder: row.sort_order,
    polarity: row.polarity === 'negative' ? 'negative' : 'positive',
  };
}

function rowToSession(row: SessionRow): ActivitySession {
  return {
    id: row.id,
    habitId: row.habit_id,
    taskName: row.task_name,
    durationMinutes: row.duration_minutes,
    intensity: row.intensity,
    dateKey: row.date_key,
    notes: row.notes ?? undefined,
    mapping: row.mapping,
    timestamp: row.created_at,
    polarity: row.polarity === 'negative' ? 'negative' : 'positive',
  };
}

export function isRemoteSyncEnabled(): boolean {
  return isSupabaseConfigured();
}

export async function fetchRemoteHabits(): Promise<HabitDefinition[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('neuropulse_habits')
    .select(
      'id, slug, name, default_duration_minutes, default_intensity, target_days_per_week, color, sort_order, polarity',
    )
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as HabitRow[]).map(rowToHabit);
}

export async function fetchRemoteSessions(): Promise<ActivitySession[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('neuropulse_sessions')
    .select(
      'id, habit_id, task_name, duration_minutes, intensity, date_key, notes, mapping, created_at, polarity',
    )
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as SessionRow[]).map(rowToSession);
}

export async function insertRemoteSession(
  session: ActivitySession,
): Promise<ActivitySession> {
  const client = getSupabaseClient();
  if (!client) return session;
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      session.id,
    );
  const validHabitId =
    session.habitId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      session.habitId,
    )
      ? session.habitId
      : null;

  const payload = {
    ...(isUuid ? { id: session.id } : {}),
    habit_id: validHabitId,
    task_name: session.taskName,
    duration_minutes: session.durationMinutes,
    intensity: session.intensity,
    date_key: session.dateKey,
    notes: session.notes?.trim() || null,
    mapping: session.mapping,
    created_at: session.timestamp,
    polarity: session.polarity ?? 'positive',
  };

  const { data, error } = await client
    .from('neuropulse_sessions')
    .insert(payload)
    .select(
      'id, habit_id, task_name, duration_minutes, intensity, date_key, notes, mapping, created_at, polarity',
    )
    .single();

  if (error) throw new Error(error.message);
  return rowToSession(data as SessionRow);
}

export async function deleteRemoteSession(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('neuropulse_sessions')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function clearRemoteSessions(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('neuropulse_sessions')
    .delete()
    .not('id', 'is', null);
  if (error) throw new Error(error.message);
}

export async function insertRemoteHabit(input: {
  name: string;
  defaultDurationMinutes: number;
  defaultIntensity: CognitiveIntensity;
  targetDaysPerWeek: number;
  color: HabitDefinition['color'];
  sortOrder: number;
  polarity: HabitPolarity;
}): Promise<HabitDefinition> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is not configured.');
  }
  const baseSlug = slugifyHabitName(input.name) || 'habit';
  const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data, error } = await client
    .from('neuropulse_habits')
    .insert({
      slug: uniqueSlug,
      name: input.name.trim(),
      default_duration_minutes: Math.max(
        1,
        Math.min(720, Math.round(input.defaultDurationMinutes)),
      ),
      default_intensity: input.defaultIntensity,
      target_days_per_week: Math.max(
        1,
        Math.min(7, Math.round(input.targetDaysPerWeek)),
      ),
      color: input.color,
      sort_order: input.sortOrder,
      polarity: input.polarity,
    })
    .select(
      'id, slug, name, default_duration_minutes, default_intensity, target_days_per_week, color, sort_order, polarity',
    )
    .single();

  if (error) throw new Error(error.message);
  return rowToHabit(data as HabitRow);
}

export async function deleteRemoteHabit(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('neuropulse_habits')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchRemoteGoals(): Promise<LearningGoal[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('neuropulse_goals')
    .select(
      'id, habit_id, title, kind, unit, target_amount, completed_amount, baseline_daily_rate, logs, created_at, updated_at',
    )
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as GoalRow[]).map(rowToGoal);
}

export async function insertRemoteGoal(input: {
  habitId?: string | null;
  title: string;
  kind: GoalKind;
  unit: string;
  targetAmount: number;
  completedAmount: number;
  baselineDailyRate: number;
  logs: GoalProgressLog[];
}): Promise<LearningGoal> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase client is not configured.');
  const validHabitId =
    input.habitId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.habitId,
    )
      ? input.habitId
      : null;

  const { data, error } = await client
    .from('neuropulse_goals')
    .insert({
      habit_id: validHabitId,
      title: input.title.trim(),
      kind: input.kind,
      unit: input.unit.trim() || 'units',
      target_amount: input.targetAmount,
      completed_amount: input.completedAmount,
      baseline_daily_rate: input.baselineDailyRate,
      logs: input.logs,
    })
    .select(
      'id, habit_id, title, kind, unit, target_amount, completed_amount, baseline_daily_rate, logs, created_at, updated_at',
    )
    .single();

  if (error) throw new Error(error.message);
  return rowToGoal(data as GoalRow);
}

export async function updateRemoteGoalProgress(
  id: string,
  completedAmount: number,
  logs: GoalProgressLog[],
): Promise<LearningGoal> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase client is not configured.');
  const { data, error } = await client
    .from('neuropulse_goals')
    .update({
      completed_amount: completedAmount,
      logs,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(
      'id, habit_id, title, kind, unit, target_amount, completed_amount, baseline_daily_rate, logs, created_at, updated_at',
    )
    .single();

  if (error) throw new Error(error.message);
  return rowToGoal(data as GoalRow);
}

export async function deleteRemoteGoal(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client
    .from('neuropulse_goals')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export function subscribeNeuroRealtime(onChange: () => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const channel = client
    .channel('neuropulse-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'neuropulse_sessions' },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'neuropulse_habits' },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'neuropulse_goals' },
      onChange,
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
