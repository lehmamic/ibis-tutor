import type { IFigureImages } from '../../src/main/application/abstractions/IFigureImages.ts';
import type { IRepresentationLibrary } from '../../src/main/application/abstractions/IRepresentationLibrary.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import { RepresentationLibrary } from '../../src/main/domain/representations/RepresentationLibrary.ts';
import type {
  CropBox,
  LibraryFile,
  RepresentationSource,
  RepresentationTemplate,
  Scene,
} from '../../src/main/domain/representations/types.ts';

export class InMemoryRepresentationLibrary implements IRepresentationLibrary {
  file: LibraryFile = { templates: [] };
  readonly originals = new Map<string, Uint8Array>();
  readonly #sessions = new Map<string, RepresentationLibrary | null>();

  begin(kidId: string): void {
    this.#sessions.set(kidId, null);
  }

  async load(kidId: string): Promise<RepresentationLibrary> {
    if (!this.#sessions.has(kidId)) throw new Error('only inside a command');
    const open = this.#sessions.get(kidId);
    if (open) return open;
    const library = await this.read();
    this.#sessions.set(kidId, library);
    return library;
  }

  async read(): Promise<RepresentationLibrary> {
    return RepresentationLibrary.restore(structuredClone(this.file));
  }

  async original(source: RepresentationSource): Promise<string | null> {
    return this.originals.has(`${source.id}/v${source.version}`) ? 'data:image/png;base64,AQ==' : null;
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    const changes = this.#sessions.get(kidId)?.changes ?? [];
    if (!changes.length) return;
    const fresh = await this.read();
    fresh.replay(changes);
    for (const change of changes)
      if (change.type === 'propose' && change.proposal.original)
        this.originals.set(`${change.id}/v${change.version}`, change.proposal.original.bytes);
    this.file = fresh.toFile();
    this.#sessions.set(kidId, null);
  }

  end(kidId: string): void {
    this.#sessions.delete(kidId);
  }

  approve(id: string, name: string, template: RepresentationTemplate, keywords: string[] = []): void {
    this.file.templates.push({
      id,
      name,
      description: name,
      keywords,
      versions: [
        { version: 1, status: 'approved', template, origin: { kidId: 'kim', jobId: 'job-0' }, created: '2026-12-01' },
      ],
    });
  }

  pending(id: string, jobId: string, kidId = 'kim', template: RepresentationTemplate = NUMBER_LINE): void {
    const version = { status: 'pending' as const, template, origin: { kidId, jobId }, created: '2026-12-01' };
    const entry = this.file.templates.find((t) => t.id === id);
    if (entry) entry.versions.push({ ...version, version: entry.versions.length + 1 });
    else
      this.file.templates.push({ id, name: id, description: id, keywords: [], versions: [{ ...version, version: 1 }] });
  }

  pendingCount(): number {
    return this.file.templates.flatMap((t) => t.versions).filter((v) => v.status === 'pending').length;
  }
}

export class FakeFigureImages implements IFigureImages {
  readonly drawn: Scene[] = [];
  readonly cropped: { file: string; box: CropBox }[] = [];

  async draw(scene: Scene): Promise<Uint8Array> {
    this.drawn.push(scene);
    return new Uint8Array([1, 2, 3]);
  }

  async crop(_kidId: string, file: string, box: CropBox): Promise<Uint8Array | null> {
    this.cropped.push({ file, box });
    return file.endsWith('.heic') ? null : new Uint8Array([4, 5]);
  }
}

export const NUMBER_LINE: RepresentationTemplate = {
  name: 'Zahlenstrahl',
  size: [200, 40],
  alt: 'Ein Zahlenstrahl',
  params: { to: { type: 'number', min: 10, max: 100 } },
  draw: [
    { type: 'line', from: [10, 20], to: [190, 20] },
    { type: 'text', at: [190, 35], text: '{to}' },
  ],
};
