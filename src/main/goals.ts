// goals.ts – Learning goals and the study plan, saved in goals.json and plan.json.
//
// Who changes the plan:
//  • the kid, by hand (add an exam, tick off a step, move it),
//  • Ibis, through its tools (plan_goal …),
//  • the app itself (a practice session ticks off its step).
// Every change goes through the functions here. Plans are checked with the rules in shared/plan.ts.
// Changes by the kid become "events", so Ibis hears about them (see learning.ts).

import { locked as lockedKey, planLock, practiceLock, readKidFile, writeKidFile } from "./storage.ts";
import { cleanTopicName, findOrMakeTopic } from "./topics.ts";
import { newId, pushEvent } from "./learning.ts";
import { KidError } from "./errors.ts";
import { fallbackSteps, homeworkStep, validatePlan } from "../shared/plan.ts";
import { addDays, today } from "../shared/dates.ts";
import { MAX_GOAL_TOPICS, canonicalTopic, goalLevels, liveScope, liveTopics, sameName } from "../shared/topics.ts";
import type { Appointment, DayTimes, Goal, PlanStep, Profile, StepKind, Topic, TopicLevel } from "../shared/types.ts";

export type Actor = "kid" | "ibis" | "app";
export type NewStep = { date: string; minutes: number; kind: StepKind; title: string; focus?: string[]; topicId?: string };

const KINDS: StepKind[] = ["practice", "flashcards", "worksheet", "practiceTest", "review", "homework"];
const text = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);
// What comes in an exam: one line each (e.g. "Seiten 74–90", "Wörter zur Familie").
export const TOPIC_LENGTH = 120, MAX_TOPICS = 15;
const cleanTopics = (list: unknown[]) => list.map((t) => text(t, TOPIC_LENGTH)).filter(Boolean).slice(0, MAX_TOPICS);

// The topics of a goal: live topics of its subject (a merged id leads to the one that took over).
const TOPIC_GONE = "Dieses Thema gibt es nicht mehr. Lade die Seite neu.";
// The live topics of a subject among these ids, without doubles. Ids of other subjects or of removed topics drop out.
const liveIds = (topics: Topic[], subject: string, ids: (string | undefined)[]): string[] =>
  [...new Set(ids.map((id) => canonicalTopic(topics, id)).filter((t): t is Topic => t?.subject === subject).map((t) => t.id))];
// The rule for a step's topic: it is one of its goal's topics (a merged id leads to the one that took over).
// A goal without topics has steps without topics: they practise the whole subject. Every writer of steps uses this.
// Both sides follow merges, so a goal that still holds an old id (a merge stopped halfway) keeps working.
const stepTopicOf = (topics: Topic[], goal: Goal, id: string | undefined): string | undefined => {
  const t = canonicalTopic(topics, id);
  return t && (goal.topicIds ?? []).some((g) => canonicalTopic(topics, g)?.id === t.id) ? t.id : undefined;
};
// An open step belongs to its goal as it is now: the goal's subject, and a topic only if the goal still has it
// (else the goal's topics are practised). The one rule for every way a step is open: the goal changes, or a done or
// skipped step is opened again. Done steps stay as they were done (history).
const alignStep = (topics: Topic[], goal: Goal, step: PlanStep): void => {
  step.subject = goal.subject;
  const topicId = stepTopicOf(topics, goal, step.topicId);
  if (topicId) step.topicId = topicId; else delete step.topicId;
};
async function goalTopics(kidId: string, subject: string, ids: unknown[], by: Actor): Promise<string[]> {
  const topics = await readKidFile(kidId, "topics.json", []);
  const found = ids.map((id) => canonicalTopic(topics, typeof id === "string" ? id : undefined));
  const bad = ids.filter((_, i) => !found[i] || found[i]!.subject !== subject);
  if (bad.length && by === "ibis") throw new Error(`Unknown topic ${bad.map(String).join(", ")} for subject ${subject}. Use topic ids of this subject from get_overview.`);
  if (bad.length) throw new KidError(TOPIC_GONE);
  return [...new Set(found.map((t) => t!.id))].slice(0, MAX_GOAL_TOPICS);
}

