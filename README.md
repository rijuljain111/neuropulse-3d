# NeuroPulse 3D — Neuroplasticity, Habits & Agentic Coach Visualizer

[![Live App](https://img.shields.io/badge/Live%20Demo-neuropulse--3d.vercel.app-06b6d4?style=for-the-badge&logo=vercel&logoColor=white)](https://neuropulse-3d.vercel.app)

> **Live App:** [https://neuropulse-3d.vercel.app](https://neuropulse-3d.vercel.app)

**NeuroPulse 3D** is an interactive 3D brain visualization, habit-balance tracker, and neuroplasticity simulator built with React, Three.js / React Three Fiber, TypeScript, and Vite. It maps daily study, music, exercise, and **negative screen-time** logs onto a **24-region anatomical brain connectome**, combining **simulated Hebbian/LTP strengthening & exponential activation decay**, an **EWMA + OLS Machine Learning goal forecaster**, an **offline Neuroscience RAG engine**, and a **multi-step Agentic Neuro Coach**.

---

## Scientific Theory, Math & AI Architecture

### 1. Anatomical 3D Brain Model & Rendering Pipeline
Generated offline via [`scripts/generate_brain_models.py`](./scripts/generate_brain_models.py) (`numpy` + `scipy`) from `nilearn` FreeSurfer `fsaverage5` pial surfaces, `brainbrowser` AAL-78 cortical parcellation & DBS subcortical nuclei, and MNI ICBM152 templates (scaled `MNI_TO_SCENE_SCALE = 0.015`, outward winding fix, Taubin smoothing `λ = 0.52`, `μ = -0.54`, `12` iterations) into `public/models/brain_cortex.glb` and `brain_subcortical.glb` (with procedural fallback if GLB loading fails):

- **24 Brain Regions** (`16` cortical + `8` subcortical/deep: hippocampus, amygdala, basal ganglia, nucleus accumbens, thalamus, cerebellum, brainstem, corpus callosum).
- **7 Functional Networks:** Central Executive (CEN), Default Mode (DMN), Salience, Sensorimotor, Auditory/Language, Limbic/Reward, Visual.
- **25 White-Matter Pathways:** Catmull-Rom spline tracts (`TubeGeometry`) connecting hemispheres and lobes with animated electrical pulses.
- **Minimalistic Matte-Black Visualization:** custom Fresnel edge-glow shell and selective Bloom (`luminanceThreshold = 1.08`, `intensity = 0.18`). Only the **top 4 focal active regions** illuminate per session so tasks highlight pinpoint circuits instead of washing out an entire hemisphere.

### 2. Neuroplasticity Simulation (LTP, Hebbian Coupling & Decay)
Implemented in [`src/services/neuroplasticity.ts`](./src/services/neuroplasticity.ts) (`S_0 = 0.15`, `S_max = 3.0`, `P_max = 2.5`; negative-polarity `Screen Time` logs never trigger cortical LTP):

- **Long-Term Potentiation (LTP) Update per Positive Session:**
  $$\Delta S = \left(\frac{\max(1, \text{mins})}{30}\right)^{0.75} \cdot m_{\text{intensity}} \cdot w_r \cdot 0.35 \cdot \left(1 + 0.12 \cdot \min(n_r - 1,\; 5)\right)$$
  where $m_{\text{intensity}} = 1.65$ (`deep_flow`) or `1.0` (`low`), $w_r$ is region activation weight, and $n_r$ is cumulative session count (capping repetition bonus at `1.6×`).
- **Hebbian Pathway Coupling:** $P_{uv} = \min\!\left(2.5,\; \sqrt{S_u \cdot S_v}\right)$ — tracts thicken and accelerate impulses as both endpoint regions fire repeatedly.
- **Acute Activation Decay:** exponential fade back to resting dark state with half-life **`T½ = 2.0 hours`** and cutoff floor **`0.08`** (~7.3 hours to return to baseline `0`; ticks every `60 s`):
  $$d(t) = e^{-\ln(2)\,\cdot\, t_{\text{hours}} / 2.0}$$
  Cumulative LTP stays preserved while acute task glow fades naturally.
- **Overall Neuro-Balance Score (`0–100`):**
  - **Volume (`0–40`):** $40 \cdot (1 - e^{-\text{effectiveMinutes} / 110})$ (`deep_flow = 1.5×`, `low = 0.75×`).
  - **Cognitive Diversity (`0–35`):** `55%` Left/Right hemisphere balance ($1 - |L - R| / (L + R)$) + `45%` network coverage (`uniqueNetworks / 5`).
  - **Consistency (`0–25`):** session count progress (`50%`) + deep-flow ratio (`50%`).

### 3. Positive / Negative Habits, Screen Time & Accuracy Tracker (`src/services/habits.ts`)
Tracks positive habits (Studying, Exercising, Playing Guitar, Swimming, Table Tennis) alongside negative **Screen Time**:
- **7-Day Diverging Balance Graph (`BalanceGraph.tsx`):** SVG chart plotting emerald positive study/habit minutes above zero and rose negative screen-time minutes below zero (`netMinutes = positive - negative`).
- **Daily Accuracy Score:**
  $$\text{accuracyPct} = \operatorname{round}\!\left(\left(0.55 \cdot \frac{\text{completedPositive}}{\text{totalPositive}} + 0.45 \cdot \frac{\text{positiveMinutes}}{\text{positiveMinutes} + \text{negativeMinutes}}\right) \times 100\right)$$

### 4. Machine Learning Goal Forecaster — EWMA + OLS (`src/services/habitML.ts`)
Learns daily velocity from your logged book pages, video minutes, or skill practice:
- Reconstructs a dense daily cumulative series from first log to today and computes both an **Ordinary Least Squares (OLS) slope** ($R^2$ goodness-of-fit) and an **Exponentially Weighted Moving Average (`α = 0.35`)**.
- **Blended Rate:** `rawRate = 0.55 × OLS_slope + 0.45 × max(EWMA, 0)` (with `baseline` fallback at 0 logs and `ewma-blend` at 1 log).
- Detects **trend** (`accelerating`, `steady`, `slowing`), computes **confidence %**, predicts **expected finish date**, and calculates **`faster20DaysSaved`** (days saved at `+20%` pace).
- Habit outcome forecasts project `30d` / `90d` hours and mastery stages (`Initiation`, `Consolidating`, `Myelinating`, `Automated Flow`).

### 5. Offline Hybrid Neuroscience RAG (`src/data/neuroCorpus.ts` & `src/services/neuroRag.ts`)
Retrieves grounded citations from an **11-chunk corpus** (`6` peer-reviewed papers with verified DOIs — Bliss & Lømo 1973, Miller & Cohen 2001, Zatorre et al. 2007, Erickson et al. 2011, Dayan & Cohen 2011, Beaty et al. 2016 — plus `5` Allen Brain Atlas / HCP 2024 summaries) using **log-scaled TF × smoothed IDF** plus boosts for multi-word phrases (`+3.0`), region IDs (`+4.0`), and cognitive domains (`+2.25`). Also grounds the optional client-side Gemini (`gemini-2.5-flash`) task classifier.

### 6. Agentic Neuro Coach (`src/services/neuroCoach.ts`)
Deterministic multi-step planner inspecting live state to emit up to **3 prioritized 1-click Focus Timer blocks**:
1. **Observe** today's `+positive / −screen / net / accuracy %`.
2. **Diagnose screen-time drag** (`neg > pos`) → schedules a high-priority recovery block (`clamp(gap, 25, 60)` min).
3. **Diagnose left-hemisphere overload** (`leftPct ≥ 62` & `≥ 30m` logged) → recommends a bilateral motor/music/creative rebalance block.
4. **Check urgent ML learning goals** → schedules the closest active goal to keep finish dates on track.
5. **Fill remaining slots** with unchecked positive habits or a `25m` consolidation review.

---

## Tech Stack & Data Sync

- **Frontend / 3D:** React `19`, TypeScript, Vite `8`, Tailwind CSS `4`, Three.js / React Three Fiber / `@react-three/drei` / `@react-three/postprocessing`, Lucide React.
- **Cloud Sync (Optional):** Supabase Realtime (`neuropulse_habits`, `neuropulse_sessions`, `neuropulse_goals`, channel `neuropulse-sync`), falling back seamlessly to `localStorage` offline.
  - *Security note:* The current client uses the publishable/anon key directly without user login (`persistSession: false`). Before exposing a fork publicly with personal data, enable Supabase Auth and `user_id = auth.uid()` RLS policies.
- **AI Classifier:** Works 100% offline via a 7-domain keyword classifier; optionally accepts a user-provided Gemini API key stored locally in `localStorage` (`neuropulse_gemini_api_key`).
- **Testing:** Vitest unit tests (`src/data/__tests__/`, `src/services/__tests__/`) + Playwright headless WebGL E2E script (`tests/e2e/verify-neuropulse.mjs`).

---

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Optional | Enables Supabase Realtime sync (otherwise local-only) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Optional | Supabase publishable/anon key (legacy fallback: `VITE_SUPABASE_ANON_KEY`) |

---

## Run Locally

```bash
npm install
npm run dev        # Vite dev server on port 5173
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests
npm run build      # Production build
```

---

## Author

Built by **Rijul Jain** · Computer Science & Bioscience, Uka Tarsadia University, Bardoli  
Portfolio: [https://rijul-jain.vercel.app](https://rijul-jain.vercel.app)
