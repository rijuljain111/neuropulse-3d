import {
  ACTIVITY_PRESETS,
  BRAIN_REGIONS,
  type ActivityPresetKey,
} from '../data/brainAtlas';
import {
  buildRagGroundedContext,
  retrieveNeuroEvidence,
} from './neuroRag';
import type {
  ActivityDomain,
  BrainRegionId,
  TaskMappingResult,
} from '../types/neuro';

export const GEMINI_API_KEY_STORAGE_KEY = 'neuropulse_gemini_api_key';

const VALID_REGION_IDS = new Set<BrainRegionId>(
  Object.keys(BRAIN_REGIONS) as BrainRegionId[],
);

const VALID_DOMAINS = new Set<ActivityDomain>([
  'analytical',
  'musical',
  'physical',
  'creative',
  'mindfulness',
  'social',
  'visual_spatial',
  'mixed',
]);

interface DomainTemplate {
  domain: ActivityDomain;
  regionWeights: Partial<Record<BrainRegionId, number>>;
  rationaleBuilders: Partial<Record<BrainRegionId, (task: string) => string>>;
  summaryBuilder: (task: string) => string;
}

const DOMAIN_TEMPLATES: Record<ActivityDomain, DomainTemplate> = {
  analytical: {
    domain: 'analytical',
    regionWeights: {
      dlpfc_left: 0.96,
      angular_left: 0.91,
      hippocampus: 0.89,
      acc: 0.87,
      broca_left: 0.77,
      wernicke_left: 0.74,
      thalamus: 0.68,
    },
    rationaleBuilders: {
      dlpfc_left: (t) =>
        `Drives working-memory manipulation and structured problem solving for "${t}" (BA 9/46).`,
      angular_left: (t) =>
        `Integrates symbolic logic, quantitative concepts, and semantic retrieval during "${t}" (BA 39/40).`,
      hippocampus: (t) =>
        `Encodes analytical patterns and procedural knowledge from "${t}" into durable memory traces.`,
      acc: (t) =>
        `Monitors errors, cognitive conflict, and sustained attention throughout "${t}" (BA 24/32).`,
      broca_left: (t) =>
        `Parses formal syntax, inner verbal reasoning, and structured rules for "${t}" (BA 44/45).`,
      wernicke_left: (t) =>
        `Decodes technical terminology and conceptual definitions in "${t}" (BA 22).`,
      thalamus: (t) =>
        `Filters sensory distractions to keep prefrontal-parietal loops locked onto "${t}".`,
    },
    summaryBuilder: (t) =>
      `Analytical executive & hippocampal encoding network mapped for "${t}".`,
  },
  musical: {
    domain: 'musical',
    regionWeights: {
      motor_left: 0.94,
      motor_right: 0.94,
      cerebellum: 0.95,
      auditory_right: 0.92,
      corpus_callosum: 0.89,
      somatosensory_left: 0.8,
      somatosensory_right: 0.8,
      nucleus_accumbens: 0.76,
    },
    rationaleBuilders: {
      motor_left: (t) =>
        `Coordinates right-side fine motor execution and rhythmic phrasing during "${t}" (BA 4/6).`,
      motor_right: (t) =>
        `Drives left-side precision fingering and expressive articulation in "${t}" (BA 4/6).`,
      cerebellum: (t) =>
        `Maintains sub-millisecond rhythmic timing and predictive motor synchronization for "${t}".`,
      auditory_right: (t) =>
        `Processes harmonic intervals, pitch contour, and tonal timbre during "${t}" (BA 41/42).`,
      corpus_callosum: (t) =>
        `Synchronizes bimanual motor and auditory-analytic integration across hemispheres for "${t}".`,
      somatosensory_left: (t) =>
        `Relays right-hand tactile feedback and movement proprioception in "${t}" (BA 1/2/3).`,
      somatosensory_right: (t) =>
        `Tracks left-hand tactile precision and instrument contact during "${t}" (BA 1/2/3).`,
      nucleus_accumbens: (t) =>
        `Engages dopaminergic reward circuits in response to musical groove and resolution during "${t}".`,
    },
    summaryBuilder: (t) =>
      `Bilateral sensorimotor, cerebellar timing & right-auditory harmonic network mapped for "${t}".`,
  },
  physical: {
    domain: 'physical',
    regionWeights: {
      motor_left: 0.95,
      motor_right: 0.95,
      basal_ganglia: 0.93,
      cerebellum: 0.94,
      brainstem: 0.9,
      somatosensory_left: 0.78,
      somatosensory_right: 0.78,
      nucleus_accumbens: 0.73,
      thalamus: 0.71,
    },
    rationaleBuilders: {
      motor_left: (t) =>
        `Recruits high-output contralateral motor units and movement pacing for "${t}" (BA 4/6).`,
      motor_right: (t) =>
        `Balances bilateral locomotion and core posture control during "${t}" (BA 4/6).`,
      basal_ganglia: (t) =>
        `Gates kinetic vigor, automated movement sequences, and exertion drive in "${t}".`,
      cerebellum: (t) =>
        `Calibrates multi-joint coordination, balance, and dynamic trajectories during "${t}".`,
      brainstem: (t) =>
        `Upregulates reticular arousal and autonomic cardiorespiratory drive for "${t}".`,
      somatosensory_left: (t) =>
        `Processes contralateral kinesthetic load and muscle-spindle feedback in "${t}" (BA 1/2/3).`,
      somatosensory_right: (t) =>
        `Tracks left-side proprioceptive feedback and balance adjustments during "${t}" (BA 1/2/3).`,
      nucleus_accumbens: (t) =>
        `Reinforces athletic endurance and post-exertion motivational reward from "${t}".`,
      thalamus: (t) =>
        `Relays continuous cerebellar and somatosensory telemetry to motor cortex during "${t}".`,
    },
    summaryBuilder: (t) =>
      `Sensorimotor, basal ganglia, cerebellar & brainstem arousal network mapped for "${t}".`,
  },
  creative: {
    domain: 'creative',
    regionWeights: {
      mpfc_dmn: 0.95,
      pcc_precuneus: 0.93,
      tpj_right: 0.91,
      prefrontal_assoc_right: 0.89,
      broca_left: 0.76,
      wernicke_left: 0.74,
      hippocampus: 0.74,
      corpus_callosum: 0.72,
    },
    rationaleBuilders: {
      mpfc_dmn: (t) =>
        `Synthesizes self-generated imagery, original themes, and creative voice in "${t}" (BA 10/11).`,
      pcc_precuneus: (t) =>
        `Sustains vivid internal mental simulation within the Default Mode Network for "${t}" (BA 23/31/7).`,
      tpj_right: (t) =>
        `Facilitates divergent "Aha!" insights and multi-perspective synthesis during "${t}" (BA 39/22).`,
      prefrontal_assoc_right: (t) =>
        `Connects distant semantic concepts into novel metaphors and structures for "${t}" (BA 10/45/47).`,
      broca_left: (t) =>
        `Translates abstract creative ideas into structured expression during "${t}" (BA 44/45).`,
      wernicke_left: (t) =>
        `Retrieves nuanced vocabulary and associative meanings for "${t}" (BA 22).`,
      hippocampus: (t) =>
        `Recombines episodic fragments into fresh imaginative scenarios during "${t}".`,
      corpus_callosum: (t) =>
        `Bridges right-hemisphere divergent ideation with left-hemisphere execution in "${t}".`,
    },
    summaryBuilder: (t) =>
      `Default Mode & right-prefrontal divergent ideation network mapped for "${t}".`,
  },
  mindfulness: {
    domain: 'mindfulness',
    regionWeights: {
      acc: 0.94,
      mpfc_dmn: 0.88,
      pcc_precuneus: 0.86,
      amygdala: 0.72,
      brainstem: 0.78,
      somatosensory_left: 0.7,
      somatosensory_right: 0.7,
      thalamus: 0.74,
    },
    rationaleBuilders: {
      acc: (t) =>
        `Anchors non-judgmental attentional monitoring and interoceptive awareness in "${t}" (BA 24/32).`,
      mpfc_dmn: (t) =>
        `Modulates self-referential thought and down-regulates rumination during "${t}" (BA 10/11).`,
      pcc_precuneus: (t) =>
        `Quiets narrative mind-wandering and stabilizes present-moment awareness in "${t}" (BA 23/31).`,
      amygdala: (t) =>
        `Attenuates threat reactivity through top-down prefrontal-limbic regulation in "${t}".`,
      brainstem: (t) =>
        `Balances parasympathetic vagal tone and slow respiratory pacing during "${t}".`,
      somatosensory_left: (t) =>
        `Tracks right-side somatic sensations and breath-anchored body awareness in "${t}" (BA 1/2/3).`,
      somatosensory_right: (t) =>
        `Monitors left-side bodily posture and subtle interoceptive shifts during "${t}" (BA 1/2/3).`,
      thalamus: (t) =>
        `Smooths sensory gating to foster calm, low-noise cortical synchrony in "${t}".`,
    },
    summaryBuilder: (t) =>
      `Salience-ACC, parasympathetic brainstem & regulated DMN network mapped for "${t}".`,
  },
  social: {
    domain: 'social',
    regionWeights: {
      tpj_right: 0.94,
      broca_left: 0.91,
      wernicke_left: 0.89,
      mpfc_dmn: 0.85,
      prefrontal_assoc_right: 0.82,
      amygdala: 0.76,
      auditory_right: 0.74,
      acc: 0.72,
    },
    rationaleBuilders: {
      tpj_right: (t) =>
        `Models others' mental states, intent, and theory-of-mind perspective during "${t}" (BA 39/22).`,
      broca_left: (t) =>
        `Formulates clear verbal explanations, syntax, and conversational cadence in "${t}" (BA 44/45).`,
      wernicke_left: (t) =>
        `Comprehends spoken nuance, questions, and rapid dialogue during "${t}" (BA 22).`,
      mpfc_dmn: (t) =>
        `Evaluates social relevance, empathy, and interpersonal context in "${t}" (BA 10/11).`,
      prefrontal_assoc_right: (t) =>
        `Interprets emotional tone, pragmatic subtext, and adaptive framing during "${t}" (BA 10/45/47).`,
      amygdala: (t) =>
        `Detects vocal emotion and interpersonal salience cues in "${t}".`,
      auditory_right: (t) =>
        `Decodes vocal prosody, pitch inflection, and conversational rhythm during "${t}" (BA 41/42).`,
      acc: (t) =>
        `Regulates turn-taking timing and empathetic responsiveness in "${t}" (BA 24/32).`,
    },
    summaryBuilder: (t) =>
      `Theory-of-mind TPJ, bilateral language & social-salience network mapped for "${t}".`,
  },
  visual_spatial: {
    domain: 'visual_spatial',
    regionWeights: {
      occipital_bilateral: 0.95,
      dlpfc_right: 0.91,
      pcc_precuneus: 0.88,
      angular_left: 0.83,
      cerebellum: 0.76,
      hippocampus: 0.78,
      motor_right: 0.68,
    },
    rationaleBuilders: {
      occipital_bilateral: (t) =>
        `Extracts visual geometry, contrast, depth cues, and fine spatial detail for "${t}" (BA 17–19).`,
      dlpfc_right: (t) =>
        `Maintains visuospatial working memory and strategic look-ahead planning in "${t}" (BA 9/46).`,
      pcc_precuneus: (t) =>
        `Builds internal 3D mental rotation and spatial orientation maps during "${t}" (BA 7/23/31).`,
      angular_left: (t) =>
        `Maps spatial coordinates to structured rules and symbolic relationships in "${t}" (BA 39/40).`,
      cerebellum: (t) =>
        `Predicts spatial trajectories and fine visuomotor timing during "${t}".`,
      hippocampus: (t) =>
        `Forms allocentric cognitive maps and spatial layout memories for "${t}".`,
      motor_right: (t) =>
        `Guides precise visuomotor hand/tool manipulation during "${t}" (BA 4/6).`,
    },
    summaryBuilder: (t) =>
      `Occipital-parietal dorsal stream & right-DLPFC visuospatial network mapped for "${t}".`,
  },
  mixed: {
    domain: 'mixed',
    regionWeights: {
      dlpfc_left: 0.85,
      dlpfc_right: 0.82,
      acc: 0.84,
      hippocampus: 0.8,
      pcc_precuneus: 0.72,
      thalamus: 0.7,
      basal_ganglia: 0.68,
      corpus_callosum: 0.66,
    },
    rationaleBuilders: {
      dlpfc_left: (t) =>
        `Organizes sequential task steps and goal maintenance for "${t}" (BA 9/46).`,
      dlpfc_right: (t) =>
        `Monitors task progress, context shifts, and attentional vigilance during "${t}" (BA 9/46).`,
      acc: (t) =>
        `Allocates cognitive effort and tracks priority conflicts while performing "${t}" (BA 24/32).`,
      hippocampus: (t) =>
        `Captures contextual details and episodic sequence memory for "${t}".`,
      pcc_precuneus: (t) =>
        `Integrates internal planning with environmental context during "${t}" (BA 23/31/7).`,
      thalamus: (t) =>
        `Coordinates balanced sensory-executive relay across cortical hubs for "${t}".`,
      basal_ganglia: (t) =>
        `Supports procedural habit execution and task-switching gating during "${t}".`,
      corpus_callosum: (t) =>
        `Balances analytical planning and holistic context across hemispheres for "${t}".`,
    },
    summaryBuilder: (t) =>
      `Balanced executive, salience, hippocampal & thalamocortical network mapped for "${t}".`,
  },
};

