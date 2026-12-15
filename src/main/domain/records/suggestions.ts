import type { LearningPhase } from '../methods/phase.ts';
import type { BlockHistory, StumblingBlock } from '../methods/stumblingBlocks.ts';
import { formatNumber } from './LearningRecordLog.ts';
import type { LearningRecord, RecordKind } from './types.ts';

export type SuggestionReason = 'misconceptionCorrected' | 'priorKnowledge' | 'understood' | 'supersede' | 'lesson';

export type RecordSuggestion = {
  reason: SuggestionReason;
  subjectId: string;
  topicId: string;
  topic: string;
  kind?: RecordKind;
  label?: string;
  evidence: string;
  itemIds?: string[];
  supersedes?: string;
};

export type TopicChange = {
  subjectId: string;
  topicId: string;
  topic: string;
  before: { phase: LearningPhase; blocks: BlockHistory };
  after: { phase: LearningPhase; blocks: BlockHistory };
  firstTry: readonly string[];
};

const SECURE_KINDS: readonly RecordKind[] = ['understood', 'priorKnowledge', 'misconceptionCorrected'];

const dayOf = (date: string): string => date.slice(0, 10);

const labels = (blocks: readonly StumblingBlock[]) => new Set(blocks.map((b) => b.label));

function replaceWobbling(
  change: TopicChange,
  records: readonly LearningRecord[],
  suggestions: RecordSuggestion[],
): RecordSuggestion[] {
  const record = records.findLast((r) => r.kind === 'wobbling' && r.topicIds.includes(change.topicId));
  const target =
    suggestions.find((s) => s.reason === 'understood') ??
    suggestions.find((s) => s.reason === 'misconceptionCorrected');
  if (!record || !target) return suggestions;
  return suggestions.map((s) => (s === target ? { ...s, supersedes: formatNumber(record.number) } : s));
}

function corrected(change: TopicChange): RecordSuggestion[] {
  const now = labels(change.after.blocks.active);
  return change.before.blocks.active.flatMap((block): RecordSuggestion[] => {
    const cleared = change.after.blocks.cleared.findLast((c) => c.label === block.label);
    if (now.has(block.label) || !cleared) return [];
    const days = [...new Set(cleared.evidence.map((a) => dayOf(a.date)))];
    return [
      {
        ...topicOf(change),
        reason: 'misconceptionCorrected',
        kind: 'misconceptionCorrected',
        label: block.label,
        evidence: `Stumbling block «${block.label}» since ${block.since} (${block.n} mistakes on ${block.days} days); then ${cleared.evidence.length} right answers in a row (${days.join(', ')}).`,
        itemIds: [...new Set(cleared.evidence.map((a) => a.itemId))],
      },
    ];
  });
}

function priorKnowledge(change: TopicChange): RecordSuggestion[] {
  if (change.before.phase !== 'overview' || change.after.phase === 'overview' || !change.firstTry.length) return [];
  return [
    {
      ...topicOf(change),
      reason: 'priorKnowledge',
      kind: 'priorKnowledge',
      evidence: `The overview of the topic is done; ${change.firstTry.length} item(s) right at the first answer.`,
      itemIds: [...change.firstTry],
    },
  ];
}

function understood(change: TopicChange, records: readonly LearningRecord[]): RecordSuggestion[] {
  if (change.before.phase === 'maintain' || change.after.phase !== 'maintain') return [];
  if (records.some((r) => r.kind === 'understood' && r.topicIds.includes(change.topicId))) return [];
  return [
    {
      ...topicOf(change),
      reason: 'understood',
      kind: 'understood',
      evidence: 'Every item of the topic is secure now (phase maintain).',
    },
  ];
}

function supersede(change: TopicChange, records: readonly LearningRecord[]): RecordSuggestion[] {
  const before = labels(change.before.blocks.active);
  const fresh = change.after.blocks.active.filter((b) => !before.has(b.label));
  return records.flatMap((record): RecordSuggestion[] => {
    if (!SECURE_KINDS.includes(record.kind) || !record.topicIds.includes(change.topicId)) return [];
    const block = fresh.find((b) => b.since > dayOf(record.created));
    if (!block) return [];
    return [
      {
        ...topicOf(change),
        reason: 'supersede',
        kind: 'wobbling',
        label: block.label,
        supersedes: formatNumber(record.number),
        evidence: `${formatNumber(record.number)} says the topic is secure, but «${block.label}» is a stumbling block again since ${block.since} (${block.n} mistakes on ${block.days} days).`,
      },
    ];
  });
}

function lesson(change: TopicChange): RecordSuggestion[] {
  return change.after.blocks.active
    .filter((b) => b.stuck)
    .map((b) => ({
      ...topicOf(change),
      reason: 'lesson' as const,
      label: b.label,
      evidence: `«${b.label}» stays a stumbling block since ${b.since} despite practice (${b.n} mistakes on ${b.days} days).`,
    }));
}

const topicOf = ({ subjectId, topicId, topic }: TopicChange) => ({ subjectId, topicId, topic });

// Why the app and not Claude: a record needs evidence, and only the answers show when a block formed or was overcome.
export function recordSuggestions(
  changes: readonly TopicChange[],
  activeRecords: readonly LearningRecord[],
): RecordSuggestion[] {
  return changes.flatMap((change) => [
    ...replaceWobbling(change, activeRecords, [
      ...corrected(change),
      ...priorKnowledge(change),
      ...understood(change, activeRecords),
    ]),
    ...supersede(change, activeRecords),
    ...lesson(change),
  ]);
}