// One change at a time per kid: goals, plan, appointments and days belong to the plan lock (see storage.ts).
const locked = <T>(kidId: string, work: () => Promise<T>): Promise<T> => lockedKey(planLock(kidId), work);

// The kid may name new topics in the goal form (newTopics). They are made only when the goal is saved, so a form
// closed without saving leaves no empty topic. Making a topic needs the content lock, and the lock order is always
// content, then plan: so a change with new topics takes both, in that order.
const cleanNames = (names: unknown[] | undefined) => (names ?? []).map((n) => cleanTopicName(n))
  .filter((n, i, all) => n && all.findIndex((m) => sameName(m, n)) === i).slice(0, MAX_GOAL_TOPICS); // the first spelling wins
const lockedWith = <T>(kidId: string, names: string[], work: () => Promise<T>): Promise<T> =>
  names.length ? lockedKey(practiceLock(kidId), () => locked(kidId, work)) : locked(kidId, work);
// The topics of a goal from the form: the picked ids and the typed names. A name of a topic the subject has
// already counts as that topic, so the limit is checked on what the goal really gets. Only then are the names
// that are really new made (owned by the kid). Callers hold the content lock when there are names.
// Order of writing: the topics first, after every check, and only then the goal that points to them. So a goal
// never points to a topic that is not there. If a later write fails, the worst left over is an unused topic, which
// the kid sees on the subject page and can merge away. No rollback: it would only be a second way to get it wrong.
async function withNames(kidId: string, subject: string, ids: string[], names: string[]): Promise<{ ids: string[]; made: string[] }> {
  const live = liveTopics(await readKidFile(kidId, "topics.json", [])).filter((t) => t.subject === subject);
  const known = names.map((n) => live.find((t) => sameName(t.name, n))?.id);
  const fresh = names.filter((_, i) => !known[i]);
  const all = [...new Set([...ids, ...known.filter((id): id is string => !!id)])];
  if (all.length + fresh.length > MAX_GOAL_TOPICS) throw new KidError(`Ein Ziel hat höchstens ${MAX_GOAL_TOPICS} Themen.`);
  const made: string[] = [];
  for (const name of fresh) {
    const t = await findOrMakeTopic(kidId, subject, name);
    all.push(t.id);
    made.push(`«${t.name}» (${t.id})`);
  }
  return { ids: all, made };
}
async function rules(kidId: string) {
  const p = await readKidFile(kidId, "profile.json", null as unknown as Profile);
  const days = await readKidFile(kidId, "days.json", {});
  return { today: today(), maxMinutes: p?.maxMinutes || 30, freeDays: p?.freeDays || [], dayLimits: days && typeof days === "object" ? days : {} };
}

const tell = (kidId: string, by: Actor, what: string) => (by === "ibis" ? Promise.resolve() : pushEvent(kidId, what));

// ---------- Goals ----------
export function addGoal(kidId: string, input: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[] }, by: Actor): Promise<{ goal: Goal; steps: PlanStep[] }> {
  const names = by === "kid" ? cleanNames(input.newTopics) : []; // Ibis takes topics from the material, it does not make them here
  return lockedWith(kidId, names, async () => {
    const subjects = await readKidFile(kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === input.subject)) throw new KidError("Dieses Fach gibt es nicht. Lade die Seite neu.");
    const kind = input.kind === "exam" ? "exam" : "topic";
    const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : undefined;
    if (kind === "exam" && (!date || date <= today())) throw new KidError("Eine Prüfung braucht ein Datum in der Zukunft.");
    const title = text(input.title, 80) || (kind === "exam" ? "Prüfung" : "Thema");
    const goal: Goal = { id: newId("g"), title, subject: input.subject, kind, targetDate: date, topics: cleanTopics(input.topics || []), status: "active", created: new Date().toISOString() };
    const fresh = await withNames(kidId, goal.subject, await goalTopics(kidId, goal.subject, input.topicIds || [], by), names); // after every check
    const topicIds = fresh.ids;
    if (topicIds.length) goal.topicIds = topicIds;
    if (kind === "exam") {
      const appointments = await readKidFile(kidId, "appointments.json", []);
      let a = appointments.find((x) => x.type === "exam" && x.subject === goal.subject && x.date === date);
      if (!a) { a = { id: newId("a"), type: "exam", subject: goal.subject, title, date: date! }; appointments.push(a); await writeKidFile(kidId, "appointments.json", appointments); }
      goal.appointmentId = a.id;
    }
    const steps = await saveNewGoal(kidId, goal);
    await tell(kidId, by, `Kid added goal "${title}" (${goal.id})${date ? " for " + date : ""}${fresh.made.length ? ` with the new topic(s) ${fresh.made.join(", ")}` : ""}. A first plan with ${steps.length} steps was made by the fixed rule.`);
    return { goal, steps };
  });
}