const DOMAIN_KEYWORDS: Record<Exclude<ActivityDomain, 'mixed'>, string[]> = {
  analytical: [
    'study',
    'studying',
    'code',
    'coding',
    'program',
    'programming',
    'debug',
    'debugging',
    'math',
    'calculus',
    'algebra',
    'algorithm',
    'physics',
    'chemistry',
    'biology',
    'research',
    'read',
    'reading',
    'analyze',
    'analysis',
    'data',
    'sql',
    'python',
    'typescript',
    'javascript',
    'react',
    'shader',
    'shaders',
    'budget',
    'budgeting',
    'accounting',
    'finance',
    'exam',
    'lecture',
    'flashcard',
    'anki',
    'logic',
    'proof',
    'engineering',
    'science',
    'homework',
    'spreadsheet',
  ],
  musical: [
    'guitar',
    'piano',
    'violin',
    'drum',
    'drums',
    'bass',
    'sing',
    'singing',
    'vocal',
    'music',
    'musical',
    'melody',
    'chord',
    'chords',
    'rhythm',
    'beat',
    'compose',
    'composing',
    'song',
    'songwriting',
    'jam',
    'instrument',
    'cello',
    'flute',
    'saxophone',
    'synth',
    'ukulele',
    'ear training',
    'scales',
  ],
  physical: [
    'exercise',
    'exercising',
    'workout',
    'run',
    'running',
    'jog',
    'jogging',
    'sprint',
    'gym',
    'lift',
    'lifting',
    'weights',
    'swim',
    'swimming',
    'cycle',
    'cycling',
    'bike',
    'biking',
    'sport',
    'sports',
    'basketball',
    'soccer',
    'football',
    'tennis',
    'table tennis',
    'ping pong',
    'pickleball',
    'badminton',
    'cricket',
    'volleyball',
    'climb',
    'climbing',
    'hike',
    'hiking',
    'boxing',
    'cardio',
    'crossfit',
    'stretch',
    'calisthenics',
    'pilates',
    'dance',
    'dancing',
    'walk',
    'walking',
    'training',
  ],
  creative: [
    'creative',
    'write',
    'writing',
    'brainstorm',
    'brainstorming',
    'novel',
    'story',
    'poetry',
    'poem',
    'essay',
    'journal',
    'journaling',
    'sketch',
    'sketching',
    'draw',
    'drawing',
    'paint',
    'painting',
    'illustrate',
    'illustration',
    'art',
    'improv',
    'ideation',
    'fiction',
    'lyric',
    'lyrics',
    'screenplay',
    'worldbuilding',
    'craft',
    'composing story',
  ],
  mindfulness: [
    'meditate',
    'meditating',
    'meditation',
    'mindful',
    'mindfulness',
    'breath',
    'breathe',
    'breathing',
    'breathwork',
    'yoga',
    'pranayama',
    'zen',
    'vipassana',
    'body scan',
    'gratitude',
    'contemplate',
    'calm',
    'relax',
    'relaxation',
    'nsdr',
    'tai chi',
  ],
  social: [
    'teach',
    'teaching',
    'mentor',
    'mentoring',
    'workshop',
    'present',
    'presentation',
    'debate',
    'podcast',
    'interview',
    'meeting',
    'collaborate',
    'collaboration',
    'team',
    'speak',
    'speaking',
    'conversation',
    'therapy',
    'coach',
    'coaching',
    'tutor',
    'tutoring',
    'negotiation',
    'social',
    'discussion',
  ],
  visual_spatial: [
    'chess',
    'puzzle',
    'puzzles',
    '3d',
    'blender',
    'cad',
    'architecture',
    'design',
    'designing',
    'ui',
    'ux',
    'figma',
    'photo',
    'photography',
    'video edit',
    'editing',
    'navigation',
    'geometry',
    'origami',
    'sculpt',
    'sculpting',
    'driving',
    'spatial',
    'visualization',
    'diagram',
  ],
};

