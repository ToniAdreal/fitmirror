import { describe, expect, it } from 'vitest';
import { assessGarment, recommendSize, verdictForPoint } from '../fit';
import { garmentById } from '../catalog';
import type { BodyProfile } from '../types';

const profileA: BodyProfile = { heightCm: 172, chestCm: 93, waistCm: 79, hipCm: 96, shoulderCm: 45 };

describe('verdictForPoint boundaries (hand-computed)', () => {
  it('rigid fabric: inside range is true, edges included', () => {
    expect(verdictForPoint('chest', 90, [90, 95], 'rigid').verdict).toBe('true');
    expect(verdictForPoint('chest', 95, [90, 95], 'rigid').verdict).toBe('true');
    expect(verdictForPoint('chest', 93, [90, 95], 'rigid').fits).toBe(true);
  });

  it('rigid fabric: 1 cm over the maximum cannot be worn', () => {
    const v = verdictForPoint('chest', 96, [90, 95], 'rigid');
    expect(v.verdict).toBe('tight');
    expect(v.fits).toBe(false);
  });

  it('stretch fabric gives exactly 3 cm', () => {
    expect(verdictForPoint('chest', 98, [92, 98], 'stretch').verdict).toBe('true');
    const snug = verdictForPoint('chest', 101, [92, 98], 'stretch');
    expect(snug.verdict).toBe('tight');
    expect(snug.fits).toBe(true);
    const over = verdictForPoint('chest', 102, [92, 98], 'stretch');
    expect(over.verdict).toBe('tight');
    expect(over.fits).toBe(false);
  });

  it('knit fabric gives exactly 5 cm', () => {
    expect(verdictForPoint('waist', 79, [70, 74], 'knit').fits).toBe(true);
    expect(verdictForPoint('waist', 80, [70, 74], 'knit').fits).toBe(false);
  });

  it('loose side: 4 cm under the minimum still fits, 5 cm under swims', () => {
    const roomy = verdictForPoint('chest', 88, [92, 98], 'stretch');
    expect(roomy.verdict).toBe('loose');
    expect(roomy.fits).toBe(true);
    const swims = verdictForPoint('chest', 87, [92, 98], 'stretch');
    expect(swims.verdict).toBe('loose');
    expect(swims.fits).toBe(false);
  });

  it('offset is measured from the range midpoint', () => {
    expect(verdictForPoint('chest', 93, [90, 95], 'rigid').offsetCm).toBe(0.5);
    expect(verdictForPoint('chest', 90, [90, 95], 'rigid').offsetCm).toBe(-2.5);
  });
});

describe('size recommendation (Oxford shirt, rigid)', () => {
  const oxford = garmentById('oxford-shirt');

  it('profile A fits M true at every point with score 100', () => {
    const rec = recommendSize(profileA, oxford);
    expect(rec.size).toBe('M');
    expect(rec.score).toBe(100);
    expect(rec.verdict).toBe('true');
    expect(rec.returnRisk).toBe('low');
    expect(rec.points.every((p) => p.verdict === 'true')).toBe(true);
  });

  it('confidence is 0.87: full true ratio minus one borderline point (shoulder 1 cm from edge)', () => {
    expect(recommendSize(profileA, oxford).confidence).toBe(0.87);
  });

  it('L runs loose but wearable, score 90', () => {
    const l = assessGarment(profileA, oxford).find((a) => a.size === 'L')!;
    expect(l.verdict).toBe('loose');
    expect(l.score).toBe(90);
    expect(l.points.every((p) => p.fits)).toBe(true);
  });

  it('S is tight and unwearable, score 55, high return risk', () => {
    const s = assessGarment(profileA, oxford).find((a) => a.size === 'S')!;
    expect(s.verdict).toBe('tight');
    expect(s.score).toBe(55);
    expect(s.returnRisk).toBe('high');
    expect(s.points.every((p) => !p.fits)).toBe(true);
  });

  it('exactly one size is recommended', () => {
    expect(assessGarment(profileA, oxford).filter((a) => a.recommended)).toHaveLength(1);
  });

  it('a larger body moves the recommendation up', () => {
    const big: BodyProfile = { heightCm: 180, chestCm: 104, waistCm: 90, hipCm: 104, shoulderCm: 49 };
    expect(recommendSize(big, oxford).size).toBe('XL');
  });

  it('bottoms weigh waist and hip only', () => {
    const jeans = garmentById('slim-jeans');
    const rec = recommendSize(profileA, jeans);
    expect(rec.points.map((p) => p.point).sort()).toEqual(['hip', 'waist']);
    // waist 79 -> L [77,82] true; hip 96 -> M [94,98] true, L [99,104] loose-fits.
    // L: waist true (0), hip loose-fits (10*0.45=4.5) -> 96 (rounded 100-4.5=95.5->96)
    // M: waist 79 > 76+3=79 -> tight fits (12*0.55=6.6), hip true -> 93
    expect(rec.size).toBe('L');
    expect(rec.score).toBe(96);
  });
});
