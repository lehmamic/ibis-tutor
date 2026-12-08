// goals.ts – Learning goals and the study plan, saved in goals.json and plan.json.
//
// Who changes the plan:
//  • the kid, by hand (add an exam, tick off a step, move it),
//  • Ibis, through its tools (plan_goal …),
//  • the app itself (a practice session ticks off its step).
// The goal use cases live in application/goals and run through the mediator (ADR-002); the functions here only
// send their command with the actor, for the callers that are not moved yet. What is left here moves later
// (CA 6+). It uses the plan lock, the same lock the UnitOfWork takes, so old and new code never write at once.

import { locked as lockedKey, planLock, readKidFile, writeKidFile } from "./storage.ts";
import { pushEvent, newId } from "./learning.ts";
import { KidError } from "./errors.ts";
import { fallbackSteps, homeworkStep } from "../shared/plan.ts";
import { today } from "../shared/dates.ts";
import { canonicalTopic, goalLevels, liveScope } from "../shared/topics.ts";
import type { Appointment, DayTimes, Goal, PlanStep, TopicLevel } from "../shared/types.ts";
import type { Actor } from "./application/abstractions/ICurrentActor.ts";
import { mediatorFor } from "./presentation/compositionRoot.ts";
import { AddGoalCommand } from "./application/goals/commands/AddGoal.ts";
import { UpdateGoalCommand } from "./application/goals/commands/UpdateGoal.ts";
import { RemoveGoalCommand } from "./application/goals/commands/RemoveGoal.ts";
import { PlanGoalCommand } from "./application/goals/commands/PlanGoal.ts";
import { UpdatePlanStepCommand } from "./application/goals/commands/UpdatePlanStep.ts";
import { AddAppointmentCommand } from "./application/goals/commands/AddAppointment.ts";
import { DeleteAppointmentCommand } from "./application/goals/commands/DeleteAppointment.ts";
import { GetPlanQuery, type PlanOverview } from "./application/goals/queries/GetPlan.ts";
import { JsonPlanSettings } from "./infrastructure/catalogs/JsonPlanSettings.ts";

export type { Actor };
export type NewStep = { date: string; minutes: number; kind: PlanStep["kind"]; title: string; focus?: string[]; topicId?: string };

// One change at a time per kid: goals, plan, appointments and days belong to the plan lock (see storage.ts).
const locked = <T>(kidId: string, work: () => Promise<T>): Promise<T> => lockedKey(planLock(kidId), work);
const planSettings = new JsonPlanSettings();
const rules = async (kidId: string) => ({ today: today(), ...(await planSettings.read(kidId)) });
const tell = (kidId: string, by: Actor, what: string) => (by === "ibis" ? Promise.resolve() : pushEvent(kidId, what));

// ---------- Goals and steps (through the mediator) ----------
export const addGoal = (kidId: string, input: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[] }, by: Actor): Promise<{ goal: Goal; steps: PlanStep[] }> =>
  mediatorFor(by).send(AddGoalCommand, { ...input, kidId });

export const updateGoal = (kidId: string, goalId: string, change: { title?: string; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[]; subject?: string }, by: Actor): Promise<Goal> =>
  mediatorFor(by).send(UpdateGoalCommand, { ...change, kidId, goalId });

export const dropGoal = (kidId: string, goalId: string, by: Actor): Promise<void> => mediatorFor(by).send(RemoveGoalCommand, { kidId, goalId });

// Ibis writes the plan of one goal from today on. Done and skipped steps stay.
export const planGoal = (kidId: string, goalId: string, steps: NewStep[]): Promise<PlanStep[]> => mediatorFor("ibis").send(PlanGoalCommand, { kidId, goalId, steps });

export const updateStep = (kidId: string, stepId: string, change: { status?: PlanStep["status"]; date?: string; result?: PlanStep["result"]; medium?: "paper" | "screen" }, by: Actor): Promise<PlanStep> =>
  mediatorFor(by).send(UpdatePlanStepCommand, { ...change, kidId, stepId });

export const addAppointment = (kidId: string, input: { type: "exam" | "homework"; subject: string; title: string; date: string; minutes?: number }): Promise<Appointment> =>
  mediatorFor("kid").send(AddAppointmentCommand, { ...input, kidId });

export const deleteAppointment = (kidId: string, appointmentId: string): Promise<void> => mediatorFor("kid").send(DeleteAppointmentCommand, { kidId, appointmentId });

