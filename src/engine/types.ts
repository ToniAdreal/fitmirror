export type MeasurementPoint = 'chest' | 'waist' | 'hip' | 'shoulder';

export interface BodyProfile {
  heightCm: number;
  chestCm: number;
  waistCm: number;
  hipCm: number;
  shoulderCm: number;
}

export type GarmentCategory = 'top' | 'dress' | 'bottom' | 'outerwear';
export type Fabric = 'rigid' | 'stretch' | 'knit';
export type SizeName = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export const SIZE_ORDER: SizeName[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

/** Body-measurement range (cm) a size is designed to fit, per point. */
export interface SizeChartEntry {
  size: SizeName;
  chest?: [number, number];
  waist?: [number, number];
  hip?: [number, number];
  shoulder?: [number, number];
  lengthCm: number;
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  fabric: Fabric;
  priceUsd: number;
  color: string;
  imageUrl: string;
  sizeChart: SizeChartEntry[];
}

export type FitVerdict = 'tight' | 'true' | 'loose';

export interface PointVerdict {
  point: MeasurementPoint;
  bodyCm: number;
  range: [number, number];
  /** body - range midpoint, in cm. Positive means body is above mid-range. */
  offsetCm: number;
  verdict: FitVerdict;
  /** false when the size cannot reasonably be worn at this point. */
  fits: boolean;
  note: string;
}

export type ReturnRisk = 'low' | 'medium' | 'high';

export interface SizeAssessment {
  size: SizeName;
  points: PointVerdict[];
  /** 0-100 fit quality score. */
  score: number;
  verdict: FitVerdict;
  /** 0-1 deterministic confidence in this size for this body. */
  confidence: number;
  returnRisk: ReturnRisk;
  recommended: boolean;
  summary: string;
}

export interface FitReceipt {
  version: 1;
  issuedAt: string;
  profile: BodyProfile;
  garmentId: string;
  garmentName: string;
  category: GarmentCategory;
  fabric: Fabric;
  chosenSize: SizeName;
  /** Snapshot of the chosen size's chart entry, so verification is self-contained. */
  chartEntry: SizeChartEntry;
  points: PointVerdict[];
  score: number;
  verdict: FitVerdict;
  confidence: number;
  returnRisk: ReturnRisk;
  tryOnMode: 'mock' | 'clothsy';
  seal: string;
}

export interface ReceiptVerification {
  ok: boolean;
  problems: string[];
}
