import type { BodyProfile, FitVerdict, GarmentCategory, MeasurementPoint, SizeAssessment } from './types';
import { bodyValue } from './fit';

/**
 * Geometry for the offline SVG try-on preview. All numbers are in a
 * 200 x 320 viewBox. The body outline scales with the shopper's real
 * measurements; the garment outline scales with the chosen size's chart
 * midpoints, so tight/loose reads visually before any AI try-on runs.
 */

export interface SilhouetteBand {
  point: MeasurementPoint;
  y: number;
  bodyHalfWidth: number;
  garmentHalfWidth: number;
  verdict: FitVerdict;
  fits: boolean;
}

export interface SilhouetteModel {
  viewBox: string;
  centerX: number;
  bodyPath: string;
  garmentPath: string;
  bands: SilhouetteBand[];
  garmentTopY: number;
  garmentBottomY: number;
}

const CENTER_X = 100;
const TOP_Y = 30;
const BOTTOM_Y = 300;

/** y positions (viewBox units) for each measurement point on the figure. */
export const POINT_Y: Record<MeasurementPoint, number> = {
  shoulder: 62,
  chest: 96,
  waist: 150,
  hip: 188,
};

/** Half-width in viewBox units for a circumference in cm. Monotonic in cm. */
export function halfWidthForCircumference(cm: number): number {
  // Circumference -> diameter -> radius, scaled to the figure.
  return Math.round(((cm / Math.PI) * 1.55) * 10) / 10;
}

function outlinePath(halfWidths: { y: number; hw: number }[], topY: number, bottomY: number): string {
  const right = halfWidths.map((p) => `${CENTER_X + p.hw},${p.y}`);
  const left = [...halfWidths].reverse().map((p) => `${CENTER_X - p.hw},${p.y}`);
  return `M ${CENTER_X},${topY} L ${right.join(' L ')} L ${CENTER_X},${bottomY} L ${left.join(' L ')} Z`;
}

const BODY_POINTS: MeasurementPoint[] = ['shoulder', 'chest', 'waist', 'hip'];

export function silhouetteModel(
  profile: BodyProfile,
  assessment: SizeAssessment,
  category: GarmentCategory,
  garmentLengthCm: number,
): SilhouetteModel {
  // Body outline: all four points, height-scaled vertical extent.
  const heightScale = profile.heightCm / 170;
  const bodyHalf = BODY_POINTS.map((point) => ({
    y: Math.round(TOP_Y + (POINT_Y[point] - TOP_Y) * heightScale),
    hw: halfWidthForCircumference(bodyValue(profile, point)),
  }));
  const bodyBottom = Math.round(TOP_Y + (BOTTOM_Y - TOP_Y) * heightScale);

  // Garment outline: chart midpoints for the assessed points.
  const garmentHalf = assessment.points.map((p) => ({
    y: Math.round(TOP_Y + (POINT_Y[p.point] - TOP_Y) * heightScale),
    hw: halfWidthForCircumference((p.range[0] + p.range[1]) / 2),
  }));

  const garmentTopY = category === 'bottom' ? Math.round(TOP_Y + (POINT_Y.waist - 8 - TOP_Y) * heightScale) : TOP_Y + 18;
  const garmentBottomY = Math.min(
    bodyBottom,
    Math.round(garmentTopY + garmentLengthCm * 1.35 * heightScale),
  );

  const bands: SilhouetteBand[] = assessment.points.map((p) => ({
    point: p.point,
    y: Math.round(TOP_Y + (POINT_Y[p.point] - TOP_Y) * heightScale),
    bodyHalfWidth: halfWidthForCircumference(p.bodyCm),
    garmentHalfWidth: halfWidthForCircumference((p.range[0] + p.range[1]) / 2),
    verdict: p.verdict,
    fits: p.fits,
  }));

  return {
    viewBox: '0 0 200 340',
    centerX: CENTER_X,
    bodyPath: outlinePath(bodyHalf, TOP_Y, bodyBottom),
    garmentPath: outlinePath(garmentHalf, garmentTopY, garmentBottomY),
    bands,
    garmentTopY,
    garmentBottomY,
  };
}
