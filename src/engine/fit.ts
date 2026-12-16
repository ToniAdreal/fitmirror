import type {
  BodyProfile,
  Fabric,
  FitVerdict,
  Garment,
  GarmentCategory,
  MeasurementPoint,
  PointVerdict,
  ReturnRisk,
  SizeAssessment,
  SizeChartEntry,
} from './types';
import { SIZE_ORDER } from './types';

/** Extra cm a fabric can give beyond the chart maximum before it cannot be worn. */
export const STRETCH_ALLOWANCE_CM: Record<Fabric, number> = {
  rigid: 0,
  stretch: 3,
  knit: 5,
};

/** Below the chart minimum by more than this, the garment swims: not wearable as intended. */
export const LOOSE_TOLERANCE_CM = 4;

/** Which measurement points matter per category, with weights summing to 1. */
export const CATEGORY_WEIGHTS: Record<GarmentCategory, Partial<Record<MeasurementPoint, number>>> = {
  top: { chest: 0.45, shoulder: 0.3, waist: 0.25 },
  dress: { chest: 0.3, waist: 0.35, hip: 0.25, shoulder: 0.1 },
  bottom: { waist: 0.55, hip: 0.45 },
  outerwear: { chest: 0.5, shoulder: 0.3, waist: 0.2 },
};

const POINT_FIELD: Record<MeasurementPoint, keyof BodyProfile> = {
  chest: 'chestCm',
  waist: 'waistCm',
  hip: 'hipCm',
  shoulder: 'shoulderCm',
};

export function bodyValue(profile: BodyProfile, point: MeasurementPoint): number {
  return profile[POINT_FIELD[point]];
}

/**
 * Deterministic per-point verdict.
 * - body inside [lo, hi]                -> true
 * - body above hi, within stretch       -> tight, fits (snug)
 * - body above hi + stretch allowance   -> tight, does not fit
 * - body below lo, within 4 cm          -> loose, fits (roomy)
 * - body below lo - 4 cm                -> loose, does not fit (swims)
 */
export function verdictForPoint(
  point: MeasurementPoint,
  bodyCm: number,
  range: [number, number],
  fabric: Fabric,
): PointVerdict {
  const [lo, hi] = range;
  const allowance = STRETCH_ALLOWANCE_CM[fabric];
  const offsetCm = round1(bodyCm - (lo + hi) / 2);
  let verdict: FitVerdict;
  let fits: boolean;
  let note: string;
  if (bodyCm > hi + allowance) {
    verdict = 'tight';
    fits = false;
    note = `${bodyCm} cm is ${round1(bodyCm - hi)} cm over the ${hi} cm maximum; ${fabric} fabric gives at most ${allowance} cm.`;
  } else if (bodyCm > hi) {
    verdict = 'tight';
    fits = true;
    note = `${bodyCm} cm is ${round1(bodyCm - hi)} cm over the ${hi} cm maximum; the ${fabric} fabric can give that much, expect a snug fit.`;
  } else if (bodyCm >= lo) {
    verdict = 'true';
    fits = true;
    note = `${bodyCm} cm sits inside the ${lo}-${hi} cm range.`;
  } else if (bodyCm >= lo - LOOSE_TOLERANCE_CM) {
    verdict = 'loose';
    fits = true;
    note = `${bodyCm} cm is ${round1(lo - bodyCm)} cm under the ${lo} cm minimum; wearable with a relaxed drape.`;
  } else {
    verdict = 'loose';
    fits = false;
    note = `${bodyCm} cm is ${round1(lo - bodyCm)} cm under the ${lo} cm minimum; the garment will swim at this point.`;
  }
  return { point, bodyCm, range: [lo, hi], offsetCm, verdict, fits, note };
}

function pointPenalty(p: PointVerdict): number {
  if (p.verdict === 'true') return 0;
  if (p.verdict === 'tight') return p.fits ? 12 : 45;
  return p.fits ? 10 : 32;
}