function clampWeight(w: number): number {
  if (!Number.isFinite(w)) return 0.5;
  return Math.max(0.2, Math.min(1.0, Math.round(w * 100) / 100));
}

function matchExactPreset(taskName: string): ActivityPresetKey | null {
  const norm = taskName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (norm === 'studying') return 'studying';
  if (norm === 'playing guitar') return 'playing_guitar';
  if (norm === 'exercise') return 'exercise';
  if (norm === 'creative writing') return 'creative_writing';
  return null;
}

function isSafeShortInflection(tok: string, kw: string): boolean {
  if (tok === `${kw}s` || tok === `${kw}es`) return true;
  if (tok === `${kw}ing` || tok === `${kw}ed`) return true;
  if (kw.endsWith('e') && (tok === `${kw.slice(0, -1)}ing` || tok === `${kw}d`)) {
    return true;
  }
  const lastChar = kw[kw.length - 1];
  if (
    lastChar &&
    !'aeiouwxy'.includes(lastChar) &&
    (tok === `${kw}${lastChar}ing` || tok === `${kw}${lastChar}ed`)
  ) {
    return true;
  }
  return false;
}

function scoreDomainKeywords(
  normalized: string,
): Record<Exclude<ActivityDomain, 'mixed'>, number> {
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  const scores: Record<Exclude<ActivityDomain, 'mixed'>, number> = {
    analytical: 0,
    musical: 0,
    physical: 0,
    creative: 0,
    mindfulness: 0,
    social: 0,
    visual_spatial: 0,
  };

  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS) as [
    Exclude<ActivityDomain, 'mixed'>,
    string[],
  ][]) {
    for (const kw of keywords) {
      if (kw.includes(' ')) {
        if (normalized.includes(kw)) {
          scores[domain] += 2.2;
        }
      } else {
        for (const tok of tokens) {
          if (tok === kw) {
            scores[domain] += 2.0;
          } else if (kw.length < 5) {
            if (isSafeShortInflection(tok, kw)) {
              scores[domain] += 1.5;
            }
          } else if (
            tok.length >= 5 &&
            (tok.startsWith(kw) || kw.startsWith(tok))
          ) {
            scores[domain] += 1.25;
          }
        }
      }
    }
  }

  return scores;
}

