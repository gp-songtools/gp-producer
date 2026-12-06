import type { LayoutFigure } from '../types/blueprint';

/** Flat colours a stand-in can take (red, green, blue each 0 to 1). Saturated and clearly unlike the grey set. */
export const FIGURE_COLORS: Record<NonNullable<LayoutFigure['color']>, [number, number, number]> = {
  red: [0.8, 0.1, 0.1],
  blue: [0.1, 0.25, 0.85],
  green: [0.1, 0.65, 0.2],
  orange: [0.95, 0.45, 0.05],
  yellow: [0.9, 0.8, 0.1],
  purple: [0.5, 0.15, 0.7],
  /** Muted tones for when a saturated colour tints the scene (colour bleed onto walls or rim light). */
  slate: [0.25, 0.35, 0.55],
  beige: [0.8, 0.68, 0.48],
};

export const FIGURE_COLOR_NAMES = Object.keys(FIGURE_COLORS) as NonNullable<LayoutFigure['color']>[];
