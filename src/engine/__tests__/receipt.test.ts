import { describe, expect, it } from 'vitest';
import { buildReceipt, canonicalJson, fnv1a64Hex, receiptToMarkdown, verifyReceipt } from '../receipt';
import { recommendSize } from '../fit';
import { garmentById } from '../catalog';
import type { BodyProfile, FitReceipt } from '../types';

const profileA: BodyProfile = { heightCm: 172, chestCm: 93, waistCm: 79, hipCm: 96, shoulderCm: 45 };
const oxford = garmentById('oxford-shirt');

function freshReceipt(): FitReceipt {
  return buildReceipt(profileA, oxford, recommendSize(profileA, oxford), 'mock', '2026-12-16T09:00:00Z');
}

function reseal(r: FitReceipt): FitReceipt {
  const { seal: _old, ...body } = r;
  return { ...body, seal: fnv1a64Hex(canonicalJson(body)) };
}

describe('fit receipt seal and verification', () => {
  it('a fresh receipt verifies', () => {
    const r = freshReceipt();
    expect(r.chosenSize).toBe('M');
    expect(verifyReceipt(r)).toEqual({ ok: true, problems: [] });
  });

  it('seal is 16 hex chars and deterministic', () => {
    const a = freshReceipt();
    const b = freshReceipt();
    expect(a.seal).toMatch(/^[0-9a-f]{16}$/);
    expect(a.seal).toBe(b.seal);
  });

  it('editing the score breaks the seal', () => {
    const r = freshReceipt();
    r.score = 100;
    r.confidence = 1;
    const v = verifyReceipt(r);
    expect(v.ok).toBe(false);
    expect(v.problems.join(' ')).toContain('seal');
  });

  it('editing a verdict and resealing is still caught by re-derivation', () => {
    const r = freshReceipt();
    const chest = r.points.find((p) => p.point === 'chest')!;
    chest.verdict = 'loose';
    const forged = reseal(r);
    const v = verifyReceipt(forged);
    expect(v.ok).toBe(false);
    expect(v.problems.join(' ')).toContain('chest');
    expect(v.problems.join(' ')).not.toContain('seal does not recompute');
  });

  it('inflating body measurements and resealing is caught', () => {
    const r = freshReceipt();
    r.profile = { ...r.profile, chestCm: 120 };
    const forged = reseal(r);
    const v = verifyReceipt(forged);
    expect(v.ok).toBe(false);
    expect(v.problems.length).toBeGreaterThan(0);
  });

  it('swapping the chosen size label and resealing is caught', () => {
    const r = freshReceipt();
    r.chosenSize = 'S';
    const forged = reseal(r);
    const v = verifyReceipt(forged);
    expect(v.ok).toBe(false);
    expect(v.problems.join(' ')).toContain('does not match the embedded chart entry');
  });

  it('markdown export carries size, verdicts, and seal', () => {
    const md = receiptToMarkdown(freshReceipt());
    expect(md).toContain('Chosen size: M');
    expect(md).toContain('| chest | 93 | 90-95 | true | yes |');
    expect(md).toContain('Seal:');
    expect(md).toContain('mock (offline silhouette preview)');
  });
});
