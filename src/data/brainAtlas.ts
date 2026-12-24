import type {
  BrainRegion,
  BrainRegionId,
  CameraPreset,
  CognitiveIntensity,
  NeuralPathway,
  TaskMappingResult,
} from '../types/neuro';

export const BRAIN_REGIONS: Record<BrainRegionId, BrainRegion> = {
  dlpfc_left: {
    id: 'dlpfc_left',
    name: 'Left Dorsolateral Prefrontal Cortex',
    shortName: 'L-DLPFC',
    lobe: 'frontal',
    hemisphere: 'left',
    brodmannAreas: ['BA 9', 'BA 46'],
    network: 'Central Executive (CEN)',
    allenStructure: 'Dorsolateral prefrontal cortex, left (SFG / MFG)',
    description:
      'Executive hub governing working memory manipulation, symbolic logic, cognitive control, and sustained top-down attentional focus.',
    position: [-0.6, 0.51, 0.48],
    color: '#00f0ff',
    isSubcortical: false,
  },
  dlpfc_right: {
    id: 'dlpfc_right',
    name: 'Right Dorsolateral Prefrontal Cortex',
    shortName: 'R-DLPFC',
    lobe: 'frontal',
    hemisphere: 'right',
    brodmannAreas: ['BA 9', 'BA 46'],
    network: 'Central Executive (CEN)',
    allenStructure: 'Dorsolateral prefrontal cortex, right (SFG / MFG)',
    description:
      'Coordinates visuospatial working memory, cognitive flexibility, vigilant monitoring, and inhibitory control over competing impulses.',
    position: [0.6, 0.51, 0.48],
    color: '#00f0ff',
    isSubcortical: false,
  },
  broca_left: {
    id: 'broca_left',
    name: "Broca's Area (Left IFG)",
    shortName: "Broca's",
    lobe: 'frontal',
    hemisphere: 'left',
    brodmannAreas: ['BA 44', 'BA 45'],
    network: 'Auditory / Language',
    allenStructure: 'Inferior frontal gyrus, pars opercularis & triangularis, left',
    description:
      'Syntactic parsing, hierarchical symbolic sequencing, inner speech rehearsal, and structured language/code articulation.',
    position: [-0.72, 0.18, 0.33],
    color: '#00f0ff',
    isSubcortical: false,
  },
  prefrontal_assoc_right: {
    id: 'prefrontal_assoc_right',
    name: 'Right Prefrontal Association Cortex',
    shortName: 'R-PFC Assoc',
    lobe: 'frontal',
    hemisphere: 'right',
    brodmannAreas: ['BA 10', 'BA 45', 'BA 47'],
    network: 'Central Executive (CEN)',
    allenStructure: 'Right anterior & ventrolateral prefrontal association cortex',
    description:
      'Integrates divergent conceptual associations, analogical reasoning, abstract metaphor, and affective prosody evaluation.',
    position: [0.66, 0.15, 0.57],
    color: '#a855f7',
    isSubcortical: false,
  },
  mpfc_dmn: {
    id: 'mpfc_dmn',
    name: 'Medial Prefrontal Cortex (DMN)',
    shortName: 'mPFC',
    lobe: 'frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 10', 'BA 11', 'BA 32'],
    network: 'Default Mode (DMN)',
    allenStructure: 'Ventromedial & rostral medial prefrontal cortex',
    description:
      'Core anterior node of the Default Mode Network supporting autobiographical synthesis, imaginative simulation, and self-referential thought.',
    position: [0.0, 0.09, 0.78],
    color: '#a855f7',
    isSubcortical: false,
  },
  acc: {
    id: 'acc',
    name: 'Anterior Cingulate Cortex',
    shortName: 'ACC',
    lobe: 'limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 24', 'BA 32', 'BA 33'],
    network: 'Salience',
    allenStructure: 'Anterior cingulate gyrus, dorsal & rostral divisions',
    description:
      'Salience and conflict-monitoring hub detecting prediction errors, allocating cognitive effort, and regulating autonomic focus.',
    position: [0.0, 0.39, 0.39],
    color: '#fbbf24',
    isSubcortical: false,
  },
  motor_left: {
    id: 'motor_left',
    name: 'Left Primary Motor & Premotor Cortex',
    shortName: 'L-M1/PMC',
    lobe: 'frontal',
    hemisphere: 'left',
    brodmannAreas: ['BA 4', 'BA 6'],
    network: 'Sensorimotor',
    allenStructure: 'Precentral gyrus & dorsal premotor cortex, left',
    description:
      'Executes fine contralateral motor programs for the right hand/limbs and sequences complex rhythmic or athletic trajectories.',
    position: [-0.57, 0.81, -0.3],
    color: '#00f0ff',
    isSubcortical: false,
  },
  motor_right: {
    id: 'motor_right',
    name: 'Right Primary Motor & Premotor Cortex',
    shortName: 'R-M1/PMC',
    lobe: 'frontal',
    hemisphere: 'right',
    brodmannAreas: ['BA 4', 'BA 6'],
    network: 'Sensorimotor',
    allenStructure: 'Precentral gyrus & dorsal premotor cortex, right',
    description:
      'Drives precise contralateral control of the left hand/limbs and coordinates bilateral motor timing with the left motor strip.',
    position: [0.57, 0.81, -0.3],
    color: '#00f0ff',
    isSubcortical: false,
  },
  somatosensory_left: {
    id: 'somatosensory_left',
    name: 'Left Primary Somatosensory Cortex',
    shortName: 'L-S1',
    lobe: 'parietal',
    hemisphere: 'left',
    brodmannAreas: ['BA 1', 'BA 2', 'BA 3'],
    network: 'Sensorimotor',
    allenStructure: 'Postcentral gyrus, left',
    description:
      'Decodes contralateral tactile pressure, fingertip proprioception, and kinesthetic feedback for continuous motor calibration.',
    position: [-0.63, 0.78, -0.45],
    color: '#00f0ff',
    isSubcortical: false,
  },
  somatosensory_right: {
    id: 'somatosensory_right',
    name: 'Right Primary Somatosensory Cortex',
    shortName: 'R-S1',
    lobe: 'parietal',
    hemisphere: 'right',
    brodmannAreas: ['BA 1', 'BA 2', 'BA 3'],
    network: 'Sensorimotor',
    allenStructure: 'Postcentral gyrus, right',
    description:
      'Processes left-side tactile precision, joint position sense, and real-time proprioceptive posture signals.',
    position: [0.63, 0.78, -0.45],
    color: '#00f0ff',
    isSubcortical: false,
  },
  angular_left: {
    id: 'angular_left',
    name: 'Left Angular Gyrus (IPL)',
    shortName: 'L-Angular',
    lobe: 'parietal',
    hemisphere: 'left',
    brodmannAreas: ['BA 39', 'BA 40'],
    network: 'Central Executive (CEN)',
    allenStructure: 'Inferior parietal lobule / angular & supramarginal gyri, left',
    description:
      'Cross-modal semantic hub integrating mathematical symbols, conceptual retrieval, and structured reasoning.',
    position: [-0.66, 0.51, -0.96],
    color: '#00f0ff',
    isSubcortical: false,
  },
  tpj_right: {
    id: 'tpj_right',
    name: 'Right Temporoparietal Junction',
    shortName: 'R-TPJ',
    lobe: 'parietal',
    hemisphere: 'right',
    brodmannAreas: ['BA 39', 'BA 40', 'BA 22'],
    network: 'Default Mode (DMN)',
    allenStructure: 'Right angular / supramarginal & posterior superior temporal junction',
    description:
      'Bridges perspective-taking, social mentalizing, attentional reorienting, and sudden "Aha!" divergent insight.',
    position: [0.75, 0.36, -0.84],
    color: '#a855f7',
    isSubcortical: false,
  },
  pcc_precuneus: {
    id: 'pcc_precuneus',
    name: 'Posterior Cingulate / Precuneus',
    shortName: 'PCC / Precun',
    lobe: 'parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 23', 'BA 31', 'BA 7'],
    network: 'Default Mode (DMN)',
    allenStructure: 'Posterior cingulate cortex & medial precuneus',
    description:
      'High-degree DMN connector hub mediating visuospatial imagery, episodic scene construction, and internal narrative coherence.',
    position: [0.0, 0.51, -0.81],
    color: '#a855f7',
    isSubcortical: false,
  },
  wernicke_left: {
    id: 'wernicke_left',
    name: "Wernicke's Area (Left pSTG)",
    shortName: "Wernicke's",
    lobe: 'temporal',
    hemisphere: 'left',
    brodmannAreas: ['BA 22', 'BA 42'],
    network: 'Auditory / Language',
    allenStructure: 'Posterior superior temporal gyrus, left',
    description:
      'Rapidly decodes lexical semantics, phonological structure, and spoken or written linguistic comprehension.',
    position: [-0.84, 0.12, -0.51],
    color: '#00f0ff',
    isSubcortical: false,
  },
  auditory_right: {
    id: 'auditory_right',
    name: 'Right Auditory Association Cortex',
    shortName: 'R-Auditory',
    lobe: 'temporal',
    hemisphere: 'right',
    brodmannAreas: ['BA 41', 'BA 42', 'BA 22'],
    network: 'Auditory / Language',
    allenStructure: "Heschl's gyrus & planum temporale, right",
    description:
      'Specialized for fine spectral pitch discrimination, harmonic overtone contour, timbre, and musical phrase perception.',
    position: [0.81, 0.12, -0.33],
    color: '#a855f7',
    isSubcortical: false,
  },
  occipital_bilateral: {
    id: 'occipital_bilateral',
    name: 'Bilateral Visual Cortex (V1–V3)',
    shortName: 'Visual V1–V3',
    lobe: 'occipital',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 17', 'BA 18', 'BA 19'],
    network: 'Visual',
    allenStructure: 'Calcarine sulcus, lingual gyrus & extrastriate visual cortex',
    description:
      'Extracts edges, spatial geometry, color contrast, and visual motion to feed dorsal spatial and ventral object pathways.',
    position: [0.0, 0.09, -1.26],
    color: '#00f0ff',
    isSubcortical: false,
  },
  hippocampus: {
    id: 'hippocampus',
    name: 'Bilateral Hippocampal Formation',
    shortName: 'Hippocampus',
    lobe: 'subcortical',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 28', 'BA 34', 'BA 35'],
    network: 'Default Mode (DMN)',
    allenStructure: 'Hippocampus proper (CA1–CA3, dentate gyrus) & subiculum',
    description:
      'Primary engine of Long-Term Potentiation (LTP), binding working memory traces into durable episodic and spatial maps.',
    position: [0.0, -0.18, -0.33],
    color: '#fbbf24',
    isSubcortical: true,
  },
  amygdala: {
    id: 'amygdala',
    name: 'Bilateral Amygdaloid Complex',
    shortName: 'Amygdala',
    lobe: 'limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 34'],
    network: 'Salience',
    allenStructure: 'Basolateral & centromedial amygdaloid nuclei',
    description:
      'Tags sensory and cognitive events with emotional salience, modulating arousal and prioritizing emotionally meaningful memory consolidation.',
    position: [0.0, -0.26, -0.05],
    color: '#fbbf24',
    isSubcortical: true,
  },
  basal_ganglia: {
    id: 'basal_ganglia',
    name: 'Basal Ganglia (Striatum & Pallidum)',
    shortName: 'Basal Ganglia',
    lobe: 'subcortical',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Sensorimotor',
    allenStructure: 'Caudate nucleus, putamen & globus pallidus',
    description:
      'Direct/indirect striatal loops regulating action selection, motor vigor, procedural habit chunking, and cognitive gating.',
    position: [0.0, 0.06, 0.03],
    color: '#fbbf24',
    isSubcortical: true,
  },
  nucleus_accumbens: {
    id: 'nucleus_accumbens',
    name: 'Nucleus Accumbens (Ventral Striatum)',
    shortName: 'NAcc',
    lobe: 'subcortical',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Limbic / Reward',
    allenStructure: 'Nucleus accumbens core & shell (ventral striatum)',
    description:
      'Mesolimbic dopaminergic reward hub encoding intrinsic motivation, predictive pleasure, and reinforcement of flow states.',
    position: [0.0, -0.09, 0.165],
    color: '#fbbf24',
    isSubcortical: true,
  },
  thalamus: {
    id: 'thalamus',
    name: 'Bilateral Thalamus',
    shortName: 'Thalamus',
    lobe: 'subcortical',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Salience',
    allenStructure: 'Mediodorsal, pulvinar & ventrolateral thalamic nuclei',
    description:
      'Central cortico-subcortical relay synchronizing thalamocortical oscillations, sensory gating, and sustained attentional bandwidth.',
    position: [0.0, 0.12, -0.27],
    color: '#fbbf24',
    isSubcortical: true,
  },
  cerebellum: {
    id: 'cerebellum',
    name: 'Cerebellum',
    shortName: 'Cerebellum',
    lobe: 'cerebellum',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Sensorimotor',
    allenStructure: 'Cerebellar hemispheres, vermis & dentate nuclei',
    description:
      'Maintains forward internal models for sub-millisecond motor timing, rhythmic precision, balance, and predictive cognitive sequencing.',
    position: [0.0, -0.51, -0.9],
    color: '#00f0ff',
    isSubcortical: true,
  },
  brainstem: {
    id: 'brainstem',
    name: 'Brainstem & Reticular Formation',
    shortName: 'Brainstem',
    lobe: 'brainstem',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Salience',
    allenStructure: 'Midbrain (VTA/SNc), pons (locus coeruleus) & medulla',
    description:
      'Houses ascending reticular activating, noradrenergic, and dopaminergic arousal nuclei regulating cortical alertness and autonomic drive.',
    position: [0.0, -0.42, -0.36],
    color: '#fbbf24',
    isSubcortical: true,
  },
  corpus_callosum: {
    id: 'corpus_callosum',
    name: 'Corpus Callosum',
    shortName: 'Corpus Callosum',
    lobe: 'subcortical',
    hemisphere: 'bilateral',
    brodmannAreas: [],
    network: 'Central Executive (CEN)',
    allenStructure: 'Genu, body & splenium of the corpus callosum',
    description:
      'Largest commissural white-matter highway (~200M axons) binding analytical left-hemisphere processing with holistic right-hemisphere synthesis.',
    position: [0.0, 0.27, -0.09],
    color: '#a855f7',
    isSubcortical: true,
  },
};

