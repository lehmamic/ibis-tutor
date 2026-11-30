// ProfileDialog.tsx – "Profil bearbeiten": a kid changes nickname and picture, an adult everything.
import { useState } from "react";
import { failed } from "../../../shared/types.ts";
import { Modal } from "../components/Modal.tsx";
import { ibis, useAdults, useKid } from "../store.tsx";
import { KidForm } from "./KidForm.tsx";

export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const { profile, setProfile } = useKid();
  const adults = useAdults();
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Mein Profil" onClose={onClose} locked={busy}>
      <KidForm start={profile} parents={adults} adults={adults} submitLabel="Speichern" onBusyChange={setBusy} onSubmit={async (d) => {
        const updated = await ibis.updateKid(profile.id, adults ? d : { nickname: d.nickname, avatar: d.avatar });
        if (!failed(updated)) setProfile(updated);
        onClose();
      }} />
    </Modal>
  );
}
