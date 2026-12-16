import type { Garment, SizeChartEntry, SizeName } from './types';
import { SIZE_ORDER } from './types';

function chart(
  rows: Record<SizeName, Partial<Record<'chest' | 'waist' | 'hip' | 'shoulder', [number, number]>> & { lengthCm: number }>,
): SizeChartEntry[] {
  return SIZE_ORDER.map((size) => ({ size, ...rows[size] }));
}

/**
 * Constructed demo catalog. Size charts follow common ready-to-wear grading
 * (4-5 cm per size step). Garment images are placeholder URLs used only as
 * Clothsy request inputs in live mode; the offline preview is SVG.
 */
export const CATALOG: Garment[] = [
  {
    id: 'oxford-shirt',
    name: 'Classic Oxford Shirt',
    category: 'top',
    fabric: 'rigid',
    priceUsd: 68,
    color: '#3b6ea5',
    imageUrl: 'https://example.invalid/garments/oxford-shirt.jpg',
    sizeChart: chart({
      XS: { chest: [80, 84], waist: [66, 70], shoulder: [40, 42], lengthCm: 66 },
      S: { chest: [85, 89], waist: [71, 75], shoulder: [42, 44], lengthCm: 68 },
      M: { chest: [90, 95], waist: [76, 81], shoulder: [44, 46], lengthCm: 70 },
      L: { chest: [96, 101], waist: [82, 87], shoulder: [46, 48], lengthCm: 72 },
      XL: { chest: [102, 108], waist: [88, 94], shoulder: [48, 50], lengthCm: 74 },
      XXL: { chest: [109, 115], waist: [95, 101], shoulder: [50, 52], lengthCm: 76 },
    }),
  },
  {
    id: 'stretch-tee',
    name: 'Stretch Crew Tee',
    category: 'top',
    fabric: 'stretch',
    priceUsd: 32,
    color: '#2e8b6e',
    imageUrl: 'https://example.invalid/garments/stretch-tee.jpg',
    sizeChart: chart({
      XS: { chest: [78, 84], waist: [64, 70], shoulder: [39, 41], lengthCm: 62 },
      S: { chest: [85, 91], waist: [71, 77], shoulder: [41, 43], lengthCm: 64 },
      M: { chest: [92, 98], waist: [78, 84], shoulder: [43, 45], lengthCm: 66 },
      L: { chest: [99, 105], waist: [85, 91], shoulder: [45, 47], lengthCm: 68 },
      XL: { chest: [106, 112], waist: [92, 99], shoulder: [47, 49], lengthCm: 70 },
      XXL: { chest: [113, 120], waist: [100, 107], shoulder: [49, 51], lengthCm: 72 },
    }),
  },
  {
    id: 'wrap-dress',
    name: 'Wrap Midi Dress',
    category: 'dress',
    fabric: 'knit',
    priceUsd: 94,
    color: '#a53b5e',
    imageUrl: 'https://example.invalid/garments/wrap-dress.jpg',
    sizeChart: chart({
      XS: { chest: [78, 82], waist: [60, 64], hip: [84, 88], shoulder: [37, 39], lengthCm: 104 },
      S: { chest: [83, 87], waist: [65, 69], hip: [89, 93], shoulder: [39, 41], lengthCm: 106 },
      M: { chest: [88, 92], waist: [70, 74], hip: [94, 98], shoulder: [41, 43], lengthCm: 108 },
      L: { chest: [93, 98], waist: [75, 80], hip: [99, 104], shoulder: [43, 45], lengthCm: 110 },
      XL: { chest: [99, 104], waist: [81, 86], hip: [105, 110], shoulder: [45, 47], lengthCm: 112 },
      XXL: { chest: [105, 111], waist: [87, 93], hip: [111, 117], shoulder: [47, 49], lengthCm: 114 },
    }),
  },
  {
    id: 'slim-jeans',
    name: 'Slim Stretch Jeans',
    category: 'bottom',
    fabric: 'stretch',
    priceUsd: 76,
    color: '#2c3e63',
    imageUrl: 'https://example.invalid/garments/slim-jeans.jpg',
    sizeChart: chart({
      XS: { waist: [62, 66], hip: [84, 88], lengthCm: 98 },
      S: { waist: [67, 71], hip: [89, 93], lengthCm: 100 },
      M: { waist: [72, 76], hip: [94, 98], lengthCm: 102 },
      L: { waist: [77, 82], hip: [99, 104], lengthCm: 104 },
      XL: { waist: [83, 88], hip: [105, 110], lengthCm: 106 },
      XXL: { waist: [89, 95], hip: [111, 117], lengthCm: 108 },
    }),
  },
  {
    id: 'wool-coat',
    name: 'Wool Overcoat',
    category: 'outerwear',
    fabric: 'rigid',
    priceUsd: 210,
    color: '#5d4a32',
    imageUrl: 'https://example.invalid/garments/wool-coat.jpg',
    sizeChart: chart({
      XS: { chest: [82, 87], waist: [68, 73], shoulder: [41, 43], lengthCm: 92 },
      S: { chest: [88, 93], waist: [74, 79], shoulder: [43, 45], lengthCm: 94 },
      M: { chest: [94, 99], waist: [80, 85], shoulder: [45, 47], lengthCm: 96 },
      L: { chest: [100, 106], waist: [86, 92], shoulder: [47, 49], lengthCm: 98 },
      XL: { chest: [107, 113], waist: [93, 99], shoulder: [49, 51], lengthCm: 100 },
      XXL: { chest: [114, 121], waist: [100, 107], shoulder: [51, 53], lengthCm: 102 },
    }),
  },
  {
    id: 'knit-sweater',
    name: 'Ribbed Knit Sweater',
    category: 'top',
    fabric: 'knit',
    priceUsd: 58,
    color: '#7a5ea8',
    imageUrl: 'https://example.invalid/garments/knit-sweater.jpg',
    sizeChart: chart({
      XS: { chest: [76, 83], waist: [62, 69], shoulder: [38, 41], lengthCm: 58 },
      S: { chest: [84, 90], waist: [70, 76], shoulder: [41, 43], lengthCm: 60 },
      M: { chest: [91, 97], waist: [77, 83], shoulder: [43, 45], lengthCm: 62 },
      L: { chest: [98, 104], waist: [84, 90], shoulder: [45, 47], lengthCm: 64 },
      XL: { chest: [105, 112], waist: [91, 98], shoulder: [47, 49], lengthCm: 66 },
      XXL: { chest: [113, 121], waist: [99, 106], shoulder: [49, 52], lengthCm: 68 },
    }),
  },
];

export function garmentById(id: string): Garment {
  const g = CATALOG.find((x) => x.id === id);
  if (!g) throw new Error(`unknown garment: ${id}`);
  return g;
}
