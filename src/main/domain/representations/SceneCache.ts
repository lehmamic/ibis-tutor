import type { Scene } from './types.ts';

export class SceneCache {
  private readonly scenes = new Map<string, Scene | null>();
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  get(key: string, resolve: () => Scene | null): Scene | null {
    const known = this.scenes.get(key);
    const scene = known === undefined ? resolve() : known;
    this.remember(key, scene);
    return scene;
  }

  private remember(key: string, scene: Scene | null): void {
    this.scenes.delete(key);
    this.scenes.set(key, scene);
    if (this.scenes.size <= this.limit) return;
    const [leastRecentlyUsed] = this.scenes.keys();
    this.scenes.delete(leastRecentlyUsed);
  }
}
