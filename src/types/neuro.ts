export type BrainRegionId =
  | 'dlpfc_left'
  | 'dlpfc_right'
  | 'broca_left'
  | 'prefrontal_assoc_right'
  | 'mpfc_dmn'
  | 'acc'
  | 'motor_left'
  | 'motor_right'
  | 'somatosensory_left'
  | 'somatosensory_right'
  | 'angular_left'
  | 'tpj_right'
  | 'pcc_precuneus'
  | 'wernicke_left'
  | 'auditory_right'
  | 'occipital_bilateral'
  | 'hippocampus'
  | 'amygdala'
  | 'basal_ganglia'
  | 'nucleus_accumbens'
  | 'thalamus'
  | 'cerebellum'
  | 'brainstem'
  | 'corpus_callosum';

export type Hemisphere = 'left' | 'right' | 'bilateral';
export type BrainLobe =
  | 'frontal'
  | 'parietal'
  | 'temporal'
  | 'occipital'
  | 'limbic'
  | 'subcortical'
  | 'cerebellum'
  | 'brainstem';
export type FunctionalNetwork =
  | 'Central Executive (CEN)'
  | 'Default Mode (DMN)'
  | 'Salience'
  | 'Sensorimotor'
  | 'Auditory / Language'
  | 'Limbic / Reward'
  | 'Visual';

export type CognitiveIntensity = 'low' | 'deep_flow';
export type HabitPolarity = 'positive' | 'negative';
export type ActivityDomain =
  | 'analytical'
  | 'musical'
  | 'physical'
  | 'creative'
  | 'mindfulness'
  | 'social'
  | 'visual_spatial'
  | 'mixed';

export type CameraPreset =
  | 'connectome'
  | 'frontal'
  | 'temporal'
  | 'parietal'
  | 'occipital'
  | 'cerebellum';

export interface BrainRegion {
  id: BrainRegionId;
  name: string;
  shortName: string;
  lobe: BrainLobe;
  hemisphere: Hemisphere;
  brodmannAreas: string[];
  network: FunctionalNetwork;
  allenStructure: string;
  description: string;
  /** Three.js scene coordinate center (MNI-152 transformed) */
  position: [number, number, number];
  /** Bioluminescent signature color hex */
  color: '#00f0ff' | '#a855f7' | '#fbbf24';
  isSubcortical: boolean;
}

export interface NeuralPathway {
  id: string;
  name: string;
  from: BrainRegionId;
  to: BrainRegionId;
  /** Interior Catmull-Rom control points in Three.js scene space (endpoints come from BRAIN_REGIONS[from/to].position) */
  waypoints: [number, number, number][];
  color: '#00f0ff' | '#a855f7' | '#fbbf24';
  tractAnatomy: string;
}

export interface TaskMappingResult {
  domain: ActivityDomain;
  /** Map of active region ID to normalized activation weight [0.2 .. 1.0] */
  regionWeights: Partial<Record<BrainRegionId, number>>;
  /** Brief scientific explanation per region for interactive tooltips */
  regionRationales: Partial<Record<BrainRegionId, string>>;
  summary: string;
  source: 'preset' | 'local-classifier' | 'gemini' | 'local-fallback';
}

export interface ActivitySession {
  id: string;
  taskName: string;
  durationMinutes: number;
  intensity: CognitiveIntensity;
  timestamp: string; // ISO-8601
  dateKey: string; // YYYY-MM-DD local date
  mapping: TaskMappingResult;
  habitId?: string | null;
  notes?: string;
  polarity?: HabitPolarity;
}

export type CloudSyncStatus = 'offline' | 'connecting' | 'synced' | 'error';

export interface HabitDefinition {
  id: string;
  slug: string;
  name: string;
  defaultDurationMinutes: number;
  defaultIntensity: CognitiveIntensity;
  targetDaysPerWeek: number;
  color: '#00f0ff' | '#a855f7' | '#fbbf24' | '#f43f5e' | '#34d399';
  sortOrder: number;
  polarity: HabitPolarity;
}

export interface DailyBalancePoint {
  dateKey: string;
  label: string;
  positiveMinutes: number;
  negativeMinutes: number;
  netMinutes: number;
  accuracyPct: number;
}

