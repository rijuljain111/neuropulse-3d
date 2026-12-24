import type { Hemisphere } from '../types/neuro';

export type ActivationPolarity = 'positive' | 'negative' | 'none';

export interface ShellColorSpec {
  baseColor: string;
  rimColor: string;
  coreColor: string;
  rimOpacity: number;
}

/**
 * Distinct, restrained dark-glass architectural colors for Left vs Right cortex.
 * Left hemisphere = cool Blue; Right hemisphere = Emerald Green.
 */
export const HEMISPHERE_SHELL_COLORS: Record<'left' | 'right', ShellColorSpec> = {
  left: {
    baseColor: '#101d30',
    rimColor: '#38bdf8',
    coreColor: '#0b1628',
    rimOpacity: 0.36,
  },
  right: {
    baseColor: '#0d221c',
    rimColor: '#34d399',
    coreColor: '#081a15',
    rimOpacity: 0.36,
  },
};

export interface RegionColorPalette {
  meshColor: string;
  emissiveColor: string;
  coreColor: string;
  haloColor: string;
  dotClass: string;
  chipClass: string;
}

const NEGATIVE_PALETTE: RegionColorPalette = {
  meshColor: '#fb7185',
  emissiveColor: '#f43f5e',
  coreColor: '#fecdd3',
  haloColor: '#f43f5e',
  dotClass: 'bg-rose-400',
  chipClass: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
};

const LEFT_POSITIVE_PALETTE: RegionColorPalette = {
  meshColor: '#38bdf8',
  emissiveColor: '#0ea5e9',
  coreColor: '#bae6fd',
  haloColor: '#38bdf8',
  dotClass: 'bg-sky-400',
  chipClass: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
};

const RIGHT_POSITIVE_PALETTE: RegionColorPalette = {
  meshColor: '#34d399',
  emissiveColor: '#10b981',
  coreColor: '#a7f3d0',
  haloColor: '#34d399',
  dotClass: 'bg-emerald-400',
  chipClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
};

const BILATERAL_POSITIVE_PALETTE: RegionColorPalette = {
  meshColor: '#2dd4bf',
  emissiveColor: '#14b8a6',
  coreColor: '#99f6e4',
  haloColor: '#2dd4bf',
  dotClass: 'bg-teal-400',
  chipClass: 'border-teal-400/30 bg-teal-500/15 text-teal-200',
};

export function getRegionColorPalette(
  hemisphere: Hemisphere,
  polarity: ActivationPolarity = 'positive',
): RegionColorPalette {
  if (polarity === 'negative') return NEGATIVE_PALETTE;
  if (hemisphere === 'left') return LEFT_POSITIVE_PALETTE;
  if (hemisphere === 'right') return RIGHT_POSITIVE_PALETTE;
  return BILATERAL_POSITIVE_PALETTE;
}

export function getPathwayColor(
  fromHemisphere: Hemisphere,
  toHemisphere: Hemisphere,
  polarity: ActivationPolarity = 'positive',
): { tube: string; impulse: string } {
  if (polarity === 'negative') {
    return { tube: '#fb7185', impulse: '#ffe4e6' };
  }
  if (fromHemisphere === 'left' && toHemisphere === 'left') {
    return { tube: '#38bdf8', impulse: '#e0f2fe' };
  }
  if (fromHemisphere === 'right' && toHemisphere === 'right') {
    return { tube: '#34d399', impulse: '#d1fae5' };
  }
  return { tube: '#2dd4bf', impulse: '#ccfbf1' };
}
