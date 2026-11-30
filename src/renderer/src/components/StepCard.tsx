// StepCard.tsx – One step of the plan, with the right button to start it.
//   practice, review, flashcards → «Mit Ibis» or «Allein»
//   worksheet                    → make the sheet, open it, give it back as a photo
//   practice test                → choose «Auf Papier» or «Am Bildschirm»
//   homework                     → just tick it off
// Ticking off, skipping and moving a step also tells Ibis (see src/main/goals.ts).
import { useState } from "react";
import { failed, type PlanStep, type StepKind } from "../../../shared/types.ts";
import { inDays, pretty, today, daysBetween } from "../../../shared/dates.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { startTutor } from "../pages/Tutor.tsx";
import { ReturnButton } from "./ReturnButton.tsx";
import { Button, Dot, Muted, Pill } from "./ui.styled.tsx";
import { Actions, Body, Card, Chip, Icon, Meta, Tick } from "./StepCard.styled.tsx";

export const STEP: Record<StepKind, { icon: string; label: string }> = {
  practice: { icon: "✏️", label: "Üben" },
  review: { icon: "🔁", label: "Wiederholen" },
  flashcards: { icon: "🗂️", label: "Lernkartei" },
  worksheet: { icon: "📄", label: "Arbeitsblatt" },
  practiceTest: { icon: "📝", label: "Probeprüfung" },
  homework: { icon: "📎", label: "Hausaufgabe" },
};

export function StepCard({ step, showDate = false, editable = false, focus = false }: { step: PlanStep; showDate?: boolean; editable?: boolean; focus?: boolean }) {
  const { profile, subjects, worksheets, reload } = useKid();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const subject = subjects.find((s) => s.id === step.subject);
  const done = step.status === "done";
  const sheet = worksheets.find((w) => w.stepId === step.id);
  const late = step.status === "open" && daysBetween(step.date, today()) > 0;

  // Run an action, show its error, and load the data again.
  const run = (work: () => Promise<unknown>) => async () => {
    setBusy(true);
    const r = await work();
    setBusy(false);
    setError(r && failed(r) ? r.error : typeof r === "string" ? r : "");
    reload();
  };
  const update = (change: Parameters<typeof ibis.updateStep>[2]) => run(() => ibis.updateStep(profile.id, step.id, change));
  const withIbis = (mode: "learn" | "test" = "learn") => run(() => startTutor(profile.id, step.subject, step.id, mode).then((e) => e || ""));
  const makeSheet = run(() => ibis.createWorksheet(profile.id, { stepId: step.id }));

  return (
    <Card $color={subject?.color || "var(--line)"} $done={done} $focus={focus} data-done={done} data-focus={step.id}>
      <Icon aria-hidden="true">{STEP[step.kind].icon}</Icon>
      <Body>
        <h3>{step.title}</h3>
        <Meta>
          {subject && <span><Dot $color={subject.color} />{subject.name}</span>}
          <span>{STEP[step.kind].label} · {step.minutes} Min.</span>
          {(showDate || late) && <span>{late ? "⏰ nachholen · " : ""}{pretty(step.date)} ({inDays(daysBetween(today(), step.date))})</span>}
          {step.result && <Pill $tone="good">{step.result.right} von {step.result.total} richtig</Pill>}
          {step.status === "skipped" && <Pill $tone="past">übersprungen</Pill>}
        </Meta>
        {step.focus.length > 0 && <Meta>{step.focus.map((f) => <Chip key={f}>{f}</Chip>)}</Meta>}
        {!done && step.status !== "skipped" && (
          <Actions>
            {(step.kind === "practice" || step.kind === "review" || step.kind === "flashcards") && (
              <>
                <Button disabled={busy} onClick={withIbis()}>Mit Ibis</Button>
                <Button $variant="ghost" onClick={() => goTo(`practice/${step.subject}/${step.id}`)}>Allein</Button>
              </>
            )}
            {(step.kind === "worksheet" || (step.kind === "practiceTest" && step.medium === "paper")) && (
              !sheet ? <Button disabled={busy} onClick={makeSheet}>{busy ? "Wird erstellt …" : "🖨️ Blatt erstellen"}</Button>
                : sheet.status === "created" ? (
                  <>
                    <Button $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, sheet.id)}>Blatt {sheet.code} öffnen</Button>
                    <ReturnButton sheetId={sheet.id} />
                  </>
                ) : <Pill>{sheet.status === "returned" ? "Ibis prüft dein Blatt …" : "geprüft"}</Pill>
            )}
            {step.kind === "practiceTest" && !step.medium && (
              <>
                <Button disabled={busy} onClick={run(async () => { await ibis.updateStep(profile.id, step.id, { medium: "paper" }); return ibis.createWorksheet(profile.id, { stepId: step.id }); })}>📝 Auf Papier</Button>
                <Button disabled={busy} $variant="ghost" onClick={run(async () => { await ibis.updateStep(profile.id, step.id, { medium: "screen" }); return startTutor(profile.id, step.subject, step.id, "test"); })}>💻 Am Bildschirm</Button>
              </>
            )}
            {step.kind === "practiceTest" && step.medium === "screen" && <Button disabled={busy} onClick={withIbis("test")}>Probeprüfung starten</Button>}
            <Tick><input type="checkbox" checked={false} onChange={update({ status: "done" })} /> erledigt</Tick>
            {editable && (
              <>
                <Button $small $variant="quiet" onClick={update({ status: "skipped" })}>Überspringen</Button>
                <label>
                  <Muted $small>Verschieben</Muted>
                  <input type="date" aria-label="Neues Datum" defaultValue={step.date} min={today()} onChange={(e) => e.target.value && update({ date: e.target.value })()} style={{ width: "auto" }} />
                </label>
              </>
            )}
          </Actions>
        )}
        {(done || step.status === "skipped") && editable && <Actions><Button $small $variant="quiet" onClick={update({ status: "open" })}>Wieder öffnen</Button></Actions>}
        {error && <Muted $small role="alert">⚠️ {error}</Muted>}
      </Body>
    </Card>
  );
}