// Change a goal by hand (or by Ibis). For an exam, its appointment changes along.
// Open steps that are now on or after the exam date are removed; Ibis hears about it and plans again.
export function updateGoal(kidId: string, goalId: string, change: { title?: string; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[]; subject?: string }, by: Actor): Promise<Goal> {
  const names = by === "kid" ? cleanNames(change.newTopics) : [];
  return lockedWith(kidId, names, async () => {
    const goals = await readKidFile(kidId, "goals.json", []);
    const goal = goals.find((g) => g.id === goalId);
    if (!goal || goal.status !== "active") throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");
    if (change.subject !== undefined && !(await readKidFile(kidId, "subjects.json", [])).some((s) => s.id === change.subject)) throw new KidError("Dieses Fach gibt es nicht. Lade die Seite neu.");
    if (change.date !== undefined) {
      if (change.date && !/^\d{4}-\d{2}-\d{2}$/.test(change.date)) throw new KidError("Dieses Datum gibt es nicht.");
      if (change.date && change.date <= today()) throw new KidError("Das Datum muss in der Zukunft liegen.");
      if (!change.date && goal.kind === "exam") throw new KidError("Eine Prüfung braucht ein Datum in der Zukunft.");
    }
    const before = { title: goal.title, date: goal.targetDate, topicIds: goal.topicIds ?? [] };
    if (change.title !== undefined) goal.title = text(change.title, 80) || goal.title;
    if (change.topics) goal.topics = cleanTopics(change.topics);
    if (change.subject) goal.subject = change.subject;
    // Topics: the ones given, else the ones that still belong to the (maybe new) subject.
    const given = change.topicIds ? await goalTopics(kidId, goal.subject, change.topicIds, by)
      : liveIds(await readKidFile(kidId, "topics.json", []), goal.subject, goal.topicIds ?? []);
    const fresh = await withNames(kidId, goal.subject, given, names);
    const topicIds = fresh.ids;
    const all = await readKidFile(kidId, "topics.json", []);
    if (topicIds.length) goal.topicIds = topicIds; else delete goal.topicIds;
    if (change.date !== undefined) { if (change.date) goal.targetDate = change.date; else delete goal.targetDate; }
    await writeKidFile(kidId, "goals.json", goals);

    if (goal.appointmentId) {
      const appointments = await readKidFile(kidId, "appointments.json", []);
      const a = appointments.find((x) => x.id === goal.appointmentId);
      if (a) { a.title = goal.title; a.subject = goal.subject; if (goal.targetDate) a.date = goal.targetDate; await writeKidFile(kidId, "appointments.json", appointments); }
    }
    const plan = await readKidFile(kidId, "plan.json", []);
    const late = (s: PlanStep) => s.goalId === goalId && s.status === "open" && !!goal.targetDate && s.date >= goal.targetDate;
    const removed = plan.filter(late).length;
    // Open steps go along: a topic the goal no longer has is dropped (the step then practises the goal's topics,
    // the whole subject when it has none; shared/topics.ts, practiceScope).
    for (const s of plan) if (s.goalId === goalId && s.status === "open") alignStep(all, goal, s);
    await writeKidFile(kidId, "plan.json", plan.filter((s) => !late(s)));
    const what = [before.title !== goal.title && `title "${before.title}" → "${goal.title}"`, before.date !== goal.targetDate && `date ${before.date ?? "none"} → ${goal.targetDate ?? "none"}`,
      before.topicIds.join() !== topicIds.join() && `topicIds [${before.topicIds.join(", ")}] → [${topicIds.join(", ")}]`,
      fresh.made.length && `new topic(s) ${fresh.made.join(", ")}`].filter(Boolean).join(", ");
    await tell(kidId, by, `Kid changed goal "${goal.title}" (${goal.id})${what ? ": " + what : ""}.${removed ? ` ${removed} open steps on or after the new date were removed.` : ""} Check the plan and re-plan if needed.`);
    return goal;
  });
}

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

