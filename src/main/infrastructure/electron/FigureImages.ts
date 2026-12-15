import { BrowserWindow, type NativeImage, nativeImage, type WebContents } from 'electron';

import type { IFigureImages } from '../../application/abstractions/IFigureImages.ts';
import { cropPixels } from '../../domain/representations/cropBox.ts';
import { kidScene } from '../../domain/representations/kidScene.ts';
import type { CropBox, Scene } from '../../domain/representations/types.ts';
import { materialPath } from '../material/FileMaterialStore.ts';
import { sceneSvg } from '../worksheets/sceneSvg.ts';

const MAX_SIDE = 1200;
const MAX_SCALE = 4;
const MAX_CROP_WIDTH = 800;
const PAINT_TIMEOUT_MS = 10_000;
const EMPTY_DRAWING = 'The drawing came out empty; go on without the comparison.';

export function figurePage(scene: Scene): { html: string; width: number; height: number } {
  const [w, h] = scene.size;
  const scale = Math.min(MAX_SCALE, MAX_SIDE / Math.max(w, h));
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  const html =
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}` +
    `svg{display:block;width:${width}px;height:${height}px}</style></head><body>${sceneSvg(kidScene(scene, false))}</body></html>`;
  return { html, width, height };
}

function nextPaint(contents: WebContents): Promise<NativeImage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      contents.removeListener('paint', onPaint);
      reject(new Error(EMPTY_DRAWING));
    }, PAINT_TIMEOUT_MS);
    function onPaint(_event: unknown, _dirty: unknown, image: NativeImage): void {
      if (image.isEmpty()) return;
      clearTimeout(timer);
      contents.removeListener('paint', onPaint);
      resolve(image);
    }
    contents.on('paint', onPaint);
  });
}

// Why no scripts in the window: the figure carries texts written by Claude.
// Why offscreen: a hidden window paints nothing, so capturePage on it fails (UnknownVizError).
export class FigureImages implements IFigureImages {
  async draw(scene: Scene): Promise<Uint8Array> {
    const { html, width, height } = figurePage(scene);
    const painter = new BrowserWindow({
      show: false,
      width,
      height,
      useContentSize: true,
      webPreferences: { offscreen: true, javascript: false, sandbox: true },
    });
    try {
      await painter.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      const painted = nextPaint(painter.webContents);
      painter.webContents.invalidate();
      const image = await painted;
      return image.toPNG();
    } finally {
      painter.destroy();
    }
  }

  async crop(kidId: string, file: string, box: CropBox): Promise<Uint8Array | null> {
    const photo = nativeImage.createFromPath(materialPath(kidId, file));
    if (photo.isEmpty()) return null;
    const size = photo.getSize();
    const { x, y, w, h } = cropPixels(box, size.width, size.height);
    const part = photo.crop({ x, y, width: w, height: h });
    const small = part.getSize().width > MAX_CROP_WIDTH ? part.resize({ width: MAX_CROP_WIDTH }) : part;
    return small.toPNG();
  }
}
