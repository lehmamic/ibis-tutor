// Material.tsx – Upload photos or PDFs, or type topics and examples. Claude reads them in the background,
// finds subject and topics itself (you can correct them) and makes words and exercises.
// Everything first goes to the inbox. Only after a parent approves it, it shows up for practising.
import { useState } from "react";
import { styled } from "next-yak";
import { failed, type Job } from "../../../shared/types.ts";
import { ibis, useKid } from "../store.tsx";
import { Button, ButtonLabel, Field, FieldGroup, Grid, Muted, Notice, Pill, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { DropZone, ListRow } from "./pages.styled.tsx";
import { Icon, Lock, TriangleAlert, Upload } from "../components/Icon.tsx";
import { SUBJECT_COLORS } from "../../../shared/subjectColors.ts";

const Steps = styled.ul`
  list-style: none;
  padding: 0;
  margin: 4px 0 0;
  font-size: var(--text-sm);
  li::before { content: "○ "; color: var(--muted); }
  li[data-state="done"]::before { content: "● "; color: var(--good); }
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
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [needPassword, setNeedPassword] = useState<null | { job: Job; approve: boolean }>(null);
  const [newSubject, setNewSubject] = useState<Record<string, string>>({}); // job id → name of a new subject

  async function upload(files: FileList | File[]) {
    setError("");
    for (const file of Array.from(files)) {
      const r = await ibis.uploadMaterial(profile.id, { name: file.name, bytes: await file.arrayBuffer() });
      if (failed(r)) setError(r.error);
    }
    reload();
  }

  async function sendText() {
    const r = await ibis.addMaterialText(profile.id, text);
    if (failed(r)) return setError(r.error);
    setError("");
    setText("");
    reload();
  }

  async function decide(job: Job, approve: boolean) {
    const name = newSubject[job.id] ?? job.suggestedSubject;
    const r = await ibis.decide(profile.id, job.id, approve, approve && !job.subjectId && name ? { name, color: SUBJECT_COLORS.teal } : undefined);
    if (failed(r)) return /Passwort/.test(r.error) ? setNeedPassword({ job, approve }) : setError(r.error); // the parents' area is locked
    setError("");
    reload();
  }

  async function correct(job: Job, change: { subject?: string; topics?: string[] }) {
    if (!job.materialId) return;
    const r = await ibis.correctMaterial(profile.id, job.materialId, change);
    if (failed(r)) setError(r.error);
    reload();
  }

  return (
    <Stack>
      <h1>Material</h1>
      <Sheet>
        <DropZone $over={over}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <Icon of={Upload} size={36} />
          <h3>Fotos oder PDF hierher ziehen</h3>
          <Muted $small>Lehrmittelseiten, Wörterlisten, ausgefüllte Arbeitsblätter. Ibis erkennt Fach und Thema selbst und macht Wörter und Übungen daraus.</Muted>
          <ButtonLabel>Dateien wählen</ButtonLabel>
          <input type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        </DropZone>
        <form onSubmit={(e) => { e.preventDefault(); sendText(); }}>
          <Stack $gap="8px">
            <Field>Oder schreib auf, was du lernen musst
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000}
                placeholder="z.B. Dezimalzahlen: Stellenwerte bis Tausendstel, Beispiel 3.456 = 3 E + 4 z + 5 h + 6 t" />
            </Field>
            <Row><Button type="submit" $small disabled={text.trim().length < 10}>An Ibis schicken</Button></Row>
          </Stack>
        </form>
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
              <Muted $small>{job.subject || (job.status === "running" ? "Fach wird erkannt …" : "Fach unklar")}{job.topics?.length ? " · " + job.topics.join(", ") : ""} · {new Date(job.created).toLocaleString("de-CH")}</Muted>
              {job.status === "waiting" && job.materialId && (
                <Row>
                  <select aria-label="Fach korrigieren" value={job.subjectId} onChange={(e) => correct(job, { subject: e.target.value })}>
                    {!job.subjectId && <option value="">– Fach wählen –</option>}
                    {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input aria-label="Themen korrigieren" defaultValue={(job.topics || []).join(", ")} placeholder="Themen, mit Komma getrennt"
                    onBlur={(e) => { const topics = e.target.value.split(",").map((t) => t.trim()).filter(Boolean); if (topics.join() !== (job.topics || []).join()) correct(job, { topics }); }} />
                </Row>
              )}
              {job.status === "waiting" && !job.subjectId && (
                <Field>Kein passendes Fach. Neues Fach (für die Eltern)
                  <input value={newSubject[job.id] ?? job.suggestedSubject ?? ""} onChange={(e) => setNewSubject({ ...newSubject, [job.id]: e.target.value })} />
                </Field>
              )}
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
              {job.error && <Muted $small><Icon of={TriangleAlert} size={14} /> {job.error}</Muted>}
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
        <Field><span><Icon of={Lock} size={16} /> Freigeben dürfen nur Eltern. Passwort:</span><input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Row><Button type="submit">OK</Button>{wrong && <span style={{ color: "var(--bad)" }}>Falsches Passwort.</span>}</Row>
      </Grid>
    </form>
  );
}
