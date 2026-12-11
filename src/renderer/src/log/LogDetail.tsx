import type { LogEntryView } from '../../../shared/views/log.ts';
import { Fold } from '../components/Fold.tsx';
import { jsonTokens } from '../lib/jsonTokens.ts';
import { Code, Detail, DetailTitle, Token } from './logViewer.styled.tsx';
import { Marked } from './Marked.tsx';

function JsonView({ value, search }: { value: unknown; search: string }) {
  return (
    <Code>
      {jsonTokens(JSON.stringify(value, null, 2)).map((token, i) =>
        token.kind === 'space' ? (
          token.text
        ) : (
          <Token key={i} $kind={token.kind}>
            <Marked text={token.text} search={search} />
          </Token>
        ),
      )}
    </Code>
  );
}

export function LogDetail({ entry, search }: { entry: LogEntryView; search: string }) {
  const hasFields = Object.keys(entry.fields).length > 0;
  const { stack, ...error } = entry.error ?? { name: '', message: '' };
  return (
    <Detail>
      {hasFields && (
        <>
          <DetailTitle>Felder</DetailTitle>
          <JsonView value={entry.fields} search={search} />
        </>
      )}
      {entry.error && (
        <>
          <DetailTitle>Fehler</DetailTitle>
          <JsonView value={error} search={search} />
          {stack && (
            <Fold label="Stack" count={stack.split('\n').length}>
              <Code>{stack}</Code>
            </Fold>
          )}
        </>
      )}
      {!hasFields && !entry.error && <DetailTitle>Keine weiteren Angaben</DetailTitle>}
    </Detail>
  );
}
