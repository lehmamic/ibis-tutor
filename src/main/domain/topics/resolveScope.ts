import { RuleError } from '../RuleError.ts';
import { inLimit, inTopics, isResolved, resolvedPart, subjectScope } from './scope.ts';
import { sameName } from './Topic.ts';
import type { GoalScope, ItemKind, ScopeItem } from './types.ts';

type TopicLike = { id: string; mergedInto?: string; subject?: string };
type Item = ScopeItem & { subject: string };
type MaterialLike = { materialId: string; subject: string; title: string };

export type ScopeFacts = {
  topics: readonly TopicLike[];
  subject: string;
  scope: GoalScope;
  materials: readonly MaterialLike[];
  words: readonly Item[];
  tasks: readonly Item[];
};

export type MaterialCount = { materialId: string; title: string; words: number; tasks: number };
export type TagCount = { tag: string; words: number; tasks: number };

export type ScopeGaps = { materialIds: string[]; tags: string[]; unknownMaterialIds: string[]; empty: boolean };

export type ScopeResolution = {
  topicIds: string[];
  resolved: boolean;
  words: number;
  tasks: number;
  materials: MaterialCount[];
  tags: string[];
  candidates: { materials: MaterialCount[]; tags: TagCount[] };
  gaps: ScopeGaps;
};

const MAX_CANDIDATES = 40;

function countBy<K>(words: readonly Item[], tasks: readonly Item[], key: (x: Item) => K | undefined) {
  const out = new Map<K, { words: number; tasks: number }>();
  const add = (x: Item, field: 'words' | 'tasks') => {
    const k = key(x);
    if (k === undefined) return;
    const n = out.get(k) ?? { words: 0, tasks: 0 };
    n[field]++;
    out.set(k, n);
  };
  for (const w of words) add(w, 'words');
  for (const t of tasks) add(t, 'tasks');
  return out;
}

const tagOf = (x: Item): string | undefined => x.topic?.trim() || undefined;

export function resolveScope(facts: ScopeFacts): ScopeResolution {
  const { topics, subject, scope } = facts;
  const topicIds = subjectScope(topics, subject, scope.topicIds);
  const inside = (all: readonly Item[]) =>
    all.filter((x) => x.subject === subject && inTopics(topics, topicIds, x.topicId));
  const words = inside(facts.words);
  const tasks = inside(facts.tasks);
  const limit = resolvedPart(scope.limit);
  const hit = (all: readonly Item[], kind: ItemKind) => all.filter((x) => inLimit(limit, x, kind));
  const hitWords = hit(words, 'word');
  const hitTasks = hit(tasks, 'task');
  const own = facts.materials.filter((m) => m.subject === subject);
  const materialCounts = (w: readonly Item[], t: readonly Item[]) => {
    const counts = countBy(w, t, (x) => x.materialId);
    return own
      .filter((m) => counts.has(m.materialId))
      .map((m) => ({ materialId: m.materialId, title: m.title, ...counts.get(m.materialId)! }));
  };
  const tagCounts = countBy(words, tasks, tagOf);
  const hitTags = [...countBy(hitWords, hitTasks, tagOf).keys()];
  const candidates = materialCounts(words, tasks);
  const hitMaterials = materialCounts(hitWords, hitTasks);
  const askedMaterials = limit?.materialIds ?? [];
  const askedTags = limit?.tags ?? [];
  return {
    topicIds,
    resolved: isResolved(limit),
    words: hitWords.length,
    tasks: hitTasks.length,
    materials: hitMaterials,
    tags: limit?.tags ? hitTags : [],
    candidates: {
      materials: candidates.slice(0, MAX_CANDIDATES),
      tags: [...tagCounts.entries()].slice(0, MAX_CANDIDATES).map(([tag, n]) => ({ tag, ...n })),
    },
    gaps: {
      materialIds: askedMaterials.filter(
        (id) => own.some((m) => m.materialId === id) && !hitMaterials.some((m) => m.materialId === id),
      ),
      tags: askedTags.filter((t) => !hitTags.some((have) => sameName(have, t))),
      unknownMaterialIds: askedMaterials.filter((id) => !own.some((m) => m.materialId === id)),
      empty: isResolved(limit) && hitWords.length + hitTasks.length === 0,
    },
  };
}

export const limitFits = ({ gaps }: ScopeResolution): boolean =>
  !gaps.unknownMaterialIds.length && !gaps.materialIds.length && !gaps.tags.length && !gaps.empty;

// Why so strict: a limit is never widened by itself, so a part that matches nothing must be a gap, not a filter.
export function checkLimit(resolution: ScopeResolution): void {
  const { gaps } = resolution;
  if (gaps.unknownMaterialIds.length)
    throw new RuleError(
      'Dieses Material kenne ich nicht.',
      `Unknown material ${gaps.unknownMaterialIds.join(', ')}: use a materialId of approved material of this subject from resolve_scope.`,
    );
  if (gaps.materialIds.length || gaps.tags.length)
    throw new RuleError(
      'Für einen Teil der Eingrenzung habe ich nichts.',
      `Nothing in the goal's topics matches ${[...gaps.materialIds, ...gaps.tags].join(', ')}. Leave it out, record it with note_gap and tell the kid.`,
    );
  if (gaps.empty)
    throw new RuleError(
      'Mit dieser Eingrenzung bleibt nichts zum Üben.',
      'The limit matches nothing in the topics. Do not save it: record a gap with note_gap and tell the kid.',
    );
}