export const BRAIN_REGION_LIST: BrainRegion[] = Object.values(BRAIN_REGIONS);

export const NEURAL_PATHWAYS: NeuralPathway[] = [
  {
    id: 'slf_left',
    name: 'Left Superior Longitudinal Fasciculus',
    from: 'dlpfc_left',
    to: 'angular_left',
    waypoints: [
      [-0.64, 0.62, 0.0],
      [-0.66, 0.59, -0.48],
    ],
    color: '#00f0ff',
    tractAnatomy: 'SLF-II/III frontoparietal executive working-memory tract',
  },
  {
    id: 'slf_right',
    name: 'Right Superior Longitudinal Fasciculus',
    from: 'prefrontal_assoc_right',
    to: 'tpj_right',
    waypoints: [
      [0.72, 0.34, 0.08],
      [0.76, 0.39, -0.42],
    ],
    color: '#a855f7',
    tractAnatomy: 'Right SLF attentional-orienting & divergent insight tract',
  },
  {
    id: 'arcuate_left',
    name: 'Left Arcuate Fasciculus',
    from: 'broca_left',
    to: 'wernicke_left',
    waypoints: [
      [-0.82, 0.34, -0.05],
      [-0.86, 0.28, -0.32],
    ],
    color: '#00f0ff',
    tractAnatomy: 'Dorsal language loop bridging phonological & syntactic nodes',
  },
  {
    id: 'frontal_aslant_left',
    name: 'Left Frontal Aslant / Prefrontal Bridge',
    from: 'dlpfc_left',
    to: 'broca_left',
    waypoints: [[-0.68, 0.37, 0.42]],
    color: '#00f0ff',
    tractAnatomy: 'Intra-frontal association fibers linking executive control to syntax',
  },
  {
    id: 'cingulum_anterior',
    name: 'Anterior Cingulum Bundle',
    from: 'dlpfc_left',
    to: 'acc',
    waypoints: [[-0.3, 0.48, 0.46]],
    color: '#fbbf24',
    tractAnatomy: 'Medial prefrontal-cingulate conflict & error-monitoring tract',
  },
  {
    id: 'dmn_cingulum',
    name: 'Dorsal Cingulum (DMN Core)',
    from: 'mpfc_dmn',
    to: 'pcc_precuneus',
    waypoints: [
      [0.0, 0.45, 0.34],
      [0.0, 0.56, -0.25],
    ],
    color: '#a855f7',
    tractAnatomy: 'Long-range midline cingulum synchronizing mPFC and PCC',
  },
  {
    id: 'papez_hippocampal_acc',
    name: 'Papez Cingulate–Hippocampal Circuit',
    from: 'acc',
    to: 'hippocampus',
    waypoints: [
      [-0.08, 0.16, 0.12],
      [-0.14, -0.04, -0.14],
    ],
    color: '#fbbf24',
    tractAnatomy: 'Limbic memory encoding circuit through cingulum & parahippocampal gyrus',
  },
  {
    id: 'thalamocortical_executive',
    name: 'Anterior Thalamic Radiation',
    from: 'thalamus',
    to: 'dlpfc_left',
    waypoints: [[-0.28, 0.32, 0.12]],
    color: '#fbbf24',
    tractAnatomy: 'Mediodorsal thalamocortical loop sustaining prefrontal focus',
  },
  {
    id: 'parieto_hippocampal',
    name: 'Parieto–Medial Temporal Tract',
    from: 'angular_left',
    to: 'hippocampus',
    waypoints: [[-0.38, 0.14, -0.64]],
    color: '#00f0ff',
    tractAnatomy: 'Posterior cortical-hippocampal pathway for semantic consolidation',
  },
  {
    id: 'callosal_forceps_minor',
    name: 'Corpus Callosum Forceps Minor',
    from: 'dlpfc_left',
    to: 'dlpfc_right',
    waypoints: [
      [-0.26, 0.42, 0.52],
      [0.0, 0.36, 0.44],
      [0.26, 0.42, 0.52],
    ],
    color: '#a855f7',
    tractAnatomy: 'Anterior callosal commissure linking bilateral prefrontal cortices',
  },
  {
    id: 'callosal_motor_left',
    name: 'Left Callosal Motor Projection',
    from: 'motor_left',
    to: 'corpus_callosum',
    waypoints: [[-0.3, 0.58, -0.2]],
    color: '#a855f7',
    tractAnatomy: 'Transcallosal M1/SMA fibers mediating bimanual coordination',
  },
  {
    id: 'callosal_motor_right',
    name: 'Right Callosal Motor Projection',
    from: 'corpus_callosum',
    to: 'motor_right',
    waypoints: [[0.3, 0.58, -0.2]],
    color: '#a855f7',
    tractAnatomy: 'Transcallosal M1/SMA fibers synchronizing right-hemisphere motor output',
  },
  {
    id: 'sensorimotor_u_left',
    name: 'Left Central Sulcus U-Fibers',
    from: 'motor_left',
    to: 'somatosensory_left',
    waypoints: [[-0.61, 0.82, -0.38]],
    color: '#00f0ff',
    tractAnatomy: 'Short cortico-cortical sensorimotor feedback loop across central sulcus',
  },
  {
    id: 'sensorimotor_u_right',
    name: 'Right Central Sulcus U-Fibers',
    from: 'motor_right',
    to: 'somatosensory_right',
    waypoints: [[0.61, 0.82, -0.38]],
    color: '#00f0ff',
    tractAnatomy: 'Short cortico-cortical sensorimotor feedback loop across central sulcus',
  },
  {
    id: 'cerebello_thalamo_motor_left',
    name: 'Left Cerebello–Thalamo–Cortical Tract',
    from: 'cerebellum',
    to: 'motor_left',
    waypoints: [
      [-0.18, -0.14, -0.52],
      [-0.32, 0.34, -0.34],
    ],
    color: '#00f0ff',
    tractAnatomy: 'Superior cerebellar peduncle timing projection to left motor cortex',
  },
  {
    id: 'cerebello_thalamo_motor_right',
    name: 'Right Cerebello–Thalamo–Cortical Tract',
    from: 'cerebellum',
    to: 'motor_right',
    waypoints: [
      [0.18, -0.14, -0.52],
      [0.32, 0.34, -0.34],
    ],
    color: '#00f0ff',
    tractAnatomy: 'Superior cerebellar peduncle timing projection to right motor cortex',
  },
  {
    id: 'audio_motor_right',
    name: 'Right Auditory–Premotor Interface',
    from: 'auditory_right',
    to: 'motor_right',
    waypoints: [[0.76, 0.48, -0.32]],
    color: '#a855f7',
    tractAnatomy: 'Right dorsal auditory-motor stream for pitch-guided movement',
  },
  {
    id: 'corticospinal_left',
    name: 'Left Corticospinal Tract',
    from: 'motor_left',
    to: 'brainstem',
    waypoints: [
      [-0.34, 0.32, -0.28],
      [-0.14, -0.08, -0.33],
    ],
    color: '#00f0ff',
    tractAnatomy: 'Descending pyramidal motor tract via internal capsule & cerebral peduncle',
  },
  {
    id: 'corticospinal_right',
    name: 'Right Corticospinal Tract',
    from: 'motor_right',
    to: 'brainstem',
    waypoints: [
      [0.34, 0.32, -0.28],
      [0.14, -0.08, -0.33],
    ],
    color: '#00f0ff',
    tractAnatomy: 'Descending pyramidal motor tract via internal capsule & cerebral peduncle',
  },
  {
    id: 'striato_thalamo_motor',
    name: 'Basal Ganglia–Thalamic Motor Loop',
    from: 'basal_ganglia',
    to: 'thalamus',
    waypoints: [[0.14, 0.09, -0.12]],
    color: '#fbbf24',
    tractAnatomy: 'Striato-pallido-thalamic circuit gating action selection and vigor',
  },
  {
    id: 'mesolimbic_reward',
    name: 'Mesolimbic Dopamine Pathway',
    from: 'brainstem',
    to: 'nucleus_accumbens',
    waypoints: [[0.0, -0.25, -0.08]],
    color: '#fbbf24',
    tractAnatomy: 'VTA-to-ventral striatum dopaminergic motivation & flow-reward tract',
  },
  {
    id: 'uncinate_left',
    name: 'Uncinate Fasciculus (Limbic–Prefrontal)',
    from: 'amygdala',
    to: 'mpfc_dmn',
    waypoints: [[-0.18, -0.14, 0.38]],
    color: '#fbbf24',
    tractAnatomy: 'Hook-shaped limbic tract linking amygdala salience to medial PFC regulation',
  },
  {
    id: 'dmn_right_tpj',
    name: 'Right DMN Parietal–TPJ Tract',
    from: 'pcc_precuneus',
    to: 'tpj_right',
    waypoints: [[0.42, 0.45, -0.84]],
    color: '#a855f7',
    tractAnatomy: 'Posterior DMN bridge integrating imagery with perspective-taking',
  },
  {
    id: 'visual_dorsal_stream',
    name: 'Dorsal Visuospatial Stream',
    from: 'occipital_bilateral',
    to: 'pcc_precuneus',
    waypoints: [[0.0, 0.34, -1.06]],
    color: '#00f0ff',
    tractAnatomy: 'Occipitoparietal pathway routing visual geometry to spatial imagery',
  },
  {
    id: 'visual_ventral_ilf',
    name: 'Inferior Longitudinal Fasciculus',
    from: 'occipital_bilateral',
    to: 'wernicke_left',
    waypoints: [[-0.48, 0.04, -0.92]],
    color: '#00f0ff',
    tractAnatomy: 'Ventral visual-semantic reading and object-recognition tract',
  },
];