/** Distance to the nearest verdict boundary, in cm. Small means borderline. */
export function boundaryDistanceCm(p: PointVerdict, fabric: Fabric): number {
  const [lo, hi] = p.range;
  const allowance = STRETCH_ALLOWANCE_CM[fabric];
  const boundaries = [lo - LOOSE_TOLERANCE_CM, lo, hi, hi + allowance];
  return Math.min(...boundaries.map((b) => Math.abs(p.bodyCm - b)));
}

export function assessSize(profile: BodyProfile, garment: Garment, entry: SizeChartEntry): SizeAssessment {
  const weights = CATEGORY_WEIGHTS[garment.category];
  const points: PointVerdict[] = [];
  let weightedPenalty = 0;
  let weightSum = 0;
  let trueCount = 0;
  let anyNoFit = false;
  let borderline = 0;

  for (const point of Object.keys(weights) as MeasurementPoint[]) {
    const range = entry[point];
    if (!range) continue;
    const pv = verdictForPoint(point, bodyValue(profile, point), range, garment.fabric);
    points.push(pv);
    const w = weights[point] ?? 0;
    weightedPenalty += pointPenalty(pv) * w;
    weightSum += w;
    if (pv.verdict === 'true') trueCount += 1;
    if (!pv.fits) anyNoFit = true;
    if (boundaryDistanceCm(pv, garment.fabric) <= 1) borderline += 1;
  }

  const score = Math.max(0, Math.min(100, Math.round(100 - (weightSum > 0 ? weightedPenalty / weightSum : 100))));

  const verdict: FitVerdict = anyNoFit
    ? points.some((p) => p.verdict === 'tight' && !p.fits)
      ? 'tight'
      : 'loose'
    : points.some((p) => p.verdict === 'tight')
      ? 'tight'
      : points.some((p) => p.verdict === 'loose')
        ? 'loose'
        : 'true';

  const trueRatio = points.length > 0 ? trueCount / points.length : 0;
  const confidence = clamp01(round2(0.35 + 0.6 * trueRatio - 0.08 * borderline - (anyNoFit ? 0.25 : 0)));

  const returnRisk: ReturnRisk = anyNoFit || score < 65 ? 'high' : score < 85 ? 'medium' : 'low';

  const summary = anyNoFit
    ? `Size ${entry.size} does not fit this body: ${points.filter((p) => !p.fits).map((p) => p.point).join(', ')} out of range.`
    : verdict === 'true'
      ? `Size ${entry.size} fits true at every measured point.`
      : `Size ${entry.size} is wearable, running ${verdict} at ${points.filter((p) => p.verdict === verdict).map((p) => p.point).join(', ')}.`;

  return {
    size: entry.size,
    points,
    score,
    verdict,
    confidence,
    returnRisk,
    recommended: false,
    summary,
  };
}

/** Assess every size; mark exactly one recommended (best score, ties to more true points, then smaller size). */
export function assessGarment(profile: BodyProfile, garment: Garment): SizeAssessment[] {
  const all = garment.sizeChart.map((entry) => assessSize(profile, garment, entry));
  let best: SizeAssessment | null = null;
  for (const a of all) {
    if (
      best === null ||
      a.score > best.score ||
      (a.score === best.score && truePoints(a) > truePoints(best)) ||
      (a.score === best.score &&
        truePoints(a) === truePoints(best) &&
        SIZE_ORDER.indexOf(a.size) < SIZE_ORDER.indexOf(best.size))
    ) {
      best = a;
    }
  }
  if (best) best.recommended = true;
  return all;
}

export function recommendSize(profile: BodyProfile, garment: Garment): SizeAssessment {
  const all = assessGarment(profile, garment);
  const rec = all.find((a) => a.recommended);
  if (!rec) throw new Error('no size assessment produced');
  return rec;
}

function truePoints(a: SizeAssessment): number {
  return a.points.filter((p) => p.verdict === 'true').length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}
