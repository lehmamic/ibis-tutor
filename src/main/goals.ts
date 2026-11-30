// goals.ts – Learning goals and the study plan, saved in goals.json and plan.json.
//
// Who changes the plan:
//  • the kid, by hand (add an exam, tick off a step, move it),
//  • Ibis, through its tools (plan_goal …),
//  • the app itself (a practice session ticks off its step).
// Every change goes through the functions here. Plans are checked with the rules in shared/plan.ts.
// Changes by the kid become "events", so Ibis hears about them (see learning.ts).

import { readKidFile, writeKidFile } from "./storage.ts";
import { newId, pushEvent } from "./learning.ts";
import { fallbackSteps, homeworkStep, validatePlan } from "../shared/plan.ts";
import { addDays, today } from "../shared/dates.ts";
import type { Appointment, Goal, PlanStep, Profile, StepKind } from "../shared/types.ts";

export type Actor = "kid" | "ibis" | "app";
export type NewStep = { date: string; minutes: number; kind: StepKind; title: string; focus?: string[] };

const KINDS: StepKind[] = ["practice", "flashcards", "worksheet", "practiceTest", "review", "homework"];
const text = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

// One change at a time per kid: two changes at once would read the same old file and lose one.
const locks = new Map<string, Promise<unknown>>();
function locked<T>(kidId: string, work: () => Promise<T>): Promise<T> {
  const before = locks.get(kidId) ?? Promise.resolve();
  const run = before.then(work, work);
  locks.set(kidId, run.catch(() => {}));
  return run;
}

async function rules(kidId: string) {
  const p = await readKidFile(kidId, "profile.json", null as unknown as Profile);
  return { today: today(), maxMinutes: p?.maxMinutes || 30, freeDays: p?.freeDays || [] };
}

const tell = (kidId: string, by: Actor, what: string) => (by === "ibis" ? Promise.resolve() : pushEvent(kidId, what));

// ---------- Goals ----------
export function addGoal(kidId: string, input: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[] }, by: Actor): Promise<{ goal: Goal; steps: PlanStep[] }> {
  return locked(kidId, async () => {
    const subjects = await readKidFile(kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === input.subject)) throw new Error("Unknown subject: " + input.subject);
    const kind = input.kind === "exam" ? "exam" : "topic";
    const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : undefined;
    if (kind === "exam" && (!date || date <= today())) throw new Error("An exam needs a date in the future.");
    const title = text(input.title, 80) || (kind === "exam" ? "Prüfung" : "Thema");
    const goal: Goal = { id: newId("g"), title, subject: input.subject, kind, targetDate: date, topics: (input.topics || []).map((t) => text(t, 60)).filter(Boolean).slice(0, 10), status: "active", created: new Date().toISOString() };
    if (kind === "exam") {
      const appointments = await readKidFile(kidId, "appointments.json", []);
      let a = appointments.find((x) => x.type === "exam" && x.subject === goal.subject && x.date === date);
      if (!a) { a = { id: newId("a"), type: "exam", subject: goal.subject, title, date: date! }; appointments.push(a); await writeKidFile(kidId, "appointments.json", appointments); }
      goal.appointmentId = a.id;
    }
    const steps = await saveNewGoal(kidId, goal);
    await tell(kidId, by, `Kid added goal "${title}" (${goal.id})${date ? " for " + date : ""}. A first plan with ${steps.length} steps was made by the fixed rule.`);
    return { goal, steps };
  });
}

async function saveNewGoal(kidId: string, goal: Goal): Promise<PlanStep[]> {
  const goals = await readKidFile(kidId, "goals.json", []);
  goals.push(goal);
  await writeKidFile(kidId, "goals.json", goals);
  const plan = await readKidFile(kidId, "plan.json", []);
  const steps = fallbackSteps({ ...(await rules(kidId)), goal, otherSteps: plan }).map((s) => ({ ...s, id: newId("s") }));
  await writeKidFile(kidId, "plan.json", [...plan, ...steps]);
  return steps;
}

