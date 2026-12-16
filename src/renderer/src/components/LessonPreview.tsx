import type { LessonBlock, LessonDraft } from '../../../shared/views/lessons.ts';
import { Icon, TriangleAlert } from './Icon.tsx';
import { Muted } from './ui.styled.tsx';

const SHOWN: Record<LessonBlock['type'], string> = {
  text: 'Text',
  rule: 'Merksatz',
  example: 'Beispiel',
  picture: 'Bild',
  question: 'Frage',
  glossary: 'Begriff',
  lesson: 'Verweis',
};

const textOf = (block: LessonBlock): string => {
  switch (block.type) {
    case 'text':
    case 'rule':
      return block.text;
    case 'example':
      return `${block.problem} → ${block.result}`;
    case 'picture':
      return block.caption;
    case 'question':
      return `${block.question.map((p) => (typeof p === 'string' ? p : p.big)).join('')} (Lösung: ${block.solutions.join(' / ')})`;
    case 'glossary':
      return block.term;
    case 'lesson':
      return block.text;
  }
};

export function LessonPreview({ draft }: { draft: LessonDraft }) {
  return (
    <>
      <p>
        <strong>Ziel:</strong> {draft.objective}
      </p>
      <Muted $small>
        {draft.blocks.length} Bausteine · Hauptquelle: {draft.mainSource.label}
        {draft.mainSource.page ? `, ${draft.mainSource.page}` : ''}
      </Muted>
      <details>
        <summary>Lektion ansehen</summary>
        <ol>
          {draft.blocks.map((block, i) => (
            <li key={i}>
              <strong>{SHOWN[block.type]}:</strong> {textOf(block)}
            </li>
          ))}
        </ol>
      </details>
      {draft.missing.length > 0 && (
        <Muted $small>
          <Icon of={TriangleAlert} size={14} /> Fehlende Bausteine: {draft.missing.map((m) => m.block).join(', ')}
        </Muted>
      )}
    </>
  );
}
