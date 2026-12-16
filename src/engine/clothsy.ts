import type { SizeName } from './types';
import { fnv1a64Hex } from './receipt';

/**
 * Clothsy AI try-on adapter.
 *
 * Documented API (https://clothsyai.fabricvton.com/docs/api/, read 2026-12-16):
 * - Base URL https://api.clothsyai.fabricvton.com/api/v1
 * - Auth: Authorization: Bearer <key> on every request; server-side only.
 * - POST /images (file) -> { id: "img_..." } valid 24h; or pass a public HTTPS URL.
 * - POST /tryons { person: {imageId|url}, garment: {imageId|url}, title, consent: true } -> { id }
 * - GET /tryons/{id} poll every 2-3s until status success|failed; result carries resultUrl.
 * - 1 credit per finished try-on; failed try-ons refund automatically.
 *
 * FitMirror ships mock-first: until a team key arrives, MockTryOnAdapter
 * returns a deterministic offline result and the UI labels it MOCK MODE.
 * The live adapter below builds the exact documented requests; it must run
 * behind a server proxy so the key never reaches the browser.
 */

export const CLOTHSY_BASE_URL = 'https://api.clothsyai.fabricvton.com/api/v1';

/** HackTheFashion teams receive 100 try-ons; the API bills 1 credit per finished try-on. */
export const TEAM_TRYON_QUOTA = 100;

export interface TryOnInput {
  /** Uploaded image id ("img_...") or public HTTPS URL of the shopper photo. */
  personImage: string;
  /** Uploaded image id or public HTTPS URL of the garment image. */
  garmentImage: string;
  /** Product title; the engine uses it to identify the garment kind. */
  garmentTitle: string;
  garmentId: string;
  size: SizeName;
  /** Shopper agreement to photo processing. Required true by the API. */
  consent: boolean;
}

export interface TryOnResult {
  mode: 'mock' | 'clothsy';
  status: 'success' | 'failed';
  /** Live mode: Clothsy result image URL. Mock mode: deterministic placeholder reference. */
  resultUrl: string;
  /** Deterministic fingerprint of the request, used for caching and receipts. */
  requestFingerprint: string;
  creditsUsed: number;
  aiLabelled: boolean;
}

export interface HttpRequestShape {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: unknown;
}

function imageRef(ref: string): { imageId: string } | { url: string } {
  return ref.startsWith('img_') ? { imageId: ref } : { url: ref };
}

export function buildCreateTryOnRequest(input: TryOnInput, apiKey: string): HttpRequestShape {
  if (!input.consent) throw new Error('Clothsy requires consent: true; the shopper must agree to photo processing');
  if (!apiKey) throw new Error('Clothsy API key missing; keep it server-side only');
  return {
    url: `${CLOTHSY_BASE_URL}/tryons`,
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: {
      person: imageRef(input.personImage),
      garment: imageRef(input.garmentImage),
      title: input.garmentTitle,
      consent: true,
    },
  };
}

export function buildPollRequest(tryOnId: string, apiKey: string): HttpRequestShape {
  if (!apiKey) throw new Error('Clothsy API key missing; keep it server-side only');
  return {
    url: `${CLOTHSY_BASE_URL}/tryons/${encodeURIComponent(tryOnId)}`,
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
  };
}

export function buildUploadImageRequest(apiKey: string): HttpRequestShape {
  if (!apiKey) throw new Error('Clothsy API key missing; keep it server-side only');
  return {
    url: `${CLOTHSY_BASE_URL}/images`,
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: '<multipart file: JPEG or PNG, up to 4 MB>',
  };
}

export function requestFingerprint(input: TryOnInput): string {
  return fnv1a64Hex(
    [input.personImage, input.garmentImage, input.garmentTitle, input.garmentId, input.size].join('|'),
  );
}

export class QuotaTracker {
  private used = 0;
  constructor(private readonly quota: number = TEAM_TRYON_QUOTA) {}
  get remaining(): number {
    return Math.max(0, this.quota - this.used);
  }
  get usedCount(): number {
    return this.used;
  }
  /** Reserve one credit. Returns false when the quota is exhausted. */
  tryConsume(): boolean {
    if (this.used >= this.quota) return false;
    this.used += 1;
    return true;
  }
  /** Failed try-ons refund automatically per the API docs. */
  refund(): void {
    if (this.used > 0) this.used -= 1;
  }
}

export interface TryOnAdapter {
  readonly mode: 'mock' | 'clothsy';
  requestTryOn(input: TryOnInput): Promise<TryOnResult>;
}

/**
 * Offline adapter used until the team key arrives. Deterministic: the same
 * input always yields the same placeholder result, so demos and tests are
 * reproducible. It never claims to be a real AI try-on.
 */
export class MockTryOnAdapter implements TryOnAdapter {
  readonly mode = 'mock' as const;
  private cache = new Map<string, TryOnResult>();
  constructor(private readonly quota = new QuotaTracker()) {}

  async requestTryOn(input: TryOnInput): Promise<TryOnResult> {
    if (!input.consent) throw new Error('consent is required before any try-on, mock or live');
    const fp = requestFingerprint(input);
    const cached = this.cache.get(fp);
    if (cached) return { ...cached, creditsUsed: 0 };
    if (!this.quota.tryConsume()) {
      return {
        mode: 'mock',
        status: 'failed',
        resultUrl: '',
        requestFingerprint: fp,
        creditsUsed: 0,
        aiLabelled: true,
      };
    }
    const result: TryOnResult = {
      mode: 'mock',
      status: 'success',
      resultUrl: `mock://fitmirror/tryon/${fp}`,
      requestFingerprint: fp,
      creditsUsed: 1,
      aiLabelled: true,
    };
    this.cache.set(fp, result);
    return result;
  }

  get quotaRemaining(): number {
    return this.quota.remaining;
  }
}

/**
 * Live adapter. The fetch function is injected so the same code runs behind
 * a server proxy in production (key stays server-side) and in tests.
 */
export class ClothsyTryOnAdapter implements TryOnAdapter {
  readonly mode = 'clothsy' as const;
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: (req: HttpRequestShape) => Promise<{ status: number; json: unknown }>,
    private readonly pollIntervalMs = 2500,
    private readonly maxPolls = 24,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async requestTryOn(input: TryOnInput): Promise<TryOnResult> {
    const fp = requestFingerprint(input);
    const created = await this.fetchFn(buildCreateTryOnRequest(input, this.apiKey));
    const createdJson = created.json as { id?: string; error?: string; code?: string };
    if (created.status >= 400 || !createdJson.id) {
      return {
        mode: 'clothsy',
        status: 'failed',
        resultUrl: '',
        requestFingerprint: fp,
        creditsUsed: 0,
        aiLabelled: true,
      };
    }
    for (let i = 0; i < this.maxPolls; i += 1) {
      const polled = await this.fetchFn(buildPollRequest(createdJson.id, this.apiKey));
      const pj = polled.json as { status?: string; resultUrl?: string };
      if (pj.status === 'success' && pj.resultUrl) {
        return {
          mode: 'clothsy',
          status: 'success',
          resultUrl: pj.resultUrl,
          requestFingerprint: fp,
          creditsUsed: 1,
          aiLabelled: true,
        };
      }
      if (pj.status === 'failed') break;
      await this.sleep(this.pollIntervalMs);
    }
    return {
      mode: 'clothsy',
      status: 'failed',
      resultUrl: '',
      requestFingerprint: fp,
      creditsUsed: 0,
      aiLabelled: true,
    };
  }
}
