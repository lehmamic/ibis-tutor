import type { CropBox } from './types.ts';

export const CROP_LIMITS = { minSide: 0.03, maxHeight: 0.6 } as const;

const fraction = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Why a height limit: the crop goes into a library all kids share, and a crop of the whole sheet would carry its head
// (name, class).
export function cleanCropBox(x: unknown): CropBox | null {
  if (!x || typeof x !== 'object') return null;
  const b = x as Record<string, unknown>;
  const [left, top, w, h] = [fraction(b.x), fraction(b.y), fraction(b.w), fraction(b.h)];
  if (left === null || top === null || w === null || h === null) return null;
  if (left < 0 || top < 0 || left + w > 1 + 1e-9 || top + h > 1 + 1e-9) return null;
  if (w < CROP_LIMITS.minSide || h < CROP_LIMITS.minSide || h > CROP_LIMITS.maxHeight) return null;
  return { x: left, y: top, w, h };
}

export function cropPixels(box: CropBox, width: number, height: number): CropBox {
  const x = Math.max(0, Math.floor(box.x * width));
  const y = Math.max(0, Math.floor(box.y * height));
  return {
    x,
    y,
    w: Math.max(1, Math.min(width - x, Math.round(box.w * width))),
    h: Math.max(1, Math.min(height - y, Math.round(box.h * height))),
  };
}
