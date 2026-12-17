import { nativeImage } from 'electron';

import type { IPictureScaler } from '../../application/abstractions/IPictureScaler.ts';

const JPEG_QUALITY = 80;

export class PictureScaler implements IPictureScaler {
  async scale(file: string, maxSide: number): Promise<string | null> {
    const picture = nativeImage.createFromPath(file);
    if (picture.isEmpty()) return null;
    const { width, height } = picture.getSize();
    const factor = Math.min(1, maxSide / Math.max(width, height));
    const small =
      factor < 1
        ? picture.resize({ width: Math.round(width * factor), height: Math.round(height * factor), quality: 'good' })
        : picture;
    return 'data:image/jpeg;base64,' + small.toJPEG(JPEG_QUALITY).toString('base64');
  }
}