export const CAMERA_PRESETS: Record<
  CameraPreset,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  connectome: {
    label: 'Connectome View',
    position: [2.3, 0.85, 2.75],
    target: [0, 0.05, -0.05],
  },
  frontal: {
    label: 'Frontal',
    position: [0.35, 0.72, 2.95],
    target: [0, 0.25, 0.48],
  },
  temporal: {
    label: 'Temporal',
    position: [-2.85, 0.22, -0.2],
    target: [-0.25, 0.05, -0.35],
  },
  parietal: {
    label: 'Parietal',
    position: [0.42, 2.45, -1.65],
    target: [0, 0.55, -0.6],
  },
  occipital: {
    label: 'Occipital',
    position: [0.35, 0.42, -3.15],
    target: [0, 0.1, -1.0],
  },
  cerebellum: {
    label: 'Cerebellum',
    position: [1.55, -0.62, -2.35],
    target: [0, -0.42, -0.75],
  },
};

export type ActivityPresetKey =
  | 'studying'
  | 'playing_guitar'
  | 'exercise'
  | 'creative_writing';

export const ACTIVITY_PRESETS: Record<
  ActivityPresetKey,
  {
    label: string;
    defaultMinutes: number;
    defaultIntensity: CognitiveIntensity;
    mapping: TaskMappingResult;
  }
