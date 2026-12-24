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
      className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/[0.08] bg-zinc-950/85 px-2.5 py-1.5 backdrop-blur-md"
    >
      <span className="mr-1 hidden items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500 sm:flex">
        <Camera className="h-3 w-3" />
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
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              isActive
                ? 'bg-zinc-100 text-zinc-950'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
            }`}
          >
            {preset.label}
          </button>
        );
      })}

      <div className="mx-1 h-3.5 w-px bg-white/[0.1]" />

      <button
        type="button"
        data-testid="auto-rotate-toggle"
        aria-pressed={autoRotate}
        onClick={onToggleAutoRotate}
        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
          autoRotate
            ? 'bg-zinc-800 text-zinc-100'
            : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
        }`}
      >
        <RefreshCw
          className={`h-3 w-3 ${autoRotate ? 'animate-spin' : ''}`}
          style={autoRotate ? { animationDuration: '6s' } : undefined}
        />
        Rotate
      </button>
    </nav>
  );
}
