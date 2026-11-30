// Appointments.tsx – Enter exams and homework. They go into the study plan automatically.
import { useState } from "react";
import type { AppointmentType } from "../../../shared/types.ts";
import { ibis, useKid } from "../store.tsx";
import { failed } from "../../../shared/types.ts";
import { Button, Field, Grid, Muted, Sheet, Stack } from "../components/ui.styled.tsx";
import { AppointmentRow } from "./Overview.tsx";
import { addDays, today } from "../../../shared/dates.ts";

export function Appointments() {
  const { profile, subjects, appointments, reload } = useKid();
  const [error, setError] = useState("");
  const [subject, setSubject] = useState(subjects[0]?.id ?? "");
  const [type, setType] = useState<AppointmentType>("exam");
  const [date, setDate] = useState(addDays(today(), 7));
  const [title, setTitle] = useState("");
  const sorted = appointments.slice().sort((a, b) => a.date.localeCompare(b.date));
  const find = (id: string) => subjects.find((s) => s.id === id);

  return (
    <Stack>
      <Sheet>
        <h1>Termine</h1>
        <form onSubmit={async (e) => {
          e.preventDefault();
          // An exam becomes a learning goal with a plan, homework a step in the plan. Ibis hears about it.
          const r = await ibis.addAppointment(profile.id, { type, subject, title: title.trim() || "Ohne Titel", date, minutes: type === "exam" ? undefined : 15 });
          if (failed(r)) return setError(r.error);
          setError("");
          setTitle("");
          reload();
        }}>
          <Grid $min="180px">
            <Field>Fach<select value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field>Art<select value={type} onChange={(e) => setType(e.target.value as AppointmentType)}><option value="exam">Prüfung</option><option value="homework">Hausaufgabe</option></select></Field>
            <Field>Datum<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field style={{ gridColumn: "1 / -1" }}>Was kommt dran?<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z.B. Test Kapitel 3, S. 74–90" /></Field>
            <div><Button type="submit" disabled={!subject}>Eintragen</Button></div>
            {error && <p role="alert" style={{ gridColumn: "1 / -1", color: "var(--bad)" }}>{error}</p>}
          </Grid>
        </form>
      </Sheet>
      <Sheet>
        <h2>Prüfungen und Hausaufgaben</h2>
        {!sorted.length && <Muted>Noch keine Termine.</Muted>}
        {sorted.map((a) => (
          <AppointmentRow key={a.id} a={a} color={find(a.subject)?.color || "var(--muted)"} subject={find(a.subject)?.name || a.subject}
            onDelete={async () => { await ibis.deleteAppointment(profile.id, a.id); reload(); }} />
        ))}
      </Sheet>
    </Stack>
  );
}