> = {
  studying: {
    label: 'Studying',
    defaultMinutes: 60,
    defaultIntensity: 'deep_flow',
    mapping: {
      domain: 'analytical',
      regionWeights: {
        dlpfc_left: 0.98,
        angular_left: 0.93,
        hippocampus: 0.92,
        acc: 0.9,
        broca_left: 0.78,
        wernicke_left: 0.76,
        thalamus: 0.7,
      },
      regionRationales: {
        dlpfc_left:
          'Sustains active working memory buffers and algorithmic/logical problem decomposition (BA 9/46).',
        angular_left:
          'Integrates symbolic mathematics, semantic concepts, and structured cross-modal retrieval (BA 39/40).',
        hippocampus:
          'Encodes newly studied concepts from temporary working memory into durable long-term potentiated traces.',
        acc:
          'Monitors comprehension conflicts and syntax/logic errors while maintaining top-down focus (BA 24/32).',
        broca_left:
          'Parses hierarchical grammar, code syntax, and inner-speech rehearsal loops (BA 44/45).',
        wernicke_left:
          'Decodes technical terminology, written definitions, and semantic meaning (BA 22).',
        thalamus:
          'Gates distracting sensory input and synchronizes sustained prefrontal-parietal focus oscillations.',
      },
      summary:
        'Analytical executive-hippocampal loop engaging left DLPFC, Angular Gyrus, language syntax nodes, ACC, and Hippocampus.',
      source: 'preset',
    },
  },
  playing_guitar: {
    label: 'Playing Guitar',
    defaultMinutes: 30,
    defaultIntensity: 'deep_flow',
    mapping: {
      domain: 'musical',
      regionWeights: {
        motor_left: 0.96,
        motor_right: 0.96,
        cerebellum: 0.97,
        auditory_right: 0.93,
        corpus_callosum: 0.91,
        somatosensory_left: 0.82,
        somatosensory_right: 0.82,
        nucleus_accumbens: 0.78,
      },
      regionRationales: {
        motor_left:
          'Controls right-hand picking, strumming dynamics, and rhythmic articulation (BA 4/6).',
        motor_right:
          'Executes precise left-hand chord voicings, fretting finger independence, and vibrato (BA 4/6).',
        cerebellum:
          'Computes sub-millisecond rhythmic timing, groove synchronization, and predictive motor error correction.',
        auditory_right:
          'Analyzes harmonic overtones, pitch intonation, chord timbre, and melodic contour (BA 41/42).',
        corpus_callosum:
          'Coordinates millisecond-level bimanual coupling between fretting and picking hemispheres.',
        somatosensory_left:
          'Tracks right-hand pick/string contact pressure and strumming proprioception (BA 1/2/3).',
        somatosensory_right:
          'Monitors left-hand fingertip fret pressure and string spacing in real time (BA 1/2/3).',
        nucleus_accumbens:
          'Releases mesolimbic dopamine in response to harmonic resolution and musical groove.',
      },
      summary:
        'Bilateral sensorimotor-cerebellar musical loop integrated across the Corpus Callosum, Right Auditory Cortex, and Nucleus Accumbens.',
      source: 'preset',
    },
  },
  exercise: {
    label: 'Exercise',
    defaultMinutes: 45,
    defaultIntensity: 'deep_flow',
    mapping: {
      domain: 'physical',
      regionWeights: {
        motor_left: 0.96,
        motor_right: 0.96,
        basal_ganglia: 0.94,
        cerebellum: 0.95,
        brainstem: 0.91,
        somatosensory_left: 0.78,
        somatosensory_right: 0.78,
        nucleus_accumbens: 0.74,
        thalamus: 0.72,
      },
      regionRationales: {
        motor_left:
          'Drives high-output contralateral skeletal muscle recruitment and cadence pacing (BA 4/6).',
        motor_right:
          'Balances bilateral locomotion, posture stabilization, and explosive limb kinematics (BA 4/6).',
        basal_ganglia:
          'Regulates movement vigor, stride/rep automation, and motor program gating.',
        cerebellum:
          'Calibrates dynamic balance, multi-joint coordination, and kinetic timing under load.',
        brainstem:
          'Elevates reticular arousal, cardiorespiratory drive, and catecholamine release for peak exertion.',
        somatosensory_left:
          'Relays contralateral muscle tension and proprioceptive joint-angle feedback (BA 1/2/3).',
        somatosensory_right:
          'Tracks left-side proprioceptive load, footstrike, and spatial equilibrium (BA 1/2/3).',
        nucleus_accumbens:
          'Reinforces physical persistence and post-effort endocannabinoid/dopaminergic reward.',
        thalamus:
          'Routes continuous sensorimotor feedback loops between spinal/cerebellar tracts and cortex.',
      },
      summary:
        'Full-body sensorimotor and subcortical arousal network spanning Motor Cortices, Basal Ganglia, Cerebellum, and Brainstem.',
      source: 'preset',
    },
  },
  creative_writing: {
    label: 'Creative Writing',
    defaultMinutes: 45,
    defaultIntensity: 'deep_flow',
    mapping: {
      domain: 'creative',
      regionWeights: {
        mpfc_dmn: 0.96,
        pcc_precuneus: 0.94,
        tpj_right: 0.92,
        prefrontal_assoc_right: 0.9,
        broca_left: 0.78,
        wernicke_left: 0.76,
        hippocampus: 0.74,
        corpus_callosum: 0.72,
      },
      regionRationales: {
        mpfc_dmn:
          'Generates spontaneous autobiographical imagery, narrative voice, and emotional resonance (BA 10/11).',
        pcc_precuneus:
          'Constructs vivid internal mental scenes and thematic continuity within the Default Mode Network (BA 23/31/7).',
        tpj_right:
          'Supports character perspective-taking, metaphor leaps, and divergent narrative insight (BA 39/22).',
        prefrontal_assoc_right:
          'Links distant semantic concepts into original metaphors and non-linear structural ideas (BA 10/45/47).',
        broca_left:
          'Shapes raw imagery into rhythmic syntax, sentence cadence, and expressive phrasing (BA 44/45).',
        wernicke_left:
          'Supplies rich lexical access and nuanced word-choice selection (BA 22).',
        hippocampus:
          'Recombines episodic memories into novel fictional settings and plot arcs.',
        corpus_callosum:
          'Couples right-hemisphere divergent ideation with left-hemisphere linguistic craft.',
      },
      summary:
        'Default Mode & right-hemisphere associative network coupled with left-hemisphere language crafting.',
      source: 'preset',
    },
  },
};
