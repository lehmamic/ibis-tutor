// Appointments.tsx – Enter exams and homework. They go into the study plan automatically.
import { useState } from "react";
import type { AppointmentType } from "../../../shared/types.ts";
import { useKid } from "../store.tsx";
import { Button, Field, Grid, Muted, Sheet, Stack } from "../components/ui.styled.tsx";
import { AppointmentRow } from "./Overview.tsx";
import { addDays, today } from "../../../shared/dates.ts";

export function Appointments() {
  const { subjects, appointments, saveAppointments } = useKid();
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
        <form onSubmit={(e) => {
          e.preventDefault();
          saveAppointments([...appointments, { id: Date.now().toString(36), type, subject, title: title.trim() || "Ohne Titel", date, minutes: type === "exam" ? undefined : 15 }]);
          setTitle("");
        }}>
          <Grid $min="180px">
            <Field>Fach<select value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field>Art<select value={type} onChange={(e) => setType(e.target.value as AppointmentType)}><option value="exam">Prüfung</option><option value="homework">Hausaufgabe</option></select></Field>
            <Field>Datum<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field style={{ gridColumn: "1 / -1" }}>Was kommt dran?<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z.B. Test Kapitel 3, S. 74–90" /></Field>
            <div><Button type="submit" disabled={!subject}>Eintragen</Button></div>
          </Grid>
        </form>
      </Sheet>
      <Sheet>
        <h2>Prüfungen und Hausaufgaben</h2>
        {!sorted.length && <Muted>Noch keine Termine.</Muted>}
        {sorted.map((a) => (
          <AppointmentRow key={a.id} a={a} color={find(a.subject)?.color || "var(--muted)"} subject={find(a.subject)?.name || a.subject}
            onDelete={() => saveAppointments(appointments.filter((x) => x.id !== a.id))} />
        ))}
      </Sheet>
    </Stack>
  );
}