export function classifyTaskLocal(taskName: string): TaskMappingResult {
  const cleanTask = taskName.trim() || 'Focused Session';

  const exactPresetKey = matchExactPreset(cleanTask);
  if (exactPresetKey) {
    const preset = ACTIVITY_PRESETS[exactPresetKey].mapping;
    return {
      domain: preset.domain,
      regionWeights: { ...preset.regionWeights },
      regionRationales: { ...preset.regionRationales },
      summary: preset.summary,
      source: 'preset',
    };
  }

  const normalized = cleanTask.toLowerCase();
  const domainScores = scoreDomainKeywords(normalized);
  const ranked = (
    Object.entries(domainScores) as [Exclude<ActivityDomain, 'mixed'>, number][]
  ).sort((a, b) => b[1] - a[1]);

  const top = ranked[0];
  const second = ranked[1];

  const primaryDomain: ActivityDomain =
    top && top[1] > 0 ? top[0] : 'mixed';
  const secondaryDomain: ActivityDomain | null =
    second && second[1] >= 1.5 && top && second[1] >= top[1] * 0.45
      ? second[0]
      : null;

  const primaryTemplate = DOMAIN_TEMPLATES[primaryDomain];
  const regionWeights: Partial<Record<BrainRegionId, number>> = {};
  const regionRationales: Partial<Record<BrainRegionId, string>> = {};

  for (const [id, weight] of Object.entries(primaryTemplate.regionWeights) as [
    BrainRegionId,
    number,
  ][]) {
    regionWeights[id] = clampWeight(weight);
    const builder = primaryTemplate.rationaleBuilders[id];
    regionRationales[id] = builder
      ? builder(cleanTask)
      : BRAIN_REGIONS[id].description;
  }

  if (secondaryDomain) {
    const secTemplate = DOMAIN_TEMPLATES[secondaryDomain];
    for (const [id, secWeight] of Object.entries(secTemplate.regionWeights) as [
      BrainRegionId,
      number,
    ][]) {
      const existing = regionWeights[id];
      if (existing !== undefined) {
        regionWeights[id] = clampWeight(Math.min(1.0, existing + secWeight * 0.12));
      } else {
        regionWeights[id] = clampWeight(secWeight * 0.65);
        const builder = secTemplate.rationaleBuilders[id];
        regionRationales[id] = builder
          ? builder(cleanTask)
          : BRAIN_REGIONS[id].description;
      }
    }
  }

  const summary = secondaryDomain
    ? `${primaryTemplate.summaryBuilder(cleanTask)} Cross-coupled with ${secondaryDomain.replace('_', '-')} circuits.`
    : primaryTemplate.summaryBuilder(cleanTask);

  return {
    domain: primaryDomain,
    regionWeights,
    regionRationales,
    summary,
    source: 'local-classifier',
  };
}