// For Ibis: a short overview (get_overview).
export const goalsOverview = (kidId: string): Promise<PlanOverview> => mediatorFor("app").send(GetPlanQuery, { kidId });

// A topic was merged into another one (topics.ts, mergeTopic): goals and plan steps take the id of the topic
// it went into, like words and tasks do. Runs while the merge holds the content lock; lock order is always
// content, then plan (nothing here ever takes the content lock), so the two cannot wait for each other.
export function retagTopic(kidId: string, fromId: string, intoId: string): Promise<void> {
  return locked(kidId, () => retagTopicNow(kidId, fromId, intoId));
}
// The same, for a caller that holds the plan lock already (topics.ts, dropIfEmpty).
export async function retagTopicNow(kidId: string, fromId: string, intoId: string): Promise<void> {
  {
    const goals = await readKidFile(kidId, "goals.json", []);
    const onIt = goals.filter((g) => g.topicIds?.includes(fromId));
    for (const g of onIt) g.topicIds = [...new Set(g.topicIds!.map((id) => (id === fromId ? intoId : id)))];
    // topicLevels need no change here: their keys follow merges when read (shared/topics.ts, liveLevels)
    if (onIt.length) await writeKidFile(kidId, "goals.json", goals);
    const plan = await readKidFile(kidId, "plan.json", []);
    const steps = plan.filter((s) => s.topicId === fromId);
    for (const s of steps) s.topicId = intoId;
    if (steps.length) await writeKidFile(kidId, "plan.json", plan);
  }
}

// ---------- Time per day and how well the kid knows the topics (planning together) ----------
// The kid tells how many minutes it has on single days (0 = no time). Never more than the parents allow.
// Days in the past are dropped. Returns the days from today on.
export function setDayTimes(kidId: string, days: Record<string, unknown>, by: Actor): Promise<DayTimes> {
  return locked(kidId, async () => {
    const { maxMinutes, today: now } = await rules(kidId);
    const saved: DayTimes = await readKidFile(kidId, "days.json", {});
    for (const [date, value] of Object.entries(days || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < now) continue;
      const minutes = Math.round(Number(value));
      if (!Number.isFinite(minutes)) continue;
      saved[date] = Math.max(0, Math.min(maxMinutes, minutes));
    }
    for (const date of Object.keys(saved)) if (date < now) delete saved[date]; // forget old days
    await writeKidFile(kidId, "days.json", saved);
    await tell(kidId, by, `Kid set its time per day: ${Object.entries(saved).map(([d, m]) => `${d} ${m} min`).join(", ")}.`);
    return saved;
  });
}

const LEVELS: TopicLevel[] = ["known", "unsure", "new"];

export function setTopicLevels(kidId: string, goalId: string, levels: Record<string, unknown>, by: Actor): Promise<Record<string, TopicLevel>> {
  return locked(kidId, async () => {
    const goals = await readKidFile(kidId, "goals.json", []);
    const goal = goals.find((g) => g.id === goalId);
    if (!goal || goal.status !== "active") throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");
    // Keys: the goal's live topic ids, as the form shows them (talk.ts, askTopics); a goal without them, its free
    // lines (older goals). Stored keys of merged topics are written under the topic they went into (liveLevels).
    const all = await readKidFile(kidId, "topics.json", []);
    const next: Record<string, TopicLevel> = goalLevels(all, goal); // stale keys (merged or no longer on the goal) go
    const keys = goal.topicIds?.length ? liveScope(all, goal.topicIds) : goal.topics;
    // An answer's key is resolved like every topic id that comes in: a form shown before a merge still counts.
    for (const [given, level] of Object.entries(levels || {})) {
      const topic = goal.topicIds?.length ? canonicalTopic(all, given)?.id ?? given : given;
      if (keys.includes(topic) && LEVELS.includes(level as TopicLevel)) next[topic] = level as TopicLevel;
    }
    goal.topicLevels = next;
    await writeKidFile(kidId, "goals.json", goals);
    const name = (key: string) => { const t = canonicalTopic(all, key); return t ? `${t.name} (${t.id})` : key; };
    await tell(kidId, by, `Kid rated the topics of "${goal.title}": ${Object.entries(next).map(([t, l]) => `${name(t)}: ${l}`).join("; ")}.`);
    return next;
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
