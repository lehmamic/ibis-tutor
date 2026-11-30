// Worksheets.tsx – Worksheets to print. Ibis usually makes them for a step of the plan;
// here you can also make one yourself (by the fixed rule) and open the sheets you already have.
import { useEffect, useState } from "react";
import { failed, type WorksheetRecord } from "../../../shared/types.ts";
import { ibis, useKid } from "../store.tsx";
import { Button, ButtonLabel, Field, Grid, Muted, Notice, Pill, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { ListRow } from "./pages.styled.tsx";

const STATUS: Record<WorksheetRecord["status"], string> = { created: "zum Lösen", returned: "wird geprüft", checked: "geprüft" };

export function Worksheets() {
  const { profile, subjects, tasks } = useKid();
  const withTasks = subjects.filter((s) => tasks.filter((t) => t.subject === s.id).length >= 4);
  const [subjectId, setSubjectId] = useState(withTasks[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [sheets, setSheets] = useState<WorksheetRecord[]>([]);
  const load = () => ibis.listWorksheets(profile.id).then(setSheets);
  useEffect(() => { load(); }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function create() {
    const r = await ibis.createWorksheet(profile.id, { subjectId });
    setMessage(failed(r) ? "Das hat nicht geklappt: " + r.error : `Fertig! Blatt ${r.code} ist offen zum Drucken.`);
    load();
  }

  return (
    <Stack>
      <h1>Arbeitsblätter</h1>
      <Grid>
        <Sheet>
          <h2>Neues Blatt</h2>
          <Muted $small>Tipp: Bitte Ibis um ein Blatt, dann passt es zu deinem Lernplan.</Muted>
          {!withTasks.length ? (
            <Notice $tone="warm">Noch zu wenig Übungen. <a href="#material">Lade zuerst Material hoch</a>.</Notice>
          ) : (
            <>
              <Field>Fach<select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>{withTasks.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <div><Button onClick={create}>🖨️ Blatt erstellen</Button></div>
            </>
          )}
          {message && <Notice>{message}</Notice>}
        </Sheet>
        <Sheet>
          <h2>Meine Blätter</h2>
          {!sheets.length && <Muted>Noch keine.</Muted>}
          {sheets.map((w) => (
            <ListRow key={w.id} $columns="1fr auto auto" data-focus={w.id}>
              <div><h3>{w.test ? "📝 " : ""}{w.title}</h3><Muted $small>Blatt {w.code} · {new Date(w.created).toLocaleDateString("de-CH")}</Muted></div>
              <Pill $tone={w.status === "checked" ? "good" : undefined}>{STATUS[w.status]}</Pill>
              <Row>
                <Button $small $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, w.id)}>Öffnen</Button>
                {w.status === "created" && <ReturnButton sheetId={w.id} onDone={load} />}
              </Row>
            </ListRow>
          ))}
        </Sheet>
      </Grid>
    </Stack>
  );
}

// «Blatt zurückgeben»: choose the photo of the filled-in sheet. Ibis checks it and tells you in the panel.
export function ReturnButton({ sheetId, onDone }: { sheetId: string; onDone?: () => void }) {
  const { profile, reload } = useKid();
  const [error, setError] = useState("");
  return (
    <>
      <label>
        <ButtonLabel $small>📷 Blatt zurückgeben</ButtonLabel>
        <input type="file" accept="image/*,.pdf,.heic" hidden onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const r = await ibis.returnWorksheet(profile.id, sheetId, { name: file.name, bytes: await file.arrayBuffer() });
          setError(failed(r) ? r.error : "");
          onDone?.();
          reload();
        }} />
      </label>
      {error && <Muted $small>⚠️ {error}</Muted>}
    </>
  );
}