function validateGeminiPayload(
  raw: unknown,
  taskName: string,
): TaskMappingResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawDomain = typeof obj.domain === 'string' ? obj.domain.trim() : 'mixed';
  const domain: ActivityDomain = VALID_DOMAINS.has(rawDomain as ActivityDomain)
    ? (rawDomain as ActivityDomain)
    : 'mixed';

  if (!obj.regionWeights || typeof obj.regionWeights !== 'object') return null;

  const regionWeights: Partial<Record<BrainRegionId, number>> = {};
  for (const [key, val] of Object.entries(
    obj.regionWeights as Record<string, unknown>,
  )) {
    if (
      VALID_REGION_IDS.has(key as BrainRegionId) &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      val > 0
    ) {
      regionWeights[key as BrainRegionId] = clampWeight(val);
    }
  }

  const activeIds = Object.keys(regionWeights) as BrainRegionId[];
  if (activeIds.length < 2) return null;

  const rawRationales =
    obj.regionRationales && typeof obj.regionRationales === 'object'
      ? (obj.regionRationales as Record<string, unknown>)
      : {};

  const regionRationales: Partial<Record<BrainRegionId, string>> = {};
  for (const id of activeIds) {
    const r = rawRationales[id];
    regionRationales[id] =
      typeof r === 'string' && r.trim().length > 0
        ? r.trim()
        : BRAIN_REGIONS[id].description;
  }

  const summary =
    typeof obj.summary === 'string' && obj.summary.trim().length > 0
      ? obj.summary.trim()
      : `Neurocognitive mapping generated for "${taskName}".`;

  return {
    domain,
    regionWeights,
    regionRationales,
    summary,
    source: 'gemini',
  };
}

