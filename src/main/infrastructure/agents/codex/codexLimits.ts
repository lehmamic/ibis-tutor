import type { QuotaBucket } from '../../../../shared/views/setup.ts';
import { type Fields, objectOf, textOf } from '../shared/jsonFields.ts';

const WARNING_PERCENT = 90;
const FULL_PERCENT = 100;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

type QuotaWindow = { usedPercent: number; resetsAt?: string; minutes?: number };

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const resetOf = (seconds: unknown): { resetsAt?: string } =>
  finite(seconds) && seconds > 0 ? { resetsAt: new Date(seconds * 1000).toISOString() } : {};

function windowOf(raw: unknown): QuotaWindow[] {
  const { usedPercent, resetsAt, windowDurationMins } = objectOf(raw);
  if (!finite(usedPercent)) return [];
  return [
    { usedPercent, ...resetOf(resetsAt), ...(finite(windowDurationMins) ? { minutes: windowDurationMins } : {}) },
  ];
}

function spendOf(raw: unknown): QuotaWindow[] {
  const { remainingPercent, resetsAt } = objectOf(raw);
  return finite(remainingPercent) ? [{ usedPercent: FULL_PERCENT - remainingPercent, ...resetOf(resetsAt) }] : [];
}

const windowsOf = (rateLimits: Fields): QuotaWindow[] => [
  ...windowOf(rateLimits.primary),
  ...windowOf(rateLimits.secondary),
  ...spendOf(rateLimits.individualLimit),
];

// Why null counts as missing: Codex sends null for a value it does not repeat in an update.
export const mergedLimits = (known: Fields, update: Fields): Fields => ({
  ...known,
  ...Object.fromEntries(Object.entries(update).filter(([, value]) => value !== null && value !== undefined)),
});

const latest = (windows: QuotaWindow[]): string | undefined =>
  windows
    .flatMap(({ resetsAt }) => resetsAt ?? [])
    .sort()
    .at(-1);

// Why latest, then earliest: one quota is back when all its full windows are open again; of several quotas Codex does not say which one refused.
const resetAbove = (quotas: Fields[], percent: number): string | undefined =>
  quotas
    .flatMap((quota) => latest(windowsOf(quota).filter(({ usedPercent }) => usedPercent >= percent)) ?? [])
    .sort()
    .at(0);

export const warningReset = (quotas: Fields[]): string | undefined => resetAbove(quotas, WARNING_PERCENT);

export const usedUpReset = (quotas: Fields[]): string | undefined => resetAbove(quotas, FULL_PERCENT);

export const nearlyUsedUp = (quotas: Fields[]): boolean =>
  quotas.flatMap(windowsOf).some(({ usedPercent }) => usedPercent >= WARNING_PERCENT);

const lengthText = (minutes: number): string =>
  minutes >= MINUTES_PER_DAY
    ? `${Math.round(minutes / MINUTES_PER_DAY)} d`
    : `${Math.round(minutes / MINUTES_PER_HOUR)} h`;

export function bucketsOf(rateLimits: Fields): QuotaBucket[] {
  const limitName = textOf(rateLimits.limitName);
  return windowsOf(rateLimits).map(({ usedPercent, resetsAt, minutes }) => ({
    name: [limitName, minutes ? lengthText(minutes) : ''].filter(Boolean).join(' '),
    remaining: Math.min(1, Math.max(0, 1 - usedPercent / FULL_PERCENT)),
    ...(resetsAt ? { resetsAt } : {}),
  }));
}
