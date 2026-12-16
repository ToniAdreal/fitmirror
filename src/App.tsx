import { useMemo, useRef, useState } from 'react';
import Logo from './components/Logo';
import SilhouetteView from './components/SilhouetteView';
import { CATALOG, garmentById } from './engine/catalog';
import { assessGarment } from './engine/fit';
import { MockTryOnAdapter, TEAM_TRYON_QUOTA, type TryOnResult } from './engine/clothsy';
import { buildReceipt, receiptToMarkdown, verifyReceipt } from './engine/receipt';
import type { BodyProfile, FitReceipt, SizeName } from './engine/types';

const PRESETS: { name: string; profile: BodyProfile }[] = [
  { name: 'Sample A (172 cm)', profile: { heightCm: 172, chestCm: 93, waistCm: 79, hipCm: 96, shoulderCm: 45 } },
  { name: 'Sample B (180 cm)', profile: { heightCm: 180, chestCm: 104, waistCm: 90, hipCm: 104, shoulderCm: 49 } },
  { name: 'Sample C (160 cm)', profile: { heightCm: 160, chestCm: 84, waistCm: 66, hipCm: 90, shoulderCm: 39 } },
];

const FIELDS: { key: keyof BodyProfile; label: string; min: number; max: number }[] = [
  { key: 'heightCm', label: 'Height', min: 140, max: 200 },
  { key: 'chestCm', label: 'Chest', min: 60, max: 140 },
  { key: 'waistCm', label: 'Waist', min: 50, max: 130 },
  { key: 'hipCm', label: 'Hip', min: 60, max: 140 },
  { key: 'shoulderCm', label: 'Shoulder', min: 30, max: 60 },
];

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [profile, setProfile] = useState<BodyProfile>(PRESETS[0].profile);
  const [garmentId, setGarmentId] = useState('oxford-shirt');
  const [chosenSize, setChosenSize] = useState<SizeName | null>(null);
  const [consent, setConsent] = useState(false);
  const [photoRef, setPhotoRef] = useState('img_demo_shopper');
  const [tryOn, setTryOn] = useState<TryOnResult | null>(null);
  const [tryOnError, setTryOnError] = useState('');
  const [receipt, setReceipt] = useState<FitReceipt | null>(null);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [tryOnCount, setTryOnCount] = useState(0);
  const adapterRef = useRef(new MockTryOnAdapter());

  const garment = garmentById(garmentId);
  const assessments = useMemo(() => assessGarment(profile, garment), [profile, garment]);
  const recommended = assessments.find((a) => a.recommended)!;
  const active = assessments.find((a) => a.size === (chosenSize ?? recommended.size)) ?? recommended;

  function setField(key: keyof BodyProfile, value: number) {
    setProfile((p) => ({ ...p, [key]: value }));
    setReceipt(null);
    setVerifyMsg('');
  }

  async function runTryOn() {
    setTryOnError('');
    try {
      const res = await adapterRef.current.requestTryOn({
        personImage: photoRef,
        garmentImage: garment.imageUrl,
        garmentTitle: garment.name,
        garmentId: garment.id,
        size: active.size,
        consent,
      });
      setTryOn(res);
      if (res.status === 'success' && res.creditsUsed > 0) setTryOnCount((c) => c + 1);
    } catch (e) {
      setTryOnError(e instanceof Error ? e.message : String(e));
    }
  }

  function issueReceipt() {
    const r = buildReceipt(profile, garment, active, tryOn?.mode ?? 'mock', new Date().toISOString());
    setReceipt(r);
    setVerifyMsg('');
  }

  function verify() {
    if (!receipt) return;
    const v = verifyReceipt(receipt);
    setVerifyMsg(
      v.ok
        ? 'Verification passed: seal recomputes and every verdict re-derives from the measurements and chart.'
        : `Verification failed: ${v.problems.join('; ')}`,
    );
  }

  return (
    <div>
      <header className="top">
        <Logo />
        <div>
          <h1>FitMirror</h1>
          <p>Try it on. Prove the fit. Size verdicts, return-risk hints, and a verifiable fit receipt.</p>
        </div>
      </header>

      <div className="banner">
        <strong>MOCK MODE.</strong> The Clothsy AI try-on key for this team is still in transit, so try-ons run through
        the offline mock adapter and the preview is a measurement-scaled silhouette, not an AI photo. The adapter
        already builds the documented Clothsy requests (POST /tryons with consent); switching to live mode is a
        server-side key swap. Fit verdicts, receipts, and quota counting are fully real.
      </div>

      <main>
        <section>
          <div className="card">
            <h2>1. Your measurements (cm)</h2>
            <div className="presets">
              {PRESETS.map((p) => (
                <button key={p.name} className="secondary small" onClick={() => setProfile(p.profile)}>
                  {p.name}
                </button>
              ))}
            </div>
            {FIELDS.map((f) => (
              <div className="measure" key={f.key}>
                <label htmlFor={f.key}>{f.label}</label>
                <input
                  id={f.key}
                  type="range"
                  min={f.min}
                  max={f.max}
                  value={profile[f.key]}
                  onChange={(e) => setField(f.key, Number(e.target.value))}
                />
                <input
                  type="number"
                  aria-label={`${f.label} in cm`}
                  min={f.min}
                  max={f.max}
                  value={profile[f.key]}
                  onChange={(e) => setField(f.key, Number(e.target.value))}
                />
              </div>
            ))}
            <p className="point-note">
              Verdicts are deterministic rules over the garment size chart: inside the range is <em>true</em>, above it
              is <em>tight</em> (stretch and knit fabrics give 3-5 cm), below it is <em>loose</em>.
            </p>
          </div>

          <div className="card">
            <h2>Seller view (demo)</h2>
            <div className="stats">
              <span>Try-on quota: {adapterRef.current.quotaRemaining}/{TEAM_TRYON_QUOTA} left</span>
              <span>Try-ons run: {tryOnCount}</span>
              <span>Catalog: {CATALOG.length} garments</span>
            </div>
            <p className="point-note">
              In production this panel reads the store's Clothsy credit balance (1 credit per finished try-on, failed
              try-ons refunded) and per-garment conversion.
            </p>
          </div>
        </section>

        <section>
          <div className="card">
            <h2>2. Pick a garment</h2>
            <div className="catalog">
              {CATALOG.map((g) => {
                const rec = assessGarment(profile, g).find((a) => a.recommended)!;
                return (
                  <div
                    key={g.id}
                    className={`garment${g.id === garmentId ? ' selected' : ''}`}
                    onClick={() => {
                      setGarmentId(g.id);
                      setChosenSize(null);
                      setReceipt(null);
                      setTryOn(null);
                    }}
                  >
                    <div className="swatch" style={{ background: g.color }} />
                    <div className="name">{g.name}</div>
                    <div className="meta">
                      {g.category} · {g.fabric} · ${g.priceUsd}
                    </div>
                    <span className="badge">
                      Recommended {rec.size} · {rec.score}/100
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h2>
              3. Size verdicts — {garment.name}
            </h2>
            <table>
              <thead>
                <tr>
                  <th>Size</th>
                  <th>Score</th>
                  <th>Verdict</th>
                  <th>Confidence</th>
                  <th>Return risk</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((a) => (
                  <tr
                    key={a.size}
                    className={a.recommended ? 'recommended' : ''}
                    onClick={() => {
                      setChosenSize(a.size);
                      setReceipt(null);
                    }}
                  >
                    <td>
                      {a.size}
                      {a.recommended ? ' ★' : ''}
                      {a.size === active.size ? ' (viewing)' : ''}
                    </td>
                    <td>{a.score}/100</td>
                    <td>
                      <span className={`chip ${a.verdict}`}>{a.verdict}</span>
                    </td>
                    <td>{Math.round(a.confidence * 100)}%</td>
                    <td>
                      <span className={`chip risk-${a.returnRisk}`}>{a.returnRisk}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="point-note">{active.summary}</p>
            <div className="detail-grid">
              <SilhouetteView profile={profile} garment={garment} assessment={active} />
              <div>
                <h3>Per-point verdicts, size {active.size}</h3>
                {active.points.map((p) => (
                  <p className="point-note" key={p.point}>
                    <span className={`chip ${p.verdict}`}>{p.verdict}</span> <strong>{p.point}</strong>: {p.note}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <h2>4. Virtual try-on (Clothsy)</h2>
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                I am an adult and I agree to my photo being processed for a virtual try-on. (Clothsy requires{' '}
                <span className="mono">consent: true</span> on every request.)
              </span>
            </label>
            <input
              type="text"
              aria-label="Shopper photo reference (uploaded image id or public URL)"
              value={photoRef}
              onChange={(e) => setPhotoRef(e.target.value)}
            />
            <div className="row">
              <button onClick={runTryOn} disabled={!consent}>
                Run try-on (mock)
              </button>
              <span className="point-note">
                Live mode: POST /tryons → poll GET /tryons/&#123;id&#125; → resultUrl, key server-side only.
              </span>
            </div>
            {tryOnError && <p className="bad">{tryOnError}</p>}
            {tryOn && (
              <div>
                <p className={tryOn.status === 'success' ? 'ok' : 'bad'}>
                  {tryOn.status === 'success'
                    ? `Try-on complete (mock). Result reference: ${tryOn.resultUrl}`
                    : 'Try-on failed. No credit charged.'}
                </p>
                <p className="point-note mono">
                  request fingerprint {tryOn.requestFingerprint} · credits used {tryOn.creditsUsed} · AI-labelled:{' '}
                  {tryOn.aiLabelled ? 'yes' : 'no'}
                </p>
                <p className="point-note">
                  In mock mode the silhouette above is the preview. With a live key this panel shows the Clothsy
                  result photo, labelled as AI-generated on screen as the API requires.
                </p>
              </div>
            )}
          </div>

          <div className="card">
            <h2>5. Fit receipt</h2>
            <p className="point-note">
              Seal this size decision into a shareable receipt. Anyone can verify it: the seal recomputes from the
              receipt body, and every verdict re-derives from the embedded measurements and size chart.
            </p>
            <div className="row">
              <button onClick={issueReceipt}>Issue receipt for size {active.size}</button>
              {receipt && (
                <>
                  <button className="secondary" onClick={verify}>
                    Verify receipt
                  </button>
                  <button
                    className="secondary"
                    onClick={() => download('fit-receipt.md', receiptToMarkdown(receipt), 'text/markdown')}
                  >
                    Download Markdown
                  </button>
                  <button
                    className="secondary"
                    onClick={() => download('fit-receipt.json', JSON.stringify(receipt, null, 2), 'application/json')}
                  >
                    Download JSON
                  </button>
                </>
              )}
            </div>
            {receipt && (
              <div>
                <p className="point-note">
                  {receipt.garmentName} · size {receipt.chosenSize} · {receipt.verdict} · score {receipt.score}/100 ·
                  return risk {receipt.returnRisk} · mode {receipt.tryOnMode}
                </p>
                <p className="point-note mono">seal {receipt.seal} · issued {receipt.issuedAt}</p>
              </div>
            )}
            {verifyMsg && <p className={verifyMsg.startsWith('Verification passed') ? 'ok' : 'bad'}>{verifyMsg}</p>}
          </div>
        </section>
      </main>

      <footer>
        Built for HackTheFashion Global 2026 (Try-On Commerce). Sample catalog data is constructed for demonstration.
        FitMirror runs fully offline in mock mode; no photo leaves this browser. AI assistance in development is
        disclosed in the README.
      </footer>
    </div>
  );
}
