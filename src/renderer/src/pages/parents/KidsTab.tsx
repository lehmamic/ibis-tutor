// KidsTab.tsx – Tab «Kinder» (for adults «Profile»): add, edit and delete, or start learning as one of them.
import { useState } from "react";
import { failed, type Profile } from "../../../../shared/types.ts";
import { ibis, useAdults } from "../../store.tsx";
import { Avatar } from "../../components/Pictures.tsx";
import { Button, Muted, Row, Sheet, Spread, Stack } from "../../components/ui.styled.tsx";
import { Icon, Plus, Trash2 } from "../../components/Icon.tsx";
import { KidForm } from "../../dialogs/KidForm.tsx";
import { KidCard } from "./parents.styled.tsx";

type Props = { kids: Profile[]; onLearnAs: (kidId: string) => void; onKidsChanged: () => Promise<void> };

export function KidsTab({ kids, onLearnAs, onKidsChanged }: Props) {
  const adults = useAdults();
  const [editing, setEditing] = useState<Profile | "new" | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null); // asks once more before deleting
  const [error, setError] = useState("");
  const one = adults ? "Profil" : "Kind";

  if (editing) {
    const kid = editing === "new" ? undefined : editing;
    return (
      <Stack>
        <Spread>
          <h1>{kid ? "Profil von " + kid.nickname : one + " hinzufügen"}</h1>
          <Button $variant="quiet" onClick={() => setEditing(null)}>Zurück</Button>
        </Spread>
        <Sheet>
          <KidForm start={kid} parents adults={adults} submitLabel={kid ? "Speichern" : one + " hinzufügen"} onSubmit={async (d) => {
            const r = kid ? await ibis.updateKid(kid.id, d) : await ibis.createKid(d);
            if (failed(r)) return setError(r.error);
            setError("");
            setEditing(null);
            await onKidsChanged();
          }} />
          {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
        </Sheet>
      </Stack>
    );
  }

  async function remove(kid: Profile) {
    const r = await ibis.deleteKid(kid.id);
    setDeleting(null);
    if (failed(r)) return setError(r.error);
    setError("");
    await onKidsChanged();
  }

  return (
    <Stack>
      <Spread>
        <h1>{adults ? "Profile" : "Kinder"}</h1>
        <Button onClick={() => setEditing("new")}><Icon of={Plus} size={18} /> {one} hinzufügen</Button>
      </Spread>
      <Sheet>
        {!kids.length && <Muted>{adults ? "Noch kein Profil." : "Noch kein Kind."}</Muted>}
        {kids.map((k) => (
          <KidCard key={k.id}>
            <Avatar profile={k} size={48} />
            <div>
              <b>{k.nickname}</b>
              <Muted $small>{[k.grade, k.age ? k.age + " Jahre" : "", "max. " + k.maxMinutes + " Min./Tag", k.stars + " Sterne"].filter(Boolean).join(" · ")}</Muted>
            </div>
            {deleting === k.id ? (
              <Row>
                <Muted $small>{k.nickname} wirklich löschen?</Muted>
                <Button $small onClick={() => remove(k)}>Löschen</Button>
                <Button $small $variant="quiet" onClick={() => setDeleting(null)}>Abbrechen</Button>
              </Row>
            ) : (
              <Row>
                <Button $small $variant="ghost" onClick={() => onLearnAs(k.id)}>Lernen als {k.nickname}</Button>
                <Button $small $variant="ghost" onClick={() => setEditing(k)}>Bearbeiten</Button>
                <Button $small $variant="quiet" aria-label={k.nickname + " löschen"} onClick={() => setDeleting(k.id)}><Icon of={Trash2} size={18} /></Button>
              </Row>
            )}
          </KidCard>
        ))}
        {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
      </Sheet>
      <Muted $small>Gelöschte Profile kommen in den Ordner «deleted» im Datenordner. Von dort lassen sie sich zurückholen.</Muted>
    </Stack>
  );
}
