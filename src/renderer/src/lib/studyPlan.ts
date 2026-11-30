// studyPlan.ts – Ibis spreads exams and homework over the next 7 days.
//
// Rules (study trick "spread it out instead of cramming"):
//  • Homework: on the day before it is due.
//  • Exams: practise 7, 5 and 3 days before, a practice test 2 days before, a short review the day before.
//  • Free days stay free, and each day has at most `maxMinutes` minutes.
//  • If something does not fit on its wanted day, Ibis looks earlier first, then later (but before the deadline).
//  • Where there is still room: 10 minutes of flashcards (short and often).

import { addDays, daysBetween, toDate } from "../../../shared/dates.ts";
import type { Appointment, SubjectId } from "../../../shared/types.ts";

export type PlanItem = { subject: SubjectId; text: string; minutes: number; kind: "homework" | "exam" | "practiceTest" | "flashcards"; appointment?: string };
export type PlanDay = { date: string; items: PlanItem[]; minutes: number };
type PlanInput = { start: string; maxMinutes: number; freeDays: number[]; appointments: Appointment[]; flashcardSubject?: SubjectId };

export function makeStudyPlan({ start, maxMinutes, freeDays, appointments, flashcardSubject }: PlanInput): PlanDay[] {
  const days: PlanDay[] = Array.from({ length: 7 }, (_, i) => ({ date: addDays(start, i), items: [], minutes: 0 }));
  const isFree = (day: PlanDay) => freeDays.includes(toDate(day.date).getDay());
  const fits = (i: number, item: PlanItem) => !isFree(days[i]) && days[i].minutes + item.minutes <= maxMinutes;

  function schedule(wantedDate: string, item: PlanItem, deadline: string): boolean {
    const wanted = days.findIndex((d) => d.date === wantedDate);
    const due = days.findIndex((d) => d.date === deadline);
    const last = due < 0 ? 6 : due - 1;
    if (wanted < 0 || last < 0) return false;
    const order = [wanted];
    for (let i = wanted - 1; i >= 0; i--) order.push(i);
    for (let i = wanted + 1; i <= last; i++) order.push(i);
    const i = order.find((k) => k <= last && fits(k, item));
    if (i === undefined) return false;
    days[i].items.push(item);
    days[i].minutes += item.minutes;
    return true;
  }

  const sorted = appointments.slice().sort((a, b) => a.date.localeCompare(b.date));
  for (const a of sorted.filter((a) => a.type === "homework"))
    schedule(addDays(a.date, -1), { subject: a.subject, text: a.title, minutes: Number(a.minutes) || 15, kind: "homework", appointment: a.id }, a.date);

  for (const a of sorted.filter((a) => a.type === "exam")) {
    const daysLeft = daysBetween(start, a.date);
    if (daysLeft < 1 || daysLeft > 30) continue;
    const allSteps: [number, string, number][] = [[7, "Üben für die Prüfung", 15], [5, "Üben für die Prüfung", 15], [3, "Üben für die Prüfung", 15], [2, "Probeprüfung", 15], [1, "Kurz wiederholen", 10]];
    const steps = allSteps.filter(([before]) => before <= daysLeft);
    for (const [before, text, minutes] of steps)
      schedule(addDays(a.date, -before), { subject: a.subject, text, minutes, kind: text === "Probeprüfung" ? "practiceTest" : "exam", appointment: a.id }, a.date);
  }

  if (flashcardSubject)
    for (const day of days)
      if (!isFree(day) && day.minutes + 10 <= maxMinutes) {
        day.items.push({ subject: flashcardSubject, text: "Lernkartei", minutes: 10, kind: "flashcards" });
        day.minutes += 10;
      }
  return days;
}