// Delete a goal: it is dropped, its open steps go away, and an exam's appointment too.
export function dropGoal(kidId: string, goalId: string, by: Actor): Promise<void> {
  return locked(kidId, async () => {
    const goals = await readKidFile(kidId, "goals.json", []);
    const goal = goals.find((g) => g.id === goalId);
    if (!goal || goal.status === "dropped") return;
    goal.status = "dropped";
    await writeKidFile(kidId, "goals.json", goals);
    await writeKidFile(kidId, "plan.json", (await readKidFile(kidId, "plan.json", [])).filter((s) => !(s.goalId === goalId && s.status === "open")));
    if (goal.appointmentId) await writeKidFile(kidId, "appointments.json", (await readKidFile(kidId, "appointments.json", [])).filter((a) => a.id !== goal.appointmentId));
    await tell(kidId, by, `Kid deleted goal "${goal.title}" (${goal.id}). Its open steps are gone.`);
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
    if (!goal || goal.status !== "active") throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");
    const r = await rules(kidId);
    const plan = await readKidFile(kidId, "plan.json", []);
    const topics = await readKidFile(kidId, "topics.json", []);
    // A step's topic must be one of the goal's topics (stepTopicOf). Ibis gets both with get_overview.
    const topicOf = (id: unknown): string | undefined => {
      if (id === undefined || id === "") return undefined;
      const topicId = stepTopicOf(topics, goal, typeof id === "string" ? id : undefined);
      if (!topicId) throw new Error(`Unknown topic ${String(id)} for this goal: its topicIds are [${(goal.topicIds ?? []).join(", ")}]. Use one of them, add the topic with update_goal topicIds first, or leave topicId out for a step over the whole subject.`);
      return topicId;
    };
    const keep = (s: PlanStep) => s.goalId !== goalId || s.status !== "open" || s.date < r.today;
    const fresh: PlanStep[] = steps.map((s) => {
      const topicId = topicOf(s.topicId);
      return {
        id: newId("s"), goalId, subject: goal.subject, date: String(s.date), minutes: Math.round(Number(s.minutes)),
        kind: KINDS.includes(s.kind) ? s.kind : "practice", title: text(s.title, 80) || "Üben", focus: (s.focus || []).map((f) => text(f, 60)).filter(Boolean).slice(0, 5),
        ...(topicId ? { topicId } : {}), status: "open",
      };
    });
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
    if (!step) throw new KidError("Diesen Schritt gibt es nicht mehr. Lade die Seite neu.");
    if (change.date && change.date !== step.date) {
      const goal = step.goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === step.goalId) : undefined;
      const moved = { ...step, date: change.date };
      const errors = validatePlan({ ...(await rules(kidId)), steps: [moved], otherSteps: plan.filter((s) => s.id !== stepId), deadline: goal?.kind === "exam" ? goal.targetDate : undefined });
      // The rules are written for Ibis (shared/plan.ts); the kid gets the short version.
      if (errors.length) throw by === "kid" ? new KidError("An diesem Tag geht das nicht: Es ist ein freier Tag, du hast keine Zeit oder es ist schon zu viel geplant.") : new Error(errors.join(" "));
      step.date = change.date;
    }
    if (change.status && ["open", "done", "skipped"].includes(change.status)) {
      const reopened = change.status === "open" && step.status !== "open";
      step.status = change.status;
      if (change.status === "done") step.doneAt = new Date().toISOString(); else delete step.doneAt;
      const goals = reopened && step.goalId ? await readKidFile(kidId, "goals.json", []) : [];
      const goal = goals.find((g) => g.id === step.goalId);
      // An open step belongs to an active goal. A topic goal that was done only because no step was open any more
      // (finishGoalIfDone) is active again: the same rule, the other way. A dropped goal or an exam that is over stays closed.
      if (goal && goal.status === "done" && goal.kind === "topic") { goal.status = "active"; await writeKidFile(kidId, "goals.json", goals); }
      else if (goal && goal.status !== "active") throw by === "kid" ? new KidError("Dieses Lernziel ist beendet. Plane neue Schritte in einem neuen Lernziel.") : new Error(`Goal ${goal.id} is ${goal.status}: its steps cannot be opened again.`);
      // the rule of updateGoal for open steps: none on or after the exam (it may have moved since)
      if (goal?.kind === "exam" && goal.targetDate && step.date >= goal.targetDate) {
        throw by === "kid" ? new KidError("Dieser Schritt liegt nach der Prüfung. Verschieb ihn zuerst oder lass ihn erledigt.") : new Error(`Step ${step.id} is on or after the exam date ${goal.targetDate}. Move it first (date) or leave it.`);
      }
      if (goal) alignStep(await readKidFile(kidId, "topics.json", []), goal, step);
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

// ---------- Appointments (exams and homework entered by hand) ----------
export function addAppointment(kidId: string, input: { type: "exam" | "homework"; subject: string; title: string; date: string; minutes?: number }): Promise<Appointment> {
  if (input.type === "exam") return addGoal(kidId, { title: input.title, subject: input.subject, kind: "exam", date: input.date }, "kid").then(async ({ goal }) =>
    (await readKidFile(kidId, "appointments.json", [])).find((a) => a.id === goal.appointmentId)!);
  return locked(kidId, async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new KidError("Dieses Datum gibt es nicht.");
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
  const [goals, plan, days, topics] = await Promise.all([readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", []), readKidFile(kidId, "days.json", {}), readKidFile(kidId, "topics.json", [])]);
  const soon = (s: PlanStep) => s.status === "open" && s.date >= now && s.date <= addDays(now, 7);
  const brief = (s: PlanStep) => ({ id: s.id, date: s.date, kind: s.kind, title: s.title, minutes: s.minutes, focus: s.focus, ...(canonicalTopic(topics, s.topicId) ? { topicId: canonicalTopic(topics, s.topicId)!.id } : {}), ...(s.medium ? { medium: s.medium } : {}) });
  return {
    goals: goals.filter((g) => g.status === "active").map((g) => {
      const steps = plan.filter((s) => s.goalId === g.id);
      return {
        id: g.id, title: g.title, subject: g.subject, kind: g.kind, date: g.targetDate, notes: g.topics, topicIds: liveScope(topics, g.topicIds ?? []), topicLevels: goalLevels(topics, g),
        progress: { done: steps.filter((s) => s.status === "done").length, total: steps.filter((s) => s.status !== "skipped").length },
        lastResults: steps.filter((s) => s.result).slice(-3).map((s) => ({ title: s.title, right: s.result!.right, total: s.result!.total })),
        next: steps.filter(soon).map(brief),
        missed: steps.filter((s) => s.status === "open" && s.date < now).map(brief),
      };
    }),
    homework: plan.filter((s) => s.kind === "homework" && soon(s)).map(brief),
    dayTimes: Object.fromEntries(Object.entries(days || {}).filter(([d]) => d >= now)), // minutes the kid has on single days (0 = none)
    today: plan.filter((s) => s.date === now && s.status === "open").map(brief),
  };
}
