import { describe, expect, it } from 'vitest';
import {
  buildCreateTryOnRequest,
  buildPollRequest,
  buildUploadImageRequest,
  ClothsyTryOnAdapter,
  MockTryOnAdapter,
  QuotaTracker,
  requestFingerprint,
  type HttpRequestShape,
  type TryOnInput,
} from '../clothsy';

const input: TryOnInput = {
  personImage: 'img_abc123',
  garmentImage: 'https://example.invalid/garments/oxford-shirt.jpg',
  garmentTitle: 'Classic Oxford Shirt',
  garmentId: 'oxford-shirt',
  size: 'M',
  consent: true,
};

describe('documented Clothsy request shapes', () => {
  it('create try-on: POST /tryons with Bearer auth, imageId for uploads, url for links, consent true', () => {
    const req = buildCreateTryOnRequest(input, 'test-key');
    expect(req.url).toBe('https://api.clothsyai.fabricvton.com/api/v1/tryons');
    expect(req.method).toBe('POST');
    expect(req.headers.Authorization).toBe('Bearer test-key');
    expect(req.body).toEqual({
      person: { imageId: 'img_abc123' },
      garment: { url: 'https://example.invalid/garments/oxford-shirt.jpg' },
      title: 'Classic Oxford Shirt',
      consent: true,
    });
  });

  it('person photo as public URL maps to { url }', () => {
    const req = buildCreateTryOnRequest({ ...input, personImage: 'https://cdn.example/p.jpg' }, 'k');
    expect((req.body as { person: unknown }).person).toEqual({ url: 'https://cdn.example/p.jpg' });
  });

  it('consent false is refused before any request is built', () => {
    expect(() => buildCreateTryOnRequest({ ...input, consent: false }, 'k')).toThrow(/consent/);
  });

  it('missing key is refused with a server-side warning', () => {
    expect(() => buildCreateTryOnRequest(input, '')).toThrow(/server-side/);
    expect(() => buildPollRequest('t1', '')).toThrow(/server-side/);
    expect(() => buildUploadImageRequest('')).toThrow(/server-side/);
  });

  it('poll and upload shapes match the docs', () => {
    const poll = buildPollRequest('tryon_42', 'k');
    expect(poll.url).toBe('https://api.clothsyai.fabricvton.com/api/v1/tryons/tryon_42');
    expect(poll.method).toBe('GET');
    const up = buildUploadImageRequest('k');
    expect(up.url).toBe('https://api.clothsyai.fabricvton.com/api/v1/images');
    expect(up.method).toBe('POST');
  });

  it('fingerprint is stable and input-sensitive', () => {
    expect(requestFingerprint(input)).toBe(requestFingerprint({ ...input }));
    expect(requestFingerprint(input)).not.toBe(requestFingerprint({ ...input, size: 'L' }));
  });
});

describe('quota tracker', () => {
  it('consumes up to the quota, then refuses; refunds restore one credit', () => {
    const q = new QuotaTracker(2);
    expect(q.tryConsume()).toBe(true);
    expect(q.tryConsume()).toBe(true);
    expect(q.tryConsume()).toBe(false);
    expect(q.remaining).toBe(0);
    q.refund();
    expect(q.remaining).toBe(1);
    expect(q.tryConsume()).toBe(true);
  });
});

describe('mock adapter', () => {
  it('is deterministic, caches repeats at zero extra credits, and labels itself mock', async () => {
    const mock = new MockTryOnAdapter(new QuotaTracker(100));
    const first = await mock.requestTryOn(input);
    const second = await mock.requestTryOn(input);
    expect(first.mode).toBe('mock');
    expect(first.status).toBe('success');
    expect(first.creditsUsed).toBe(1);
    expect(second.resultUrl).toBe(first.resultUrl);
    expect(second.creditsUsed).toBe(0);
    expect(mock.quotaRemaining).toBe(99);
  });

  it('refuses without consent and fails cleanly when quota is exhausted', async () => {
    const mock = new MockTryOnAdapter(new QuotaTracker(1));
    await expect(mock.requestTryOn({ ...input, consent: false })).rejects.toThrow(/consent/);
    await mock.requestTryOn(input);
    const over = await mock.requestTryOn({ ...input, size: 'L' });
    expect(over.status).toBe('failed');
    expect(over.creditsUsed).toBe(0);
  });
});

describe('live adapter (injected fetch)', () => {
  it('creates, polls through processing, and returns the result URL', async () => {
    const seen: HttpRequestShape[] = [];
    let polls = 0;
    const adapter = new ClothsyTryOnAdapter(
      'k',
      async (req) => {
        seen.push(req);
        if (req.method === 'POST') return { status: 200, json: { id: 'tryon_7' } };
        polls += 1;
        return polls < 2
          ? { status: 200, json: { status: 'processing' } }
          : { status: 200, json: { status: 'success', resultUrl: 'https://cdn.example/result.jpg' } };
      },
      1,
      5,
      async () => {},
    );
    const res = await adapter.requestTryOn(input);
    expect(res.status).toBe('success');
    expect(res.resultUrl).toBe('https://cdn.example/result.jpg');
    expect(res.creditsUsed).toBe(1);
    expect(seen[0].url).toContain('/tryons');
    expect(seen[1].url).toContain('/tryons/tryon_7');
  });

  it('a failed create costs no credit and reports failure', async () => {
    const adapter = new ClothsyTryOnAdapter(
      'k',
      async () => ({ status: 400, json: { error: 'bad image', code: 'invalid_image' } }),
      1,
      3,
      async () => {},
    );
    const res = await adapter.requestTryOn(input);
    expect(res.status).toBe('failed');
    expect(res.creditsUsed).toBe(0);
  });

  it('a failed poll outcome reports failure', async () => {
    const adapter = new ClothsyTryOnAdapter(
      'k',
      async (req) =>
        req.method === 'POST'
          ? { status: 200, json: { id: 'tryon_9' } }
          : { status: 200, json: { status: 'failed' } },
      1,
      3,
      async () => {},
    );
    const res = await adapter.requestTryOn(input);
    expect(res.status).toBe('failed');
  });
});
