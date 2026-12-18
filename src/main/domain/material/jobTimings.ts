import type { JobKind, JobStep, JobTiming, JobTimingReport as TimingReport, TimingSuggestion } from './types.ts';

export type DurationRange = { lowMs: number; highMs: number };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const RECENT_SAMPLES = 20;
const MIN_SAMPLES = 3;
const MIN_REPORT_SAMPLES = 5;
const MIN_SPREAD_MS = MINUTE;
const SLOW_FACTOR = 1.5;
const MAX_SUGGESTIONS = 3;

const DEFAULT_RANGE: Record<JobKind, { base: DurationRange; perPage: DurationRange }> = {
  material: { base: { lowMs: 2 * MINUTE, highMs: 4 * MINUTE }, perPage: { lowMs: 45 * SECOND, highMs: 90 * SECOND } },
  exercises: { base: { lowMs: MINUTE, highMs: 3 * MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  'worksheet-check': {
    base: { lowMs: MINUTE, highMs: 2 * MINUTE },
    perPage: { lowMs: 30 * SECOND, highMs: 60 * SECOND },
  },
  'source-search': { base: { lowMs: MINUTE, highMs: 4 * MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  source: { base: { lowMs: 0, highMs: MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  representation: { base: { lowMs: 2 * MINUTE, highMs: 5 * MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  lesson: { base: { lowMs: 3 * MINUTE, highMs: 8 * MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  reference: { base: { lowMs: 2 * MINUTE, highMs: 6 * MINUTE }, perPage: { lowMs: 0, highMs: 0 } },
  'photo-reading': {
    base: { lowMs: MINUTE, highMs: 2 * MINUTE },
    perPage: { lowMs: 30 * SECOND, highMs: 60 * SECOND },
  },
};

const SUCCESS = new Set<JobTiming['outcome']>(['read', 'checked']);

const PER_PAGE = new Set<JobKind>(['material', 'worksheet-check', 'photo-reading']);

const scalesWithPages = (kind: JobKind) => PER_PAGE.has(kind);

function percentile(sorted: number[], p: number): number {
  const at = (sorted.length - 1) * p;
  const below = Math.floor(at);
  const above = Math.ceil(at);
  return sorted[below] + (sorted[above] - sorted[below]) * (at - below);
}

const median = (values: number[]) =>
  values.length
    ? percentile(
        [...values].sort((a, b) => a - b),
        0.5,
      )
    : 0;

const perPage = (t: JobTiming) => t.totalMs / Math.max(1, t.pages);

export function expectedDuration(kind: JobKind, pages: number, timings: JobTiming[]): DurationRange {
  const extraPages = Math.max(0, pages - 1);
  const samples = timings
    .filter((t) => t.kind === kind && SUCCESS.has(t.outcome))
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
    .slice(-RECENT_SAMPLES);
  if (samples.length < MIN_SAMPLES) {
    const d = DEFAULT_RANGE[kind];
    return {
      lowMs: d.base.lowMs + extraPages * d.perPage.lowMs,
      highMs: d.base.highMs + extraPages * d.perPage.highMs,
    };
  }
  const scale = scalesWithPages(kind) ? Math.max(1, pages) : 1;
  const sorted = samples.map((t) => (scalesWithPages(kind) ? perPage(t) : t.totalMs)).sort((a, b) => a - b);
  const lowMs = Math.round(percentile(sorted, 0.25) * scale);
  const highMs = Math.max(Math.round(percentile(sorted, 0.75) * scale), lowMs + MIN_SPREAD_MS);
  return { lowMs, highMs };
}

export const slowAfterMs = (range: DurationRange): number => Math.round(range.highMs * SLOW_FACTOR);

export function timingReport(timings: JobTiming[], noData: number): TimingReport {
  const kinds = [...new Set(timings.map((t) => t.kind))];
  const perKind = kinds.map((kind) => {
    const of = timings.filter((t) => t.kind === kind);
    return {
      kind,
      count: of.length,
      medianMs: Math.round(median(of.map((t) => t.totalMs))),
      medianPerPageMs: Math.round(median(of.map(perPage))),
    };
  });
  const stepMs = new Map<JobStep, number>();
  for (const t of timings) for (const s of t.steps) stepMs.set(s.step, (stepMs.get(s.step) ?? 0) + s.ms);
  const totalStepMs = [...stepMs.values()].reduce((a, b) => a + b, 0);
  const stepShares = [...stepMs.entries()]
    .map(([step, ms]) => ({ step, share: totalStepMs ? Math.round((ms / totalStepMs) * 100) / 100 : 0 }))
    .sort((a, b) => b.share - a.share);
  return { count: timings.length, noData, perKind, stepShares, suggestions: suggestionsFor(timings, stepShares) };
}

function suggestionsFor(timings: JobTiming[], shares: TimingReport['stepShares']): TimingSuggestion[] {
  if (timings.length < MIN_REPORT_SAMPLES) return ['collectMoreData'];
  const share = (step: JobStep) => shares.find((s) => s.step === step)?.share ?? 0;
  const material = timings.filter((t) => t.kind === 'material');
  const multiPage = material.filter((t) => t.pages > 1).length;
  const found: TimingSuggestion[] = [];
  if (share('reading') > 0.5 && multiPage * 2 >= material.length && material.length > 0) found.push('parallelPages');
  if (share('checkingMath') > 0.35) found.push('mathOnlyWhereNeeded');
  if (share('writing') > 0.4) found.push('fasterModelOrShorterPrompt');
  return found.slice(0, MAX_SUGGESTIONS);
}
