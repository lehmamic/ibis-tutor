// Plan.tsx – The study plan for the next 7 days. Change the daily limit or the free days, and the plan changes at once.
import { useMemo } from "react";
import { failed } from "../../../shared/types.ts";
import { ibis, useKid } from "../store.tsx";
import { Button, ButtonLabel, Field, FieldGroup, Grid, Muted, Pill, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { Day, Slot, Week } from "./pages.styled.tsx";
import { WEEKDAYS, toDate, today } from "../../../shared/dates.ts";
import { daySummary } from "../../../shared/plan.ts";

export function Plan() {
  const { profile, setProfile, subjects, appointments, plan } = useKid();
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || "var(--muted)";
  const name = (id: string) => subjects.find((s) => s.id === id)?.name || id;
  const days = useMemo(() => daySummary(plan, today(), 7), [plan]);

  async function toggleFreeDay(day: number) {
    const freeDays = profile.freeDays.includes(day) ? profile.freeDays.filter((d) => d !== day) : [...profile.freeDays, day];
    const updated = await ibis.updateKid(profile.id, { freeDays });
    if (!failed(updated)) setProfile(updated);
  }

  return (
    <Stack>
      <Sheet>
        <h1>Lernplan</h1>
        <Muted $small>Ibis verteilt Prüfungen und Hausaufgaben auf die Woche: lieber oft und kurz als einmal lang (Lerntrick «Verteilen»).</Muted>
        <Grid $min="260px">
          <FieldGroup>
            <span>Höchstens pro Tag: {profile.maxMinutes} Min.</span>
            <Muted $small>Das stellen deine Eltern im Eltern-Bereich ein.</Muted>
          </FieldGroup>
          <FieldGroup>
            <span>Freie Tage</span>
            <Row>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <Button key={d} $small $variant={profile.freeDays.includes(d) ? undefined : "ghost"} aria-pressed={profile.freeDays.includes(d)} onClick={() => toggleFreeDay(d)}>
                  {WEEKDAYS[d]}
                </Button>
              ))}
            </Row>
          </FieldGroup>
        </Grid>
      </Sheet>
      <Week>
        {days.map((d, i) => {
          const free = profile.freeDays.includes(toDate(d.date).getDay());
          return (
            <Day key={d.date} $today={i === 0} $free={free}>
              <h3>{WEEKDAYS[toDate(d.date).getDay()]} {toDate(d.date).getDate()}.</h3>
              <Muted $small>{free ? "frei" : d.minutes + " Min."}</Muted>
              {d.steps.map((it, k) => (
                <Slot key={k} $color={color(it.subject)} $exam={it.kind === "practiceTest"}>
                  <b>{it.status === "done" ? "✓ " : ""}{it.title}</b>{name(it.subject)} · {it.minutes}′
                </Slot>
              ))}
              {appointments.filter((a) => a.date === d.date).map((a) => (
                <Pill key={a.id} $tone={a.type === "exam" ? "warn" : undefined}>{a.type === "exam" ? "📝 " : "📎 "}{name(a.subject)}</Pill>
              ))}
            </Day>
          );
        })}
      </Week>
    </Stack>
  );
}
