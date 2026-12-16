import type {
  BodyProfile,
  FitReceipt,
  Garment,
  ReceiptVerification,
  SizeAssessment,
} from './types';
import { assessSize } from './fit';

/** FNV-1a 64-bit over UTF-8, hex. Deterministic across browser and tests. */
export function fnv1a64Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const b of bytes) {
    hash ^= BigInt(b);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Canonical JSON: object keys sorted recursively, so seals are order-independent. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function sealBody(receipt: Omit<FitReceipt, 'seal'>): string {
  return fnv1a64Hex(canonicalJson(receipt));
}

export function buildReceipt(
  profile: BodyProfile,
  garment: Garment,
  assessment: SizeAssessment,
  tryOnMode: 'mock' | 'clothsy',
  issuedAt: string,
): FitReceipt {
  const entry = garment.sizeChart.find((e) => e.size === assessment.size);
  if (!entry) throw new Error(`size ${assessment.size} not in chart for ${garment.id}`);
  const body: Omit<FitReceipt, 'seal'> = {
    version: 1,
    issuedAt,
    profile: { ...profile },
    garmentId: garment.id,
    garmentName: garment.name,
    category: garment.category,
    fabric: garment.fabric,
    chosenSize: assessment.size,
    chartEntry: structuredClone(entry),
    points: structuredClone(assessment.points),
    score: assessment.score,
    verdict: assessment.verdict,
    confidence: assessment.confidence,
    returnRisk: assessment.returnRisk,
    tryOnMode,
  };
  return { ...body, seal: sealBody(body) };
}

/**
 * Verify a receipt two ways:
 * 1. the seal must recompute from the receipt body;
 * 2. every verdict, score, and risk value must re-derive from the embedded
 *    profile + chart snapshot, so an edited-and-resealed receipt still fails.
 */
export function verifyReceipt(receipt: FitReceipt): ReceiptVerification {
  const problems: string[] = [];
  const { seal, ...body } = receipt;
  if (sealBody(body) !== seal) problems.push('seal does not recompute from the receipt body');
  if (receipt.chosenSize !== receipt.chartEntry.size) {
    problems.push(`chosen size ${receipt.chosenSize} does not match the embedded chart entry ${receipt.chartEntry.size}`);
  }

  const garmentStub: Garment = {
    id: receipt.garmentId,
    name: receipt.garmentName,
    category: receipt.category,
    fabric: receipt.fabric,
    priceUsd: 0,
    color: '#000000',
    imageUrl: '',
    sizeChart: [receipt.chartEntry],
  };
  const derived = assessSize(receipt.profile, garmentStub, receipt.chartEntry);

  if (derived.score !== receipt.score) {
    problems.push(`score re-derives to ${derived.score}, receipt claims ${receipt.score}`);
  }
  if (derived.verdict !== receipt.verdict) {
    problems.push(`verdict re-derives to ${derived.verdict}, receipt claims ${receipt.verdict}`);
  }
  if (derived.returnRisk !== receipt.returnRisk) {
    problems.push(`return risk re-derives to ${derived.returnRisk}, receipt claims ${receipt.returnRisk}`);
  }
  if (derived.confidence !== receipt.confidence) {
    problems.push(`confidence re-derives to ${derived.confidence}, receipt claims ${receipt.confidence}`);
  }
  for (const dp of derived.points) {
    const rp = receipt.points.find((p) => p.point === dp.point);
    if (!rp) {
      problems.push(`missing point verdict for ${dp.point}`);
      continue;
    }
    if (rp.verdict !== dp.verdict || rp.fits !== dp.fits || rp.bodyCm !== dp.bodyCm) {
      problems.push(
        `point ${dp.point} re-derives to ${dp.verdict}/fits=${dp.fits} at ${dp.bodyCm} cm, receipt claims ${rp.verdict}/fits=${rp.fits} at ${rp.bodyCm} cm`,
      );
    }
  }
  return { ok: problems.length === 0, problems };
}

export function receiptToMarkdown(r: FitReceipt): string {
  const lines = [
    `# FitMirror fit receipt`,
    ``,
    `- Garment: ${r.garmentName} (${r.garmentId})`,
    `- Chosen size: ${r.chosenSize}`,
    `- Verdict: ${r.verdict} · score ${r.score}/100 · confidence ${Math.round(r.confidence * 100)}% · return risk ${r.returnRisk}`,
    `- Body: height ${r.profile.heightCm} cm, chest ${r.profile.chestCm}, waist ${r.profile.waistCm}, hip ${r.profile.hipCm}, shoulder ${r.profile.shoulderCm}`,
    `- Try-on mode: ${r.tryOnMode === 'mock' ? 'mock (offline silhouette preview)' : 'Clothsy AI try-on'}`,
    `- Issued: ${r.issuedAt}`,
    `- Seal: ${r.seal}`,
    ``,
    `| Point | Body (cm) | Size range (cm) | Verdict | Fits |`,
    `|---|---|---|---|---|`,
    ...r.points.map(
      (p) => `| ${p.point} | ${p.bodyCm} | ${p.range[0]}-${p.range[1]} | ${p.verdict} | ${p.fits ? 'yes' : 'no'} |`,
    ),
    ``,
    `Verify: recompute the seal over this receipt and re-derive every verdict from the body measurements and size chart above.`,
  ];
  return lines.join('\n');
}