// Ibis writes the plan of one goal from today on. Done and skipped steps stay.
export function planGoal(kidId: string, goalId: string, steps: NewStep[]): Promise<PlanStep[]> {
  return locked(kidId, async () => {
    const goal = (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === goalId);
    if (!goal || goal.status !== "active") throw new Error("Unknown or finished goal: " + goalId);
    const r = await rules(kidId);
    const plan = await readKidFile(kidId, "plan.json", []);
    const keep = (s: PlanStep) => s.goalId !== goalId || s.status !== "open" || s.date < r.today;
    const fresh: PlanStep[] = steps.map((s) => ({
      id: newId("s"), goalId, subject: goal.subject, date: String(s.date), minutes: Math.round(Number(s.minutes)),
      kind: KINDS.includes(s.kind) ? s.kind : "practice", title: text(s.title, 80) || "Üben", focus: (s.focus || []).map((f) => text(f, 60)).filter(Boolean).slice(0, 5), status: "open",
    }));
    const others = plan.filter((s) => s.goalId !== goalId);
    const errors = validatePlan({ ...r, steps: fresh, otherSteps: others, deadline: goal.kind === "exam" ? goal.targetDate : undefined });
    if (errors.length) throw new Error(errors.join(" "));
    await writeKidFile(kidId, "plan.json", [...plan.filter(keep), ...fresh].sort((a, b) => a.date.localeCompare(b.date)));
    return fresh;
  });
}

export function updateStep(kidId: string, stepId: string, change: { status?: PlanStep["status"]; date?: string; result?: PlanStep["result"]; medium?: "paper" | "screen" }, by: Actor): Promise<PlanStep> {
  return locked(kidId, async () => {
    const plan = await readKidFile(kidId, "plan.json", []);
    const step = plan.find((s) => s.id === stepId);
    if (!step) throw new Error("Unknown step: " + stepId);
    if (change.date && change.date !== step.date) {
      const goal = step.goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === step.goalId) : undefined;
      const moved = { ...step, date: change.date };
      const errors = validatePlan({ ...(await rules(kidId)), steps: [moved], otherSteps: plan.filter((s) => s.id !== stepId), deadline: goal?.kind === "exam" ? goal.targetDate : undefined });
      if (errors.length) throw new Error(errors.join(" "));
      step.date = change.date;
    }
    if (change.status && ["open", "done", "skipped"].includes(change.status)) {
      step.status = change.status;
      if (change.status === "done") step.doneAt = new Date().toISOString(); else delete step.doneAt;
    }
    if (change.result) step.result = { right: Math.max(0, Number(change.result.right) || 0), total: Math.max(0, Number(change.result.total) || 0), sessionFile: change.result.sessionFile, worksheetId: change.result.worksheetId };
    if (change.medium === "paper" || change.medium === "screen") step.medium = change.medium;
    await writeKidFile(kidId, "plan.json", plan);
    const what = change.status === "done" ? "ticked off" : change.status === "skipped" ? "skipped" : change.date ? "moved to " + change.date : "changed";
    await tell(kidId, by, `Kid ${what} step "${step.title}" (${step.id}).`);
    await finishGoalIfDone(kidId, step.goalId);
    return step;
  });
}

// A goal whose exam is over, or whose steps are all done, is finished.
async function finishGoalIfDone(kidId: string, goalId?: string): Promise<void> {
  if (!goalId) return;
  const goals = await readKidFile(kidId, "goals.json", []);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal || goal.status !== "active") return;
  const steps = (await readKidFile(kidId, "plan.json", [])).filter((s) => s.goalId === goalId);
  if (goal.kind === "topic" && steps.length && steps.every((s) => s.status !== "open")) {
    goal.status = "done";
    await writeKidFile(kidId, "goals.json", goals);
  }
}

// ---------- Appointments (exams and homework entered by hand) ----------
export function addAppointment(kidId: string, input: { type: "exam" | "homework"; subject: string; title: string; date: string; minutes?: number }): Promise<Appointment> {
  if (input.type === "exam") return addGoal(kidId, { title: input.title, subject: input.subject, kind: "exam", date: input.date }, "kid").then(async ({ goal }) =>
    (await readKidFile(kidId, "appointments.json", [])).find((a) => a.id === goal.appointmentId)!);
  return locked(kidId, async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Invalid date");
    const a: Appointment = { id: newId("a"), type: "homework", subject: text(input.subject, 20), title: text(input.title, 80) || "Hausaufgabe", date: input.date, minutes: Math.min(60, Math.max(5, Number(input.minutes) || 15)) };
    const appointments = await readKidFile(kidId, "appointments.json", []);
    await writeKidFile(kidId, "appointments.json", [...appointments, a]);
    const plan = await readKidFile(kidId, "plan.json", []);
    await writeKidFile(kidId, "plan.json", [...plan, homeworkStep(a)]);
    await pushEvent(kidId, `Kid added homework "${a.title}" for ${a.date}.`);
    return a;
  });
}