export interface AccuracyMetrics {
  todayPositiveMinutes: number;
  todayNegativeMinutes: number;
  todayNetMinutes: number;
  todayPositiveDone: number;
  todayPositiveTarget: number;
  todayAccuracyPct: number;
  weeklyPositiveMinutes: number;
  weeklyNegativeMinutes: number;
  weeklyNetMinutes: number;
  weeklyAccuracyPct: number;
  dailySeries: DailyBalancePoint[];
}

export interface HabitDailyAvgItem {
  id: string;
  name: string;
  polarity: HabitPolarity;
  total7dMinutes: number;
  dailyAvgMinutes: number;
  activeDayAvgMinutes: number;
  activeDays: number;
}

export interface PolarityDailyAverageSummary {
  polarity: HabitPolarity;
  total7dMinutes: number;
  dailyAvg7d: number;
  activeDayAvg: number;
  activeDays: number;
  dailyPoints: Array<{ dateKey: string; label: string; minutes: number }>;
  habits: HabitDailyAvgItem[];
}

export interface HabitDayStatus {
  dateKey: string;
  label: string;
  completed: boolean;
  minutes: number;
}

export interface HabitSummary {
  habit: HabitDefinition;
  completedToday: boolean;
  todayMinutes: number;
  totalMinutes: number;
  totalSessions: number;
  currentStreak: number;
  daysThisWeek: number;
  last7Days: HabitDayStatus[];
}

export type GoalKind = 'book' | 'video' | 'skill' | 'custom';

export interface GoalProgressLog {
  dateKey: string;
  amount: number;
  note?: string;
}

export interface LearningGoal {
  id: string;
  habitId?: string | null;
  title: string;
  kind: GoalKind;
  unit: string;
  targetAmount: number;
  completedAmount: number;
  baselineDailyRate: number;
  logs: GoalProgressLog[];
  createdAt: string;
  updatedAt: string;
}

export interface GoalPrediction {
  remaining: number;
  percentComplete: number;
  learnedDailyRate: number;
  olsSlope: number;
  rSquared: number;
  modelMode: 'baseline' | 'ewma-blend' | 'ols-regression';
  trendLabel: 'accelerating' | 'steady' | 'slowing';
  predictedDaysRemaining: number | null;
  predictedFinishDateKey: string | null;
  predictedFinishLabel: string;
  faster20DaysSaved: number;
  confidencePct: number;
  expectedOutcomeNote: string;
}

export interface HabitOutcomePrediction {
  weeklyFrequency: number;
  avgMinutesPerSession: number;
  projectedSessions30d: number;
  projectedHours30d: number;
  projectedHours90d: number;
  masteryStage:
    | 'Initiation'
    | 'Consolidating'
    | 'Myelinating'
    | 'Automated Flow';
  trendLabel: 'accelerating' | 'steady' | 'slowing';
  confidencePct: number;
  outcomeForecast: string;
}

export interface NeuroCorpusChunk {
  id: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi?: string;
  url: string;
  sourceType: 'paper' | 'atlas';
  regions: BrainRegionId[];
  domains: ActivityDomain[];
  keywords: string[];
  summary: string;
}

export interface RetrievedEvidence {
  chunk: NeuroCorpusChunk;
  score: number;
  matchedTerms: string[];
}

export interface RegionNeuroState {
  regionId: BrainRegionId;
  synapticStrength: number; // Cumulative LTP [0.15 .. 3.0]
  currentActivation: number; // Active view weight [0 .. 1]
  activationPolarity?: 'positive' | 'negative' | 'none';
  sessionCount: number;
  rationale: string;
}

export interface PathwayNeuroState {
  pathwayId: string;
  strength: number; // [0.15 .. 2.5]
  active: boolean;
  polarity?: 'positive' | 'negative' | 'none';
  pulseSpeed: number;
}

export interface DailyGrowthPoint {
  dateKey: string;
  label: string;
  ltpIndex: number; // 0..100
  minutes: number;
}

export interface NeuroTelemetry {
  overallScore: number; // 0..100
  scoreBreakdown: {
    volumeScore: number; // 0..40
    diversityScore: number; // 0..35
    consistencyScore: number; // 0..25
  };
  hemisphereBalance: {
    leftPct: number; // 0..100
    rightPct: number; // 100 - leftPct
  };
  activeBrodmannAreas: string[];
  dominantNetwork: FunctionalNetwork | 'Resting State';
  totalMinutes: number;
  deepFlowMinutes: number;
  sparkline: DailyGrowthPoint[];
}

export interface PersistedNeuroStore {
  version: 1;
  sessions: ActivitySession[];
  seeded: boolean;
}
