import { cleanText } from '../workspace/text.ts';
import type { WebFind } from './types.ts';
import { addressKey, webAddress } from './webAddress.ts';

export const MAX_FINDS = 3;
export const MAX_QUOTES = 2;
export const QUOTE_LENGTH = 200;
export const SUMMARY_LENGTH = 400;
export const USE_FOR_LENGTH = 160;

const LIMITS = { title: 120, sender: 80, reason: 200, useFor: USE_FOR_LENGTH, summary: SUMMARY_LENGTH } as const;

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields => !!value && typeof value === 'object' && !Array.isArray(value);

// Why short quotes only: the app keeps no copy of a page, only the address and Claude's own words.
const quotesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [])
    .map((q) => cleanText(isFields(q) ? q.text : q, QUOTE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_QUOTES);

function cleanFind(item: unknown): WebFind | null {
  if (!isFields(item)) return null;
  const url = webAddress(item.url);
  if (!url) return null;
  const texts = Object.fromEntries(
    Object.entries(LIMITS).map(([key, length]) => [key, cleanText(item[key], length)]),
  ) as Record<keyof typeof LIMITS, string>;
  if (Object.values(texts).some((t) => !t)) return null;
  return { url, ...texts, quotes: quotesOf(item.quotes), kidMayOpen: false };
}

// Why the app decides and not the skill: a page may tell Claude anything, so only these short fields are kept.
export function cleanFinds(answer: unknown, avoid: readonly string[], max = MAX_FINDS): WebFind[] {
  const finds = isFields(answer) && Array.isArray(answer.finds) ? answer.finds : [];
  const seen = new Set(avoid.map(addressKey).filter((k): k is string => !!k));
  const kept: WebFind[] = [];
  for (const item of finds) {
    if (kept.length >= max) break;
    const find = cleanFind(item);
    const key = find && addressKey(find.url);
    if (!find || !key || seen.has(key)) continue;
    seen.add(key);
    kept.push(find);
  }
  return kept;
}
