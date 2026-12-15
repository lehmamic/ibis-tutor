import type { CropBox, Scene } from '../../domain/representations/types.ts';

export interface IFigureImages {
  draw(scene: Scene): Promise<Uint8Array>;
  crop(kidId: string, file: string, box: CropBox): Promise<Uint8Array | null>;
}
