// ParentsDialog.tsx – The parents' area, locked with a password.
// Parents add kids, change settings and approve what Claude made (inbox).
import { useEffect, useState } from "react";
import { styled } from "next-yak";
import { failed, type Profile } from "../../../shared/types.ts";
import { Modal } from "../components/Modal.tsx";
import { Avatar } from "../components/Pictures.tsx";
import { Button, Field, Muted, Pill, Row, Stack } from "../components/ui.styled.tsx";
import { goTo, ibis, useKid } from "../store.tsx";
import { KidForm } from "./KidForm.tsx";
import { MaterialOverview } from "./MaterialOverview.tsx";
import { Icon, Plus } from "../components/Icon.tsx";

const KidList = styled.div`
  border: var(--card-border);
  border-radius: var(--radius-md);
  > div { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2-5); padding: 8px var(--space-2-5); }
  > div + div { border-top: 1px dashed var(--line); }
`;

type Props = { kids: Profile[]; onSwitchKid: (id: string) => void; onClose: () => void };

export function ParentsDialog({ kids, onSwitchKid, onClose }: Props) {
  const { profile, inbox, reload } = useKid();
  const [step, setStep] = useState<"login" | "area" | "new" | { edit: Profile }>("login");
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [drawing, setDrawing] = useState(false); // Ibis draws a picture: the window stays open
  useEffect(() => { ibis.hasParentPassword().then(setHasPassword); }, []);

  // When the dialog closes, lock the parents' area again.
  const close = () => { ibis.parentLogout(); onClose(); };

  if (step === "login") {
    if (hasPassword === null) return null;
    return (
      <Modal title="Eltern-Bereich" onClose={close}>
        <PasswordForm first={!hasPassword} error={error} onSubmit={async (pw, repeat) => {
          if (!hasPassword) {
            if (pw !== repeat) return setError("Die beiden Passwörter sind nicht gleich.");
            const r = await ibis.setParentPassword(pw);
            return failed(r) ? setError(r.error) : setStep("area");
          }
          (await ibis.parentLogin(pw)) ? setStep("area") : setError("Falsches Passwort.");
        }} />
      </Modal>
    );
  }

  if (step === "new" || typeof step === "object") {
    const editing = typeof step === "object" ? step.edit : undefined;
    return (
      <Modal title={editing ? "Profil von " + editing.nickname : "Kind hinzufügen"} onClose={close} locked={drawing}>
        <KidForm start={editing} parents onBusyChange={setDrawing} submitLabel={editing ? "Speichern" : "Kind hinzufügen"} onSubmit={async (d) => {
          const r = editing ? await ibis.updateKid(editing.id, d) : await ibis.createKid(d);
          if (failed(r)) return setError(r.error);
          if (editing?.id === profile.id) await reload();
          setStep("area");
          onClose(); // reload the list of kids in App
        }} />
      </Modal>
    );
  }

  const waiting = inbox.filter((j) => j.status === "waiting" && j.kind !== "worksheet-check").length;
  return (
    <Modal title="Eltern-Bereich" onClose={close}>
      <Stack>
        <h3>Kinder</h3>
        <KidList>
          {kids.map((k) => (
            <div key={k.id}>
              <Row><Avatar profile={k} size={32} /><span><b>{k.nickname}</b> <small>· {k.grade} · max. {k.maxMinutes} Min./Tag</small></span></Row>
              <Row>
                <Button $small $variant="ghost" onClick={() => setStep({ edit: k })}>Bearbeiten</Button>
                {k.id === profile.id ? <Pill $tone="good">aktiv</Pill> : <Button $small $variant="quiet" onClick={() => { onSwitchKid(k.id); close(); }}>Wechseln</Button>}
              </Row>
            </div>
          ))}
        </KidList>
        <Row><Button onClick={() => setStep("new")}><Icon of={Plus} size={18} /> Kind hinzufügen</Button></Row>
        <h3>Freigaben</h3>
        <Muted $small>{waiting ? `${waiting} Ergebnis(se) von Claude warten auf deine Freigabe.` : "Nichts offen."}</Muted>
        {waiting > 0 && <Row><Button $small $variant="ghost" onClick={() => { goTo("material"); onClose(); }}>Zum Eingang (bleibt 15 Min. entsperrt)</Button></Row>}
        <h3>Material von {profile.nickname}</h3>
        <details><summary>Übersicht nach Fach und Thema öffnen</summary><MaterialOverview /></details>
        <h3>Daten</h3>
        <Muted $small>Alle Daten liegen als Dateien im Ordner ~/.ibis-tutor (pro Kind ein Ordner).</Muted>
        <Muted $small>Ibis Tutor {__APP_VERSION__}</Muted>
      </Stack>
    </Modal>
  );
}

function PasswordForm({ first, error, onSubmit }: { first: boolean; error: string; onSubmit: (pw: string, repeat: string) => void }) {
  const [pw, setPw] = useState("");
  const [repeat, setRepeat] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(pw, repeat); }}>
      <Stack $gap="10px">
        <Muted $small>{first ? "Lege ein Passwort für die Eltern fest. Nur damit kann man Kinder hinzufügen und Ergebnisse freigeben." : "Nur für Eltern."}</Muted>
        <Field>{first ? "Neues Passwort" : "Passwort"}<input type="password" autoFocus required minLength={4} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={first ? "new-password" : "current-password"} /></Field>
        {first && <Field>Nochmals<input type="password" required minLength={4} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" /></Field>}
        {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
        <Row><Button type="submit">{first ? "Festlegen" : "Öffnen"}</Button></Row>
      </Stack>
    </form>
  );
}
