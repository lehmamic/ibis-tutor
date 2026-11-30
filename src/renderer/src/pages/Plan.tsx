// Plan.tsx – «Lernplan»: your learning goals (exams and topics), the steps to each goal, homework,
// worksheets and your free days. Ibis plans with you; you can change everything by hand, too.
import { useState } from "react";
import { failed, type Appointment, type Goal } from "../../../shared/types.ts";
import { ibis, useHashRoute, useKid } from "../store.tsx";
import { StepCard } from "../components/StepCard.tsx";
import { ReturnButton } from "../components/ReturnButton.tsx";
import { Bar, Button, Dot, Field, FieldGroup, Grid, Muted, Pill, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { Columns, DateBadge, GoalCardBox, ListRow, Timeline } from "./pages.styled.tsx";
import { MONTHS, WEEKDAYS, addDays, daysBetween, inDays, pretty, toDate, today } from "../../../shared/dates.ts";

export function Plan() {
  const { profile, goals, plan, appointments } = useKid();
  const [, focus] = useHashRoute(); // #plan/<step or goal id>: Ibis points at something
  const active = goals.filter((g) => g.status === "active").sort((a, b) => (a.targetDate || "9").localeCompare(b.targetDate || "9"));
  const finished = goals.filter((g) => g.status !== "active");
  const homework = appointments.filter((a) => a.type === "homework" && a.date >= today()).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Stack>
      <Spread>
        <h1>Lernplan</h1>
        <Muted $small>Lieber oft und kurz als einmal lang. Höchstens {profile.maxMinutes} Min. pro Tag.</Muted>
      </Spread>
      <Columns>
        <Stack>
          {!active.length && <Sheet><Muted>Noch kein Lernziel. Trag rechts eine Prüfung oder ein Thema ein, oder sag es Ibis.</Muted></Sheet>}
          {active.map((g) => <GoalCard key={g.id} goal={g} withSteps focus={focus} />)}
          {plan.some((s) => !s.goalId && s.status === "open") && (
            <Stack $gap="12px">
              <h2>Hausaufgaben</h2>
              {plan.filter((s) => !s.goalId && s.status === "open").map((s) => <StepCard key={s.id} step={s} showDate editable focus={focus === s.id} />)}
            </Stack>
          )}
          {finished.length > 0 && (
            <details>
              <summary>Abgeschlossene Ziele ({finished.length})</summary>
              <Stack $gap="12px">{finished.map((g) => <GoalCard key={g.id} goal={g} />)}</Stack>
            </details>
          )}
        </Stack>
        <Stack>
          <NewGoal />
          <Sheet>
            <h2>Hausaufgabe eintragen</h2>
            <NewHomework />
            {homework.map((a) => <AppointmentRow key={a.id} a={a} />)}
          </Sheet>
          <FreeDays />
        </Stack>
      </Columns>
    </Stack>
  );
}

// ---------- One goal ----------
export function GoalCard({ goal, withSteps = false, focus }: { goal: Goal; withSteps?: boolean; focus?: string }) {
  const { subjects, plan, worksheets } = useKid();
  const [showDone, setShowDone] = useState(false);
  const subject = subjects.find((s) => s.id === goal.subject);
  const steps = plan.filter((s) => s.goalId === goal.id).sort((a, b) => a.date.localeCompare(b.date));
  const counted = steps.filter((s) => s.status !== "skipped");
  const done = counted.filter((s) => s.status === "done").length;
  const sheets = worksheets.filter((w) => w.goalId === goal.id);
  const shown = steps.filter((s) => showDone || s.status === "open");

  return (
    <GoalCardBox $color={subject?.color || "var(--line)"} data-focus={goal.id}>
      <Spread>
        <div>
          <h2>{goal.kind === "exam" ? "📝 " : "🎯 "}{goal.title}</h2>
          <Muted $small>{subject && <><Dot $color={subject.color} />{subject.name} · </>}{goal.targetDate ? `${pretty(goal.targetDate)} (${inDays(daysBetween(today(), goal.targetDate))})` : "ohne Termin"}</Muted>
        </div>
        <Pill $tone={goal.status === "active" ? (done === counted.length && counted.length ? "good" : undefined) : "past"}>{done} von {counted.length} Schritten</Pill>
      </Spread>
      <Bar percent={counted.length ? (100 * done) / counted.length : 0} color={subject?.color} />
      {goal.topics.length > 0 && <Muted $small>Themen: {goal.topics.join(", ")}</Muted>}
      {withSteps && (
        <>
          <Timeline aria-label={"Schritte für " + goal.title}>
            {shown.map((s) => <li key={s.id}><StepCard step={s} showDate editable focus={focus === s.id} /></li>)}
            {!shown.length && <li><Muted>Alle Schritte erledigt. 🎉</Muted></li>}
          </Timeline>
          {steps.some((s) => s.status !== "open") && <div><Button $small $variant="quiet" onClick={() => setShowDone(!showDone)}>{showDone ? "Erledigte ausblenden" : "Erledigte zeigen"}</Button></div>}
          {sheets.length > 0 && (
            <Stack $gap="6px">
              <h3>Arbeitsblätter</h3>
              {sheets.map((w) => <WorksheetRow key={w.id} id={w.id} />)}
            </Stack>
          )}
        </>
      )}
    </GoalCardBox>
  );
}

