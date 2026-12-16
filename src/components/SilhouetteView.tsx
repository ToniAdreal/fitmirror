import type { BodyProfile, FitVerdict, Garment, SizeAssessment } from '../engine/types';
import { silhouetteModel } from '../engine/silhouette';

const VERDICT_COLOR: Record<FitVerdict, string> = {
  true: '#2e8b6e',
  tight: '#c0392b',
  loose: '#d48806',
};

export default function SilhouetteView({
  profile,
  garment,
  assessment,
}: {
  profile: BodyProfile;
  garment: Garment;
  assessment: SizeAssessment;
}) {
  const entry = garment.sizeChart.find((e) => e.size === assessment.size);
  const model = silhouetteModel(profile, assessment, garment.category, entry?.lengthCm ?? 70);
  return (
    <figure className="silhouette">
      <svg viewBox={model.viewBox} width="220" height="374" role="img" aria-label="Offline try-on silhouette preview">
        <path d={model.bodyPath} fill="#e8d5dd" stroke="#8a5a6b" strokeWidth="1.5" />
        <path d={model.garmentPath} fill={garment.color} fillOpacity="0.55" stroke={garment.color} strokeWidth="2" />
        {model.bands.map((b) => (
          <g key={b.point}>
            <line
              x1={model.centerX - Math.max(b.bodyHalfWidth, b.garmentHalfWidth) - 6}
              x2={model.centerX + Math.max(b.bodyHalfWidth, b.garmentHalfWidth) + 6}
              y1={b.y}
              y2={b.y}
              stroke={VERDICT_COLOR[b.verdict]}
              strokeWidth="2"
              strokeDasharray={b.fits ? undefined : '4 3'}
            />
            <text x={model.centerX + Math.max(b.bodyHalfWidth, b.garmentHalfWidth) + 9} y={b.y + 4} fontSize="9" fill={VERDICT_COLOR[b.verdict]}>
              {b.point} · {b.verdict}
              {b.fits ? '' : ' (no fit)'}
            </text>
          </g>
        ))}
        <text x={model.centerX} y={model.garmentTopY - 6} textAnchor="middle" fontSize="10" fill="#5b2333">
          {garment.name} · size {assessment.size}
        </text>
      </svg>
      <figcaption>
        Offline silhouette preview (mock mode): body outline from your measurements, garment outline from the size{' '}
        {assessment.size} chart. Dashed bands cannot be worn at that point.
      </figcaption>
    </figure>
  );
}
