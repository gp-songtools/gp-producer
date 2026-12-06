import type { LayoutFigure } from '../types/blueprint';

/** Flat colours a stand-in can take (red, green, blue each 0 to 1). Saturated and clearly unlike the grey set. */
export const FIGURE_COLORS: Record<NonNullable<LayoutFigure['color']>, [number, number, number]> = {
  red: [0.8, 0.1, 0.1],
  blue: [0.1, 0.25, 0.85],
  green: [0.1, 0.65, 0.2],
  orange: [0.95, 0.45, 0.05],
  yellow: [0.9, 0.8, 0.1],
  purple: [0.5, 0.15, 0.7],
  /**
   * Muted tones, in the linear values the render takes (the sRGB hex codes #4E657A, #A68E6E and #6E7554 converted).
   * Tests 17 to 19: a muted slate and a muted ochre, each replaced by its character with "Replace the solid <colour> placeholder figure", did not bleed into the result.
   */
  slate: [0.076, 0.13, 0.195],
  ochre: [0.381, 0.27, 0.156],
  olive: [0.156, 0.178, 0.089],
  beige: [0.8, 0.68, 0.48],
};

export const FIGURE_COLOR_NAMES = Object.keys(FIGURE_COLORS) as NonNullable<LayoutFigure['color']>[];
