import type {
  LibraryFile,
  RepresentationSource,
  RepresentationTemplate,
  TemplateEntry,
  TemplateOrigin,
  TemplateVersion,
} from './types.ts';

export const LIBRARY_LIMITS = {
  name: 60,
  description: 300,
  keyword: 40,
  keywords: 12,
  found: 5,
  words: 10,
} as const;

export type TemplateMeta = { name: string; description: string; keywords: string[] };

export type Proposal = {
  id?: string;
  meta: TemplateMeta;
  template: RepresentationTemplate;
  origin: TemplateOrigin;
  original?: { name: string; bytes: Uint8Array };
  created: string;
};

export type Found = TemplateMeta & { id: string; version: number; template: RepresentationTemplate };

export type ApprovedVersion = { id: string; version: number; template: RepresentationTemplate; jobId: string };

export type LibraryChange =
  | { type: 'propose'; id: string; version: number; proposal: Proposal }
  | { type: 'decide'; jobId: string; approve: boolean }
  | { type: 'drop'; jobId: string; id: string; version: number };

export type TemplateStats = {
  id: string;
  name: string;
  versions: number;
  approved: number;
  pending: number;
};

const PENDING_ELSEWHERE = 'This template has a pending version from another job already; use the approved version.';

const normal = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

export function cleanMeta(x: unknown, fallbackName: string): TemplateMeta {
  const m = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const text = (v: unknown, n: number) =>
    String(v ?? '')
      .trim()
      .slice(0, n);
  const keywords = Array.isArray(m.keywords)
    ? [...new Set(m.keywords.map((k) => text(k, LIBRARY_LIMITS.keyword)).filter(Boolean))].slice(
        0,
        LIBRARY_LIMITS.keywords,
      )
    : [];
  return {
    name: text(m.name, LIBRARY_LIMITS.name) || text(fallbackName, LIBRARY_LIMITS.name),
    description: text(m.description, LIBRARY_LIMITS.description),
    keywords,
  };
}

export class RepresentationLibrary {
  readonly #entries: TemplateEntry[];
  readonly #changes: LibraryChange[] = [];

  private constructor(file: LibraryFile) {
    this.#entries = file.templates.map((t) => ({ ...t, keywords: [...t.keywords], versions: [...t.versions] }));
  }

  static restore(file: LibraryFile): RepresentationLibrary {
    return new RepresentationLibrary(file);
  }

