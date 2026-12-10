// ApprovalsTab.tsx – Tab «Freigaben»: what Claude made from material, for all kids at once.
import type { Profile } from '../../../../shared/views/kids.ts';
import { InboxList } from '../../components/InboxList.tsx';
import { Avatar } from '../../components/Pictures.tsx';
import { Muted, Row, Sheet, Stack } from '../../components/ui.styled.tsx';
import { KidProvider, useKid } from '../../store.tsx';

export function ApprovalsTab({ kids }: { kids: Profile[] }) {
  return (
    <Stack>
      <h1>Freigaben</h1>
      <Muted $small>
        Was Claude aus Material macht, wartet hier. Erst nach deiner Freigabe kann das Kind damit üben.
      </Muted>
      {kids.map((k) => (
        <KidProvider key={k.id} kidId={k.id}>
          <KidInbox />
        </KidProvider>
      ))}
      {!kids.length && <Muted>Nichts offen.</Muted>}
    </Stack>
  );
}

function KidInbox() {
  const { profile, inbox } = useKid();
  const open = inbox.filter(
    (j) => j.kind !== 'worksheet-check' && (j.status === 'waiting' || j.status === 'running' || j.status === 'failed'),
  );
  return (
    <Sheet>
      <Row>
        <Avatar profile={profile} size={32} />
        <h2>{profile.nickname}</h2>
      </Row>
      <InboxList jobs={open} empty="Nichts offen." />
    </Sheet>
  );
}