export function deleteAppointment(kidId: string, appointmentId: string): Promise<void> {
  return locked(kidId, async () => {
    const appointments = await readKidFile(kidId, "appointments.json", []);
    const a = appointments.find((x) => x.id === appointmentId);
    if (!a) return;
    await writeKidFile(kidId, "appointments.json", appointments.filter((x) => x.id !== appointmentId));
    const goals = await readKidFile(kidId, "goals.json", []);
    const goalIds = goals.filter((g) => g.appointmentId === appointmentId).map((g) => g.id);
    for (const g of goals) if (goalIds.includes(g.id)) g.status = "dropped";
    await writeKidFile(kidId, "goals.json", goals);
    const plan = await readKidFile(kidId, "plan.json", []);
    await writeKidFile(kidId, "plan.json", plan.filter((s) => !(s.status === "open" && ((s.goalId && goalIds.includes(s.goalId)) || s.id === "hw-" + appointmentId))));
    await pushEvent(kidId, `Kid deleted the ${a.type === "exam" ? "exam" : "homework"} "${a.title}" on ${a.date}.`);
  });
}

// At start: every future exam gets a goal, every future homework a step. Safe to run again and again.
export function syncAppointments(kidId: string): Promise<number> {
  return locked(kidId, async () => {
    const now = today();
    const appointments = await readKidFile(kidId, "appointments.json", []);
    const goals = await readKidFile(kidId, "goals.json", []);
    let plan = await readKidFile(kidId, "plan.json", []);
    let made = 0;
    for (const a of appointments) {
      if (a.date <= now) continue;
      if (a.type === "exam" && !goals.some((g) => g.appointmentId === a.id)) {
        const goal: Goal = { id: newId("g"), title: a.title, subject: a.subject, kind: "exam", appointmentId: a.id, targetDate: a.date, topics: [], status: "active", created: new Date().toISOString() };
        goals.push(goal);
        plan = [...plan, ...fallbackSteps({ ...(await rules(kidId)), goal, otherSteps: plan }).map((s) => ({ ...s, id: newId("s") }))];
        await pushEvent(kidId, `There is an exam "${a.title}" on ${a.date}. A first plan was made by the fixed rule.`);
        made++;
      }
      if (a.type === "homework" && !plan.some((s) => s.id === "hw-" + a.id)) { plan = [...plan, homeworkStep(a)]; made++; }
    }
    // Exams that are over are finished goals (their open steps stay, but Ibis does not plan for them any more).
    let closed = 0;
    for (const g of goals) if (g.status === "active" && g.kind === "exam" && g.targetDate && g.targetDate < now) { g.status = "done"; closed++; }
    if (made || closed) { await writeKidFile(kidId, "goals.json", goals); await writeKidFile(kidId, "plan.json", plan); }
    return made;
  });
}

// ---------- For Ibis: a short overview ----------
export async function goalsOverview(kidId: string): Promise<object> {
  const now = today();
  const [goals, plan] = await Promise.all([readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", [])]);
  const soon = (s: PlanStep) => s.status === "open" && s.date >= now && s.date <= addDays(now, 7);
  const brief = (s: PlanStep) => ({ id: s.id, date: s.date, kind: s.kind, title: s.title, minutes: s.minutes, focus: s.focus, ...(s.medium ? { medium: s.medium } : {}) });
  return {
    goals: goals.filter((g) => g.status === "active").map((g) => {
      const steps = plan.filter((s) => s.goalId === g.id);
      return {
        id: g.id, title: g.title, subject: g.subject, kind: g.kind, date: g.targetDate, topics: g.topics,
        progress: { done: steps.filter((s) => s.status === "done").length, total: steps.filter((s) => s.status !== "skipped").length },
        lastResults: steps.filter((s) => s.result).slice(-3).map((s) => ({ title: s.title, right: s.result!.right, total: s.result!.total })),
        next: steps.filter(soon).map(brief),
        missed: steps.filter((s) => s.status === "open" && s.date < now).map(brief),
      };
    }),
    homework: plan.filter((s) => s.kind === "homework" && soon(s)).map(brief),
    today: plan.filter((s) => s.date === now && s.status === "open").map(brief),
  };
}
