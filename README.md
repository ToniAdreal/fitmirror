# FitMirror — Try it on. Prove the fit.

A virtual try-on fit assistant for HackTheFashion Global 2026 (Try-On Commerce track). FitMirror closes the loop that a raw try-on image leaves open: it pairs the try-on with a deterministic size decision — per-point fit verdicts, a return-risk hint, and a sealed fit receipt a shopper can share and anyone can verify.

## Problem

Online fashion returns are driven by fit uncertainty. A try-on photo shows how a garment looks, but not whether size M will pull at the chest or swim at the waist. Shoppers guess, order two sizes, and return one. Sellers pay for the shipping both ways.

## Solution

1. **Measurement profile** — height, chest, waist, hip, shoulder (cm), with sample presets.
2. **Garment catalog with real size charts** — six constructed demo garments across tops, dresses, bottoms, and outerwear, each with XS-XXL body-measurement ranges and a fabric type (rigid / stretch / knit).
3. **Deterministic fit engine** — every size gets per-point verdicts (tight / true / loose), a 0-100 score, a confidence value, and a return-risk level. Rules are explicit: inside the chart range is true; above it is tight (stretch gives 3 cm, knit gives 5 cm before a size cannot be worn); below it is loose (more than 4 cm under the minimum swims). Category weights decide which points matter (bottoms weigh waist and hip; tops weigh chest and shoulder).
4. **Offline try-on preview** — an SVG silhouette scaled to the shopper's measurements with the garment outline from the chosen size's chart, color-coded per point. Dashed bands cannot be worn.
5. **Clothsy AI try-on adapter** — builds the documented requests (see below) behind a clean interface, with a 100-try-on quota tracker and result caching.
6. **Fit receipt** — measurements, garment, chosen size, per-point verdicts, score, and return risk sealed with an FNV-1a hash over canonical JSON. Verification recomputes the seal *and* re-derives every verdict from the embedded measurements and chart snapshot, so an edited-and-resealed receipt still fails.

## Mock-mode disclosure (read this)

**This build runs in MOCK MODE.** The team's Clothsy API key was requested on 2026-12-13 and had not arrived when this version was built, so:

- Try-ons run through `MockTryOnAdapter`, which returns a deterministic placeholder result reference and never claims to be an AI photo.
- The preview panel is a measurement-scaled SVG silhouette, not a generated image.
- The UI labels mock mode in a banner and in every try-on result.

Everything else is real: the fit engine, size recommendation, silhouette geometry, quota counting, receipt sealing and verification, and the Clothsy request builders. Switching to live mode means implementing the server proxy that holds the key and swapping `MockTryOnAdapter` for `ClothsyTryOnAdapter` — the request shapes are already the documented ones and are covered by tests.

### Clothsy integration (documented API, read 2026-12-16)

Source: https://clothsyai.fabricvton.com/docs/api/

- Base URL `https://api.clothsyai.fabricvton.com/api/v1`, `Authorization: Bearer <key>` on every request, **server-side only** — the key must never reach a browser.
- `POST /images` uploads a shopper photo (JPEG/PNG ≤ 4 MB) and returns an `img_...` id valid 24 h; a public HTTPS URL also works.
- `POST /tryons` with `{ person: {imageId|url}, garment: {imageId|url}, title, consent: true }` starts a try-on and returns an `id`. Consent is mandatory; the shopper must be an adult who agreed to photo processing.
- `GET /tryons/{id}` polled every 2-3 s until `status` is `success` (with `resultUrl`, loadable for 24 h) or `failed`.
- 1 credit per finished try-on; failures refund automatically. Every result carries a machine-readable AI-content label, and the UI must also say so on screen.
- `src/engine/clothsy.ts` implements `buildCreateTryOnRequest`, `buildPollRequest`, `buildUploadImageRequest`, `QuotaTracker`, `MockTryOnAdapter`, and `ClothsyTryOnAdapter` (fetch injected, so it runs behind a proxy in production and in tests).

## How to run

```bash
npm install
npm run dev      # local development
npm test         # 37 Vitest tests
npm run build    # type-check + production build
npm run preview  # serve the production build
```

No API key, account, or network access is needed in mock mode. To go live: put `CLOTHSY_API_KEY` in a server-side environment variable, expose a small proxy that forwards the adapter's requests, and construct `ClothsyTryOnAdapter` with that proxy as its fetch function. Never ship the key in browser code or a public repo.

## Verification

- `npm test` — 37 tests, 4 files: verdict boundaries hand-computed per fabric (rigid/stretch/knit allowances, loose tolerance), size recommendation incl. a bottoms weighting case, receipt seal + tamper cases (edited score, edited-and-resealed verdict, inflated measurements, size-label swap), Clothsy request shapes + quota + mock determinism + live-adapter polling with injected fetch, silhouette geometry monotonicity and band mirroring.
- `npm run build` — passes (tsc strict + Vite).
- `npm run preview` — HTTP 200 smoke check.

Sample outcomes from the real engine: Sample A (chest 93, waist 79, shoulder 45) fits the Oxford Shirt in M true at every point, score 100, confidence 87%, return risk low; size S is tight and unwearable (55, high risk); size L runs loose but wearable (90).

## Image responsibility

Only use photos of people who agreed to processing, never images of minors. FitMirror enforces the consent checkbox before any try-on request is built, mock or live, mirroring the API's `consent: true` requirement.

## AI disclosure

FitMirror was developed with AI assistance (code generation and documentation). All fit verdicts, scores, and test results in this repo come from the deterministic engine in `src/engine/` running locally; no AI model is called at runtime in mock mode. Demo catalog data (garments, size charts, sample profiles) is constructed for demonstration and labelled as such in the UI.

## License

MIT. See LICENSE.