export async function classifyTask(
  taskName: string,
  apiKey?: string,
): Promise<TaskMappingResult> {
  const cleanTask = taskName.trim() || 'Focused Session';

  if (matchExactPreset(cleanTask)) {
    return classifyTaskLocal(cleanTask);
  }

  const trimmedKey = apiKey?.trim();
  if (!trimmedKey) {
    return classifyTaskLocal(cleanTask);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const regionCatalog = (Object.keys(BRAIN_REGIONS) as BrainRegionId[])
      .map((id) => `${id} (${BRAIN_REGIONS[id].name}, ${BRAIN_REGIONS[id].network})`)
      .join('; ');
    const ragEvidence = retrieveNeuroEvidence({ query: cleanTask, topK: 4 });
    const ragContext = buildRagGroundedContext(ragEvidence);

    const prompt = [
      'Map the following human activity to neuroscience brain regions.',
      `Activity: "${cleanTask}"`,
      ragContext ? `Retrieved Neuroscience Evidence (cite or align rationales accurately):\n${ragContext}` : '',
      `Valid domains: analytical, musical, physical, creative, mindfulness, social, visual_spatial, mixed.`,
      `Valid regionIds: ${regionCatalog}.`,
      'Return strict JSON with keys:',
      '{ "domain": string, "regionWeights": { "<regionId>": number between 0.2 and 1.0 }, "regionRationales": { "<regionId>": "concise scientific explanation" }, "summary": string }',
      'Select 5 to 10 relevant regions.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty Gemini response');
    }

    const cleanedText = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed: unknown = JSON.parse(cleanedText);
    const validated = validateGeminiPayload(parsed, cleanTask);
    if (!validated) {
      throw new Error('Invalid Gemini schema');
    }

    return validated;
  } catch {
    return {
      ...classifyTaskLocal(cleanTask),
      source: 'local-fallback',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
