// ProfileDialog.tsx – "Profil bearbeiten": a kid changes nickname and picture (the rest is up to the parents).
import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { Modal } from '../components/Modal.tsx';
import { ibis, useKid } from '../store.tsx';
import { KidForm } from './KidForm.tsx';

export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const { profile, setProfile } = useKid();
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Mein Profil" onClose={onClose} locked={busy}>
      <KidForm
        start={profile}
        parents={false}
        submitLabel="Speichern"
        onBusyChange={setBusy}
        onSubmit={async (d) => {
          const updated = await ibis.updateKid(profile.id, { nickname: d.nickname, avatar: d.avatar });
          if (!failed(updated)) setProfile(updated);
          onClose();
        }}
      />
    </Modal>
  );
}
