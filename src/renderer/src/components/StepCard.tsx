// StepCard.tsx – One step of the plan, with the right button to start it.
//   practice, review, flashcards → «Mit Ibis» or «Allein»
//   practice, review             → «Mit Ibis», «Allein» or «Auf Papier» (a worksheet for this step)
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
import { Actions, Card, FocusList, Footer, Head, Meta, Tick, Tile, Title, Tools } from "./StepCard.styled.tsx";
import { Sparkles, AlarmClock, Check, CalendarDays, ClipboardCheck, Clock, SkipForward, FileText, Icon, Layers, Monitor, Paperclip, PencilLine, Printer, RotateCcw, TriangleAlert } from "./Icon.tsx";
import type { LucideIcon } from "lucide-react";
import { DatePicker } from "./DatePicker.tsx";

export const STEP: Record<StepKind, { icon: LucideIcon; label: string }> = {
  practice: { icon: PencilLine, label: "Üben" },
  review: { icon: RotateCcw, label: "Wiederholen" },
  flashcards: { icon: Layers, label: "Lernkartei" },
  worksheet: { icon: FileText, label: "Arbeitsblatt" },
  practiceTest: { icon: ClipboardCheck, label: "Probeprüfung" },
  homework: { icon: Paperclip, label: "Hausaufgabe" },
};

// Plan steps and topics often come from a pasted list: «- Schritte», «• Runden». Drop the bullet, we draw our own.
export const tidy = (text: string) => text.replace(/^\s*(?:[-–•*]\s+)+/, "").trim();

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
  // «Auf Papier»: the step is done on a printed sheet. The sheet stays linked to the step.
  const toPaper = run(async () => {
    const made = await ibis.createWorksheet(profile.id, { stepId: step.id });
    if (failed(made)) return made;
    return ibis.updateStep(profile.id, step.id, { medium: "paper" });
  });
  const onPaper = step.kind === "worksheet" || (step.medium === "paper" && step.kind !== "flashcards" && step.kind !== "homework");

  const open = !done && step.status !== "skipped";
  const focusItems = step.focus.map(tidy).filter(Boolean);
  const startButtons = open && (
    <>
      {(step.kind === "practice" || step.kind === "review" || step.kind === "flashcards") && !onPaper && (
        <>
          <Button disabled={busy} onClick={withIbis()}><Icon of={Sparkles} size={18} /> Mit Ibis</Button>
          <Button $variant="ghost" onClick={() => goTo(`practice/${step.subject}/${step.id}`)}>Allein</Button>
          {step.kind !== "flashcards" && <Button disabled={busy} $variant="ghost" onClick={toPaper}><Icon of={Printer} size={18} /> {busy ? "Wird erstellt …" : "Auf Papier"}</Button>}
        </>
      )}
      {onPaper && (
        !sheet ? <Button disabled={busy} onClick={makeSheet}>{busy ? "Wird erstellt …" : <><Icon of={Printer} size={18} /> Blatt erstellen</>}</Button>
          : sheet.status === "created" ? (
            <>
              <Button $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, sheet.id)}><Icon of={FileText} size={18} /> Blatt {sheet.code} öffnen</Button>
              <ReturnButton sheetId={sheet.id} />
            </>
          ) : null
      )}
      {step.kind === "practiceTest" && !step.medium && (
        <>
          <Button disabled={busy} onClick={toPaper}><Icon of={FileText} size={18} /> Auf Papier</Button>
          <Button disabled={busy} $variant="ghost" onClick={run(async () => { await ibis.updateStep(profile.id, step.id, { medium: "screen" }); return startTutor(profile.id, step.subject, step.id, "test"); })}><Icon of={Monitor} size={18} /> Am Bildschirm</Button>
        </>
      )}
      {step.kind === "practiceTest" && step.medium === "screen" && <Button disabled={busy} onClick={withIbis("test")}>Probeprüfung starten</Button>}
    </>
  );

  return (
    <Card $color={subject?.color || "var(--line)"} $done={done} $focus={focus} data-done={done} data-focus={step.id}>
      <Head>
        <Tile $color={subject?.color || "var(--blue)"}><Icon of={done ? Check : STEP[step.kind].icon} size={22} /></Tile>
        <Title>
          <h3>{step.title}</h3>
          <Meta>
            {subject && <span><Dot $color={subject.color} />{subject.name}</span>}
            <span><Icon of={STEP[step.kind].icon} size={14} />{STEP[step.kind].label}</span>
            <span><Icon of={Clock} size={14} />{step.minutes} Min.</span>
            {(showDate || late) && <span data-late={late}><Icon of={late ? AlarmClock : CalendarDays} size={14} />{late ? "nachholen · " : ""}{pretty(step.date)} ({inDays(daysBetween(today(), step.date))})</span>}
          </Meta>
          {(step.result || step.status === "skipped" || (onPaper && sheet && sheet.status !== "created")) && (
            <Meta>
              {step.result && <Pill $tone="good">{step.result.right} von {step.result.total} richtig</Pill>}
              {step.status === "skipped" && <Pill $tone="past">übersprungen</Pill>}
              {open && onPaper && sheet && sheet.status !== "created" && <Pill>{sheet.status === "returned" ? "Ibis prüft dein Blatt …" : "geprüft"}</Pill>}
            </Meta>
          )}
        </Title>
      </Head>
      {focusItems.length > 0 && (
        <FocusList $color={subject?.color || "var(--blue)"} aria-label="Darum geht es">{focusItems.map((f) => <li key={f}>{f}</li>)}</FocusList>
      )}
      {open && (
        <>
          <Actions>{startButtons}</Actions>
          <Footer>
            <Tick><input type="checkbox" checked={false} onChange={update({ status: "done" })} /> erledigt</Tick>
            {editable && (
              <Tools>
                <Button $small $variant="quiet" onClick={update({ status: "skipped" })}><Icon of={SkipForward} size={16} /> Überspringen</Button>
                <label>
                  <Muted $small>Verschieben</Muted>
                  <DatePicker aria-label="Verschieben auf" value={step.date} min={today()} onChange={(date) => update({ date })()} small auto />
                </label>
              </Tools>
            )}
          </Footer>
        </>
      )}
      {!open && (sheet || editable) && (
        <Footer>
          {sheet && <Button $small $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, sheet.id)}><Icon of={FileText} size={16} /> Blatt {sheet.code} öffnen</Button>}
          {editable && <Tools><Button $small $variant="quiet" onClick={update({ status: "open" })}><Icon of={RotateCcw} size={16} /> Wieder öffnen</Button></Tools>}
        </Footer>
      )}
      {error && <Muted $small role="alert"><Icon of={TriangleAlert} size={14} /> {error}</Muted>}
    </Card>
  );
}
