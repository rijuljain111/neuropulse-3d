import { Camera, RefreshCw } from 'lucide-react';
import { CAMERA_PRESETS } from '../../data/brainAtlas';
import type { CameraPreset } from '../../types/neuro';

interface CameraControlsBarProps {
  activePreset: CameraPreset;
  onSelectPreset: (preset: CameraPreset) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
}

const PRESET_ORDER: CameraPreset[] = [
  'connectome',
  'frontal',
  'temporal',
  'parietal',
  'occipital',
  'cerebellum',
];

export function CameraControlsBar({
  activePreset,
  onSelectPreset,
  autoRotate,
  onToggleAutoRotate,
}: CameraControlsBarProps) {
  return (
    <nav
      aria-label="Camera Presets and Orbit Controls"
      className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-cyan-500/20 bg-[#070b14]/80 px-3 py-1.5 shadow-2xl backdrop-blur-md"
    >
      <span className="mr-1 hidden items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-400 sm:flex">
        <Camera className="h-3.5 w-3.5 text-cyan-400" />
        View
      </span>

      {PRESET_ORDER.map((presetKey) => {
        const preset = CAMERA_PRESETS[presetKey];
        const isActive = activePreset === presetKey;
        return (
          <button
            key={presetKey}
            type="button"
            data-testid={`camera-preset-${presetKey}`}
            onClick={() => onSelectPreset(presetKey)}
            className={`rounded-xl border px-2.5 py-1 text-[11px] font-medium transition ${
              isActive
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100 shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200'
            }`}
          >
            {preset.label}
          </button>
        );
      })}

      <div className="mx-1 h-4 w-px bg-slate-700/70" />

      <button
        type="button"
        data-testid="auto-rotate-toggle"
        aria-pressed={autoRotate}
        onClick={onToggleAutoRotate}
        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition ${
          autoRotate
            ? 'border-violet-400/60 bg-violet-500/25 text-violet-100 shadow-[0_0_12px_rgba(168,85,247,0.25)]'
            : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-violet-400/40 hover:text-violet-200'
        }`}
      >
        <RefreshCw
          className={`h-3 w-3 ${autoRotate ? 'animate-spin text-violet-300' : ''}`}
          style={autoRotate ? { animationDuration: '5s' } : undefined}
        />
        Auto-Rotate
      </button>
    </nav>
  );
}