function WorksheetRow({ id }: { id: string }) {
  const { profile, worksheets } = useKid();
  const w = worksheets.find((x) => x.id === id)!;
  const right = w.check?.filter((i) => i.correct).length ?? 0;
  const unsure = w.check?.filter((i) => i.correct === null).length ?? 0;
  return (
    <ListRow $columns="1fr auto" data-focus={w.id}>
      <div>
        <b>{w.test ? "📝 " : "📄 "}{w.title}</b>
        <Muted $small>Blatt {w.code} · {new Date(w.created).toLocaleDateString("de-CH")}
          {w.status === "checked" ? ` · ${right} von ${w.tasks.length - unsure} richtig${unsure ? `, ${unsure} unklar` : ""}` : w.status === "returned" ? " · Ibis prüft …" : ""}</Muted>
      </div>
      <Row>
        <Button $small $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, w.id)}>Öffnen</Button>
        {w.status === "created" && <ReturnButton sheetId={w.id} />}
      </Row>
    </ListRow>
  );
}

// ---------- New goal (exam or topic) ----------
function NewGoal() {
  const { profile, subjects, reload } = useKid();
  const [kind, setKind] = useState<"exam" | "topic">("exam");
  const [subject, setSubject] = useState(subjects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(addDays(today(), 7));
  const [topics, setTopics] = useState("");
  const [error, setError] = useState("");
  return (
    <Sheet>
      <h2>Neues Lernziel</h2>
      <Muted $small>Ibis macht einen ersten Plan und fragt dich dann, ob ihr ihn zusammen anpasst.</Muted>
      <form onSubmit={async (e) => {
        e.preventDefault();
        const r = await ibis.addGoal(profile.id, { kind, subject, title: title.trim() || (kind === "exam" ? "Prüfung" : "Thema"), date: kind === "exam" || date ? date : undefined, topics: topics.split(",").map((t) => t.trim()).filter(Boolean) });
        if (failed(r)) return setError(r.error);
        setError(""); setTitle(""); setTopics("");
        reload();
      }}>
        <Stack $gap="10px">
          <Row role="radiogroup" aria-label="Art">
            <Button type="button" $small $variant={kind === "exam" ? undefined : "ghost"} aria-pressed={kind === "exam"} onClick={() => setKind("exam")}>📝 Prüfung</Button>
            <Button type="button" $small $variant={kind === "topic" ? undefined : "ghost"} aria-pressed={kind === "topic"} onClick={() => setKind("topic")}>🎯 Thema üben</Button>
          </Row>
          <Grid $min="160px">
            <Field>Fach<select value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field>{kind === "exam" ? "Datum der Prüfung" : "Fertig bis (freiwillig)"}<input type="date" required={kind === "exam"} min={addDays(today(), 1)} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </Grid>
          <Field>{kind === "exam" ? "Was kommt dran?" : "Was willst du üben?"}<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "exam" ? "z.B. Test Unité 2" : "z.B. Dezimalzahlen"} /></Field>
          <Field>Themen (mit Komma getrennt)<input value={topics} onChange={(e) => setTopics(e.target.value)} placeholder="z.B. Stellenwerte, Runden" /></Field>
          <div><Button type="submit" disabled={!subject}>Eintragen</Button></div>
          {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
        </Stack>
      </form>
    </Sheet>
  );
}

function NewHomework() {
  const { profile, subjects, reload } = useKid();
  const [subject, setSubject] = useState(subjects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(addDays(today(), 2));
  const [error, setError] = useState("");
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const r = await ibis.addAppointment(profile.id, { type: "homework", subject, title: title.trim() || "Hausaufgabe", date, minutes: 15 });
      if (failed(r)) return setError(r.error);
      setError(""); setTitle("");
      reload();
    }}>
      <Grid $min="140px">
        <Field>Fach<select value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field>Abgabe<input type="date" required min={addDays(today(), 1)} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field style={{ gridColumn: "1 / -1" }}>Was?<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z.B. S. 31, Nr. 1–4" /></Field>
        <div><Button type="submit" $small disabled={!subject}>Eintragen</Button></div>
        {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
      </Grid>
    </form>
  );
}

export function AppointmentRow({ a }: { a: Appointment }) {
  const { profile, subjects, reload } = useKid();
  const d = toDate(a.date);
  const subject = subjects.find((s) => s.id === a.subject);
  return (
    <ListRow $columns="52px 1fr auto">
      <DateBadge><b>{d.getDate()}</b><span>{MONTHS[d.getMonth()]}</span></DateBadge>
      <div><h3>{subject && <Dot $color={subject.color} />}{a.title}</h3><Muted $small>{subject?.name} · {pretty(a.date)}</Muted></div>
      <Button $small $variant="quiet" aria-label={"Löschen: " + a.title} onClick={async () => { await ibis.deleteAppointment(profile.id, a.id); reload(); }}>✕</Button>
    </ListRow>
  );
}

function FreeDays() {
  const { profile, setProfile } = useKid();
  async function toggle(day: number) {
    const freeDays = profile.freeDays.includes(day) ? profile.freeDays.filter((d) => d !== day) : [...profile.freeDays, day];
    const updated = await ibis.updateKid(profile.id, { freeDays });
    if (!failed(updated)) setProfile(updated);
  }
  return (
    <Sheet>
      <FieldGroup>
        <h2>Freie Tage</h2>
        <Muted $small>An diesen Tagen plant Ibis nichts. Die Minuten pro Tag stellen deine Eltern ein.</Muted>
        <Row>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <Button key={d} $small $variant={profile.freeDays.includes(d) ? undefined : "ghost"} aria-pressed={profile.freeDays.includes(d)} onClick={() => toggle(d)}>{WEEKDAYS[d]}</Button>
          ))}
        </Row>
      </FieldGroup>
    </Sheet>
  );
}
