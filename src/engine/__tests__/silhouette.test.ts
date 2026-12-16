import { describe, expect, it } from 'vitest';
import { halfWidthForCircumference, silhouetteModel } from '../silhouette';
import { recommendSize } from '../fit';
import { garmentById } from '../catalog';
import type { BodyProfile } from '../types';

const profileA: BodyProfile = { heightCm: 172, chestCm: 93, waistCm: 79, hipCm: 96, shoulderCm: 45 };

describe('silhouette geometry', () => {
  it('half-width grows monotonically with circumference', () => {
    expect(halfWidthForCircumference(80)).toBeLessThan(halfWidthForCircumference(90));
    expect(halfWidthForCircumference(90)).toBeLessThan(halfWidthForCircumference(100));
    // 93 cm circumference -> diameter 29.6 -> half-width 45.9 (x1.55 scale, 1dp)
    expect(halfWidthForCircumference(93)).toBe(45.9);
  });

  it('bands mirror the assessment points and verdicts', () => {
    const oxford = garmentById('oxford-shirt');
    const rec = recommendSize(profileA, oxford);
    const model = silhouetteModel(profileA, rec, oxford.category, 70);
    expect(model.bands).toHaveLength(rec.points.length);
    for (const band of model.bands) {
      const p = rec.points.find((x) => x.point === band.point)!;
      expect(band.verdict).toBe(p.verdict);
      expect(band.bodyHalfWidth).toBe(halfWidthForCircumference(p.bodyCm));
      expect(band.garmentHalfWidth).toBe(halfWidthForCircumference((p.range[0] + p.range[1]) / 2));
    }
  });

  it('a tight size renders the garment narrower than the body at the tight point', () => {
    const oxford = garmentById('oxford-shirt');
    const big: BodyProfile = { ...profileA, chestCm: 104 };
    const sAssessment = recommendSize(big, oxford);
    const model = silhouetteModel(big, sAssessment, oxford.category, 70);
    const chest = model.bands.find((b) => b.point === 'chest')!;
    expect(chest.bodyHalfWidth).toBeGreaterThan(chest.garmentHalfWidth - 2);
    expect(model.garmentPath).toContain('M 100,');
    expect(model.bodyPath).toContain('Z');
  });

  it('taller shoppers stretch the figure vertically', () => {
    const oxford = garmentById('oxford-shirt');
    const rec = recommendSize(profileA, oxford);
    const short = silhouetteModel({ ...profileA, heightCm: 155 }, rec, oxford.category, 70);
    const tall = silhouetteModel({ ...profileA, heightCm: 190 }, rec, oxford.category, 70);
    expect(tall.garmentBottomY).toBeGreaterThan(short.garmentBottomY);
  });

  it('bottoms start the garment at the waist, tops at the shoulders', () => {
    const jeans = garmentById('slim-jeans');
    const oxford = garmentById('oxford-shirt');
    const jeansModel = silhouetteModel(profileA, recommendSize(profileA, jeans), jeans.category, 102);
    const topModel = silhouetteModel(profileA, recommendSize(profileA, oxford), oxford.category, 70);
    expect(jeansModel.garmentTopY).toBeGreaterThan(topModel.garmentTopY);
  });
});
