// Material.tsx – Upload photos or PDFs. Claude reads them in the background and makes words and exercises.
// Everything first goes to the inbox. Only after a parent approves it, it shows up for practising.
import { useState } from "react";
import { styled } from "next-yak";
import { failed, type Job } from "../../../shared/types.ts";
import { ibis, useKid } from "../store.tsx";
import { Button, ButtonLabel, Field, FieldGroup, Grid, Muted, Notice, Pill, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { DropZone, ListRow } from "./pages.styled.tsx";

const Steps = styled.ul`
  list-style: none;
  padding: 0;
  margin: 4px 0 0;
  font-size: 0.85rem;
  li::before { content: "○ "; color: var(--muted); }
  li[data-state="done"]::before { content: "✓ "; color: var(--good); }
  li[data-state="running"]::before { content: "◔ "; color: var(--orange); }
`;

const STATUS: Record<Job["status"], { label: string; tone?: "warn" | "good" | "bad" | "past" }> = {
  running: { label: "Claude liest …", tone: "warn" },
  waiting: { label: "wartet auf Freigabe" },
  approved: { label: "freigegeben", tone: "good" },
  rejected: { label: "verworfen", tone: "past" },
  failed: { label: "hat nicht geklappt", tone: "bad" },
};

export function Material() {
  const { profile, subjects, inbox: allJobs, reload } = useKid();
  const inbox = allJobs.filter((j) => j.kind !== "worksheet-check"); // returned worksheets are shown with the plan
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [needPassword, setNeedPassword] = useState<null | { job: Job; approve: boolean }>(null);

  async function upload(files: FileList | File[]) {
    const subject = subjects.find((s) => s.id === subjectId);
    if (!subject) return setError("Wähle zuerst ein Fach.");
    setError("");
    for (const file of Array.from(files)) {
      const r = await ibis.uploadMaterial(profile.id, { name: file.name, bytes: await file.arrayBuffer(), subjectId: subject.id, subjectName: subject.name });
      if (failed(r)) setError(r.error);
    }
    reload();
  }

  async function decide(job: Job, approve: boolean) {
    const r = await ibis.decide(profile.id, job.id, approve);
    if (failed(r)) return setNeedPassword({ job, approve }); // the parents' area is locked
    reload();
  }

  return (
    <Stack>
      <h1>Material</h1>
      <Sheet>
        <Field>Für welches Fach?<select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <DropZone $over={over}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <span style={{ fontSize: "2rem" }}>📷</span>
          <h3>Fotos oder PDF hierher ziehen</h3>
          <Muted $small>Lehrmittelseiten, Wörterlisten, ausgefüllte Arbeitsblätter. Claude liest sie und macht Wörter und Übungen daraus.</Muted>
          <ButtonLabel>Dateien wählen</ButtonLabel>
          <input type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        </DropZone>
        {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
      </Sheet>

      <Sheet>
        <h2>Eingang</h2>
        <Muted $small>Was Claude erstellt, kommt zuerst hierher. Erst wenn Papa oder Mama es freigibt, kannst du damit üben.</Muted>
        {!inbox.length && <Muted>Noch leer.</Muted>}
        {inbox.map((job) => (
          <ListRow key={job.id} $columns="1fr auto">
            <Stack $gap="4px">
              <h3>{job.title}</h3>
              <Muted $small>{job.subject} · {new Date(job.created).toLocaleString("de-CH")}</Muted>
              {job.status === "running" && (
                <Steps>
                  <li data-state="done">Hochgeladen</li>
                  <li data-state="running">Claude liest und macht Übungen{(job.attempts || 0) > 1 ? " (neu gestartet)" : ""}</li>
                  <li>Wartet auf Freigabe</li>
                </Steps>
              )}
              {job.result && (
                <>
                  <p>{job.result.summary}</p>
                  <Muted $small>{job.result.words.length} Wörter · {job.result.tasks.length} Übungen{job.result.stumblingBlocks.length ? " · Stolpersteine: " + job.result.stumblingBlocks.join(", ") : ""}</Muted>
                  {job.status === "waiting" && job.result.words.length > 0 && (
                    <details><summary>Wörter ansehen</summary><Muted $small>{job.result.words.map((w) => w.question + " = " + w.answer).join(" · ")}</Muted></details>
                  )}
                </>
              )}
              {job.error && <Muted $small>⚠️ {job.error}</Muted>}
            </Stack>
            <Stack $gap="6px">
              <Pill $tone={STATUS[job.status].tone}>{STATUS[job.status].label}</Pill>
              {job.status === "waiting" && (
                <Row>
                  <Button $small onClick={() => decide(job, true)}>Freigeben</Button>
                  <Button $small $variant="quiet" onClick={() => decide(job, false)}>Verwerfen</Button>
                </Row>
              )}
              {job.status === "failed" && <Button $small $variant="ghost" onClick={async () => { await ibis.retryJob(profile.id, job.id); reload(); }}>Nochmals versuchen</Button>}
            </Stack>
          </ListRow>
        ))}
      </Sheet>

      {needPassword && (
        <Notice $tone="warm">
          <ParentUnlock onUnlocked={async () => { const n = needPassword; setNeedPassword(null); await decide(n.job, n.approve); }} />
        </Notice>
      )}
    </Stack>
  );
}

// Asks for the parents' password right here, so they don't have to go to the parents' area first.
function ParentUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [pw, setPw] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); (await ibis.parentLogin(pw)) ? onUnlocked() : setWrong(true); }}>
      <Grid $min="200px">
        <Field>🔒 Freigeben dürfen nur Eltern. Passwort:<input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Row><Button type="submit">OK</Button>{wrong && <span style={{ color: "var(--bad)" }}>Falsches Passwort.</span>}</Row>
      </Grid>
    </form>
  );
}