  toFile(): LibraryFile {
    return { templates: this.#entries.map((t) => ({ ...t, versions: t.versions.map((v) => ({ ...v })) })) };
  }

  get changes(): readonly LibraryChange[] {
    return this.#changes;
  }

  get entries(): readonly Readonly<TemplateEntry>[] {
    return this.#entries;
  }

  search(words: readonly string[]): Found[] {
    const wanted = words.map(normal).filter(Boolean);
    return this.#entries
      .map((entry) => ({ entry, latest: latestApproved(entry), score: scoreOf(entry, wanted) }))
      .filter((x): x is { entry: TemplateEntry; latest: TemplateVersion; score: number } => !!x.latest)
      .filter((x) => !wanted.length || x.score > 0)
      .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
      .slice(0, LIBRARY_LIMITS.found)
      .map(({ entry, latest }) => ({
        id: entry.id,
        version: latest.version,
        name: entry.name,
        description: entry.description,
        keywords: entry.keywords,
        template: latest.template,
      }));
  }

  approved(source: RepresentationSource): RepresentationTemplate | null {
    const v = this.#version(source);
    return v?.status === 'approved' ? v.template : null;
  }

  version(source: RepresentationSource): Readonly<TemplateVersion> | null {
    return this.#version(source);
  }

  entry(id: string): Readonly<TemplateEntry> | null {
    return this.#entries.find((e) => e.id === id) ?? null;
  }

  propose(proposal: Proposal, newId: () => string): RepresentationSource {
    const existing = proposal.id ? this.#entries.find((e) => e.id === proposal.id) : undefined;
    if (proposal.id && !existing) throw new Error(`Unknown template id ${proposal.id}.`);
    const id = existing?.id ?? newId();
    const version = (existing?.versions.at(-1)?.version ?? 0) + 1;
    this.#apply({ type: 'propose', id, version, proposal });
    return { id, version };
  }

  decide(jobId: string, approve: boolean): ApprovedVersion[] {
    const touched = this.#pendingOf(jobId);
    if (!touched.length) return [];
    this.#apply({ type: 'decide', jobId, approve });
    return approve
      ? touched.map(({ entry, version }) => ({
          id: entry.id,
          version: version.version,
          template: version.template,
          jobId,
        }))
      : [];
  }

  keepPending(jobId: string, used: readonly RepresentationSource[]): void {
    for (const { entry, version } of this.#pendingOf(jobId))
      if (!used.some((s) => s.id === entry.id && s.version === version.version))
        this.#apply({ type: 'drop', jobId, id: entry.id, version: version.version });
  }

  releaseKid(kidId: string): void {
    const jobs = new Set(
      this.#entries.flatMap((e) =>
        e.versions.filter((v) => v.status === 'pending' && v.origin.kidId === kidId).map((v) => v.origin.jobId),
      ),
    );
    for (const jobId of jobs) this.decide(jobId, false);
  }

  pendingOf(jobId: string): { id: string; name: string; version: number; original?: string }[] {
    return this.#pendingOf(jobId).map(({ entry, version }) => ({
      id: entry.id,
      name: entry.name,
      version: version.version,
      ...(version.original ? { original: version.original } : {}),
    }));
  }

  // Why replay: the library is shared by every kid; a commit re-reads the file and applies only its own changes.
  replay(changes: readonly LibraryChange[]): void {
    for (const change of changes) this.#apply(change);
  }

  stats(): TemplateStats[] {
    return this.#entries.map((e) => ({
      id: e.id,
      name: e.name,
      versions: e.versions.length,
      approved: e.versions.filter((v) => v.status === 'approved').length,
      pending: e.versions.filter((v) => v.status === 'pending').length,
    }));
  }

  #apply(change: LibraryChange): void {
    if (change.type === 'decide') {
      for (const { version } of this.#pendingOf(change.jobId))
        version.status = change.approve ? 'approved' : 'rejected';
    } else if (change.type === 'drop') {
      for (const { entry, version } of this.#pendingOf(change.jobId))
        if (entry.id === change.id && version.version === change.version) version.status = 'rejected';
    } else this.#addVersion(change.id, change.version, change.proposal);
    this.#changes.push(change);
  }

  #addVersion(id: string, version: number, proposal: Proposal): void {
    let entry = this.#entries.find((e) => e.id === id);
    if (entry?.versions.some((v) => v.version === version && v.origin.jobId === proposal.origin.jobId)) return;
    if (entry?.versions.some((v) => v.version === version))
      throw new Error(`Version ${version} of template ${id} exists already.`);
    if (entry?.versions.some((v) => v.status === 'pending' && v.origin.jobId !== proposal.origin.jobId))
      throw new Error(PENDING_ELSEWHERE);
    if (!entry) {
      entry = { id, ...proposal.meta, versions: [] };
      this.#entries.push(entry);
    } else if (proposal.meta.description) {
      entry.description = proposal.meta.description;
      if (proposal.meta.keywords.length) entry.keywords = proposal.meta.keywords;
    }
    entry.versions.push({
      version,
      status: 'pending',
      template: proposal.template,
      origin: proposal.origin,
      ...(proposal.original ? { original: originalName(version) } : {}),
      created: proposal.created,
    });
  }

  #version(source: RepresentationSource): TemplateVersion | null {
    return this.#entries.find((e) => e.id === source.id)?.versions.find((v) => v.version === source.version) ?? null;
  }

  #pendingOf(jobId: string): { entry: TemplateEntry; version: TemplateVersion }[] {
    return this.#entries.flatMap((entry) =>
      entry.versions
        .filter((v) => v.status === 'pending' && v.origin.jobId === jobId)
        .map((version) => ({ entry, version })),
    );
  }
}

export const originalName = (version: number): string => `v${version}-original.png`;

function latestApproved(entry: TemplateEntry): TemplateVersion | undefined {
  return entry.versions.filter((v) => v.status === 'approved').at(-1);
}

function scoreOf(entry: TemplateEntry, words: readonly string[]): number {
  const keywords = entry.keywords.map(normal);
  const name = normal(entry.name);
  const description = normal(entry.description);
  let score = 0;
  for (const w of words) {
    if (keywords.some((k) => k === w)) score += 3;
    else if (keywords.some((k) => k.includes(w) || w.includes(k))) score += 2;
    if (name.includes(w)) score += 2;
    if (description.includes(w)) score += 1;
  }
  return score;
}
