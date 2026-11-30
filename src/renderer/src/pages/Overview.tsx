// Overview.tsx – The start page: what is due today, next appointments, the week and how far you are.
import { useMemo, useState } from "react";
import { useKid, goTo } from "../store.tsx";
import { startTutor } from "./Tutor.tsx";
import { Ibis } from "../components/Pictures.tsx";
import { Bar, Button, Dot, Eyebrow, Grid, Muted, Notice, Pill, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { DateBadge, Hello, ListRow, LoadChart, LoadColumn, LoadStack, Stat, Stats } from "./pages.styled.tsx";
import { MONTHS, WEEKDAYS, daysBetween, inDays, pretty, toDate, today } from "../../../shared/dates.ts";
import { makeStudyPlan } from "../lib/studyPlan.ts";
import { levelFromStars } from "../../../shared/progress.ts";
import type { Appointment } from "../../../shared/types.ts";

export function Overview() {
  const { profile, subjects, appointments, words, tasks, inbox } = useKid();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || "var(--muted)";
  const name = (id: string) => subjects.find((s) => s.id === id)?.name || id;

  const plan = useMemo(() => makeStudyPlan({
    start: today(), maxMinutes: profile.maxMinutes, freeDays: profile.freeDays, appointments,
    flashcardSubject: words[0]?.subject,
  }), [profile, appointments, words]);
  const todayPlan = plan[0];
  const { level, rest } = levelFromStars(profile.stars);
  const next = appointments.filter((a) => daysBetween(today(), a.date) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  const waiting = inbox.filter((j) => j.status === "waiting").length;
  const isEmpty = !words.length && !tasks.length;

  return (
    <Stack>
      <Sheet>
        <Hello>
          <Ibis size={70} />
          <div>
            <Eyebrow>{pretty(today())}</Eyebrow>
            <h1>Salut {profile.nickname}!</h1>
            <Muted>{todayPlan.items.length ? `Heute sind ${todayPlan.minutes} Minuten geplant. Du schaffst das!` : "Heute ist nichts geplant."}</Muted>
            {!isEmpty && <Button $small style={{ marginTop: 8 }} onClick={() => startTutor(profile.id)}>🦉 Mit Ibis lernen</Button>}
          </div>
          <Stats>
            <Stat><b>🔥 {profile.streak}</b><span>Tage am Stück</span></Stat>
            <Stat><b>Stufe {level}</b><span>{rest}/400 Sterne ⭐</span></Stat>
            <Stat><b>{profile.badges.length}</b><span>Abzeichen</span></Stat>
          </Stats>
        </Hello>
      </Sheet>

      {isEmpty && (
        <Notice $tone="warm">
          👋 Noch keine Übungen da. Lade ein Foto aus deinem Heft hoch (zum Beispiel eine Wörterliste). Ibis macht daraus Übungen.{" "}
          <a href="#material">Material hochladen</a>
        </Notice>
      )}
      {waiting > 0 && <Notice>📬 Claude hat {waiting} Ergebnis(se) vorbereitet. Papa oder Mama muss sie noch freigeben. <a href="#material">Ansehen</a></Notice>}

      <Grid>
        <Sheet>
          <Spread><h2>Heute dran</h2><a href="#plan">Ganzer Plan →</a></Spread>
          {!todayPlan.items.length && <Muted>Nichts geplant. Trag deine Prüfungen und Hausaufgaben unter «Termine» ein.</Muted>}
          {todayPlan.items.map((item, i) => {
            const key = todayPlan.date + ":" + i;
            return (
              <ListRow key={key} data-done={!!done[key]}>
                <input type="checkbox" checked={!!done[key]} aria-label={"Erledigt: " + item.text} onChange={(e) => setDone({ ...done, [key]: e.target.checked })} />
                <div>
                  <h3><Dot $color={color(item.subject)} />{item.text}</h3>
                  <Muted $small>{name(item.subject)} · {item.minutes} Min.</Muted>
                </div>
                {item.kind !== "homework" && <Button $small onClick={async () => { if (await startTutor(profile.id, item.subject)) goTo("practice/" + item.subject); }}>Los</Button>}
              </ListRow>
            );
          })}
        </Sheet>

        <Sheet>
          <Spread><h2>Nächste Termine</h2><a href="#appointments">Alle →</a></Spread>
          {!next.length && <Muted>Keine Termine.</Muted>}
          {next.map((a) => <AppointmentRow key={a.id} a={a} color={color(a.subject)} subject={name(a.subject)} />)}
        </Sheet>
      </Grid>

      <Grid>
        <Sheet>
          <h2>Meine Woche</h2>
          <Muted $small>Höchstens {profile.maxMinutes} Minuten pro Tag. So wird es nicht zu viel.</Muted>
          <LoadChart role="img" aria-label="Lernminuten pro Tag diese Woche">
            {plan.map((d, i) => (
              <LoadColumn key={d.date} $today={i === 0}>
                <small>{d.minutes ? d.minutes + "′" : ""}</small>
                <LoadStack style={{ height: Math.round((100 * d.minutes) / 60) + "%" }}>
                  {d.items.map((it, k) => <i key={k} style={{ background: color(it.subject), height: Math.round((100 * it.minutes) / Math.max(d.minutes, 1)) + "%" }} />)}
                </LoadStack>
                <small>{WEEKDAYS[toDate(d.date).getDay()]}</small>
              </LoadColumn>
            ))}
          </LoadChart>
        </Sheet>

        <Sheet>
          <Spread><h2>Mein Stand</h2><a href="#subjects">Fächer →</a></Spread>
          {subjects.map((s) => (
            <Stack key={s.id} $gap="4px">
              <Spread><span><Dot $color={s.color} />{s.name}</span><Muted $small>Stufe {s.level} von 5</Muted></Spread>
              <Bar percent={s.level * 20} color={s.color} />
            </Stack>
          ))}
        </Sheet>
      </Grid>
    </Stack>
  );
}

export function AppointmentRow({ a, color, subject, onDelete }: { a: Appointment; color: string; subject: string; onDelete?: () => void }) {
  const d = toDate(a.date), n = daysBetween(today(), a.date);
  return (
    <ListRow $columns={onDelete ? "52px 1fr auto auto" : "52px 1fr auto"}>
      <DateBadge><b>{d.getDate()}</b><span>{MONTHS[d.getMonth()]}</span></DateBadge>
      <div><h3><Dot $color={color} />{a.title}</h3><Muted $small>{subject} · {pretty(a.date)}</Muted></div>
      <Pill $tone={a.type === "exam" ? "warn" : undefined}>{a.type === "exam" ? inDays(n) : "Hausaufgabe"}</Pill>
      {onDelete && <Button $small $variant="quiet" aria-label={"Löschen: " + a.title} onClick={onDelete}>✕</Button>}
    </ListRow>
  );
}
