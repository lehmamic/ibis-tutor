import { failed } from '../../../shared/contracts/api.ts';
import { type InboxJob } from '../../../shared/views/material.ts';
import { Switch } from '../pages/parents/parents.styled.tsx';
import { ibis, useKid } from '../store.tsx';
import { ExternalLink, Icon, Lock } from './Icon.tsx';
import { Button, Muted, Row, Stack } from './ui.styled.tsx';

export function FindDetails({
  job,
  kidMayOpen,
  onKidMayOpen,
  onError,
}: {
  job: InboxJob;
  kidMayOpen: boolean;
  onKidMayOpen: (on: boolean) => void;
  onError: (error: string) => void;
}) {
  const { profile } = useKid();
  const find = job.find;
  if (!find)
    return (
      <Muted $small>
        <Icon of={Lock} size={14} /> Ibis hat eine Quelle gefunden. Sie wartet auf deine Eltern.
      </Muted>
    );
  return (
    <Stack $gap="var(--space-1)">
      <Muted $small>
        Von {find.sender}
        {find.url ? ' · ' + new URL(find.url).host : ''}
      </Muted>
      <p>{find.summary}</p>
      <Muted $small>Warum: {find.reason}</Muted>
      <Muted $small>Wofür: {find.useFor}</Muted>
      {find.quotes.length > 0 && (
        <details>
          <summary>Zitate</summary>
          {find.quotes.map((q, i) => (
            <Muted key={i} $small>
              «{q}»
            </Muted>
          ))}
        </details>
      )}
      <Row>
        {find.url && (
          <Button
            $small
            $variant="ghost"
            onClick={async () => {
              const r = await ibis.openFind(profile.id, job.id);
              if (failed(r)) onError(r.error);
            }}
          >
            <Icon of={ExternalLink} size={14} /> Seite öffnen
          </Button>
        )}
        {job.status === 'waiting' && (
          <Switch>
            <input
              type="checkbox"
              role="switch"
              checked={kidMayOpen}
              onChange={(e) => onKidMayOpen(e.target.checked)}
            />
            <span>Kind darf die Seite öffnen</span>
          </Switch>
        )}
      </Row>
      {job.status === 'waiting' && <Muted $small>Bitte öffnen Sie die Seite selber, bevor Sie sie freigeben.</Muted>}
    </Stack>
  );
}
