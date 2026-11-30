// InboxList.tsx – What Claude made from material, waiting to be approved.
// Shown on the Material page (for the kid) and in the parents' profile (tab «Freigaben»).
// Approving needs the parents' password; on the Material page we ask for it right here.
import { useState } from "react";
import { styled } from "next-yak";
import { failed, type Job } from "../../../shared/types.ts";
import { SUBJECT_COLORS } from "../../../shared/subjectColors.ts";
import { ibis, useAdults, useKid } from "../store.tsx";
import { Button, Field, Grid, Muted, Notice, Pill, Row, Stack, ErrorText } from "./ui.styled.tsx";
import { ListRow } from "../pages/pages.styled.tsx";
import { Icon, Lock, TriangleAlert } from "./Icon.tsx";

const Steps = styled.ul`
  list-style: none;
  padding: 0;
  margin: var(--space-1) 0 0;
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

export function InboxList({ jobs, empty }: { jobs: Job[]; empty: string }) {
  const { profile, subjects, reload } = useKid();
  const adults = useAdults();
  const [error, setError] = useState("");
  const [needPassword, setNeedPassword] = useState<null | { job: Job; approve: boolean }>(null);
  const [newSubject, setNewSubject] = useState<Record<string, string>>({}); // job id → name of a new subject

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
    <>
      {!jobs.length && <Muted>{empty}</Muted>}
      {jobs.map((job) => (
        <ListRow key={job.id} $columns="1fr auto">
          <Stack $gap="var(--space-1)">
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
              <Field>{adults ? "Kein passendes Fach. Neues Fach" : "Kein passendes Fach. Neues Fach (für die Eltern)"}
                <input value={newSubject[job.id] ?? job.suggestedSubject ?? ""} onChange={(e) => setNewSubject({ ...newSubject, [job.id]: e.target.value })} />
              </Field>
            )}
            {job.status === "running" && (
              <Steps>
                <li data-state="done">Hochgeladen</li>
                <li data-state="running">Claude liest und macht Übungen{(job.attempts || 0) > 1 ? " (neu gestartet)" : ""}</li>
                <li>{adults ? "Bereit zum Üben" : "Wartet auf Freigabe"}</li>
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
          <Stack $gap="var(--space-1-5)">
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
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {needPassword && (
        <Notice $tone="warm">
          <ParentUnlock onUnlocked={async () => { const n = needPassword; setNeedPassword(null); await decide(n.job, n.approve); }} />
        </Notice>
      )}
    </>
  );
}

// Asks for the parents' password right here, so they don't have to open the parents' profile first.
function ParentUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [pw, setPw] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); (await ibis.parentLogin(pw)) ? onUnlocked() : setWrong(true); }}>
      <Grid $min="200px">
        <Field><span><Icon of={Lock} size={16} /> Freigeben dürfen nur Eltern. Passwort:</span><input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Row><Button type="submit">OK</Button>{wrong && <ErrorText role="alert">Falsches Passwort.</ErrorText>}</Row>
      </Grid>
    </form>
  );
}
