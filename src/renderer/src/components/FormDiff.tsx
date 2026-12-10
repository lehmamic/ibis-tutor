import type { DiffPart, TextDiff } from '../../../shared/views/practice.ts';
import { Lines } from './FormDiff.styled.tsx';

const VISIBLE_SPACE = '␣';

function Parts({ parts }: { parts: DiffPart[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.mark ? <mark key={i}>{p.text.replace(/ /g, VISIBLE_SPACE)}</mark> : <span key={i}>{p.text}</span>,
      )}
    </>
  );
}

export function FormDiff({ diff }: { diff: TextDiff }) {
  return (
    <Lines>
      <dt>Du:</dt>
      <dd>
        <Parts parts={diff.given} />
      </dd>
      <dt>Richtig:</dt>
      <dd>
        <Parts parts={diff.expected} />
      </dd>
    </Lines>
  );
}
