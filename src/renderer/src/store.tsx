// store.tsx – The "memory" of the user interface.
//
// React components need data: the profile, the subjects, the appointments …
// Instead of loading them again on every page, we load them ONCE here and share them through a
// React "context". Every page can then call useKid() and gets everything it needs.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Appointment, Cards, DayTimes, Goal, IbisView, Job, MaterialEntry, PlanStep, Profile, Session, SettingsView, Subject, Task, Topic, Word, WorksheetRecord } from "../../shared/types.ts";
import { DEFAULT_WEEK_START, failed } from "../../shared/types.ts";
import { liveTopics } from "../../shared/topics.ts";

// window.ibis is the bridge from src/preload. It talks to the engine room.
export const ibis = window.ibis;

// ---------- Settings of the whole app ----------
// App.tsx loads them once; every component can ask: for kids or for adults?
export const SettingsContext = createContext<SettingsView | null>(null);
export const useSettings = () => useContext(SettingsContext);
export const useAdults = () => useContext(SettingsContext)?.mode === "adults";
// The first day of the week in calendars (0 = Sunday, 1 = Monday …), Monday until the settings are loaded.
export const useWeekStart = () => useContext(SettingsContext)?.weekStart ?? DEFAULT_WEEK_START;

type KidData = {
  profile: Profile;
  subjects: Subject[];
  appointments: Appointment[];
  cards: Cards;
  words: Word[]; // words from approved material
  tasks: Task[]; // exercises from approved material
  sessions: Session[];
  inbox: Job[];
  goals: Goal[];
  plan: PlanStep[];
  worksheets: WorksheetRecord[];
  days: DayTimes; // minutes the kid has on single days
  topics: Topic[]; // live topics of the subjects (changed through ibis.addTopic … in the engine room)
  allTopics: Topic[]; // with the merged ones, to find the topic an old id stands for (canonicalTopic)
  material: MaterialEntry[]; // every uploaded material and what became of it
};

type KidStore = KidData & {
  reload: () => Promise<void>;
  setProfile: (p: Profile) => void;
  saveSubjects: (s: Subject[]) => Promise<void>;
  saveCards: (c: Cards) => Promise<void>;
};

const KidContext = createContext<KidStore | null>(null);

export function useKid(): KidStore {
  const store = useContext(KidContext);
  if (!store) throw new Error("useKid() only works inside <KidProvider>");
  return store;
}

export function KidProvider({ kidId, children }: { kidId: string; children: ReactNode }) {
  const [data, setData] = useState<KidData | null>(null);

  const reload = useCallback(async () => {
    const [profile, subjects, appointments, cards, words, tasks, sessions, inbox, goals, plan, worksheets, days, topics, material] = await Promise.all([
      ibis.read(kidId, "profile.json", null as unknown as Profile),
      ibis.read(kidId, "subjects.json", []),
      ibis.read(kidId, "appointments.json", []),
      ibis.read(kidId, "flashcards.json", {}),
      ibis.read(kidId, "words.json", []),
      ibis.read(kidId, "tasks.json", []),
      ibis.recentSessions(kidId),
      ibis.inbox(kidId),
      ibis.read(kidId, "goals.json", []),
      ibis.read(kidId, "plan.json", []),
      ibis.listWorksheets(kidId),
      ibis.read(kidId, "days.json", {}),
      ibis.read(kidId, "topics.json", []),
      ibis.read(kidId, "material.json", []),
    ]);
    // A broken topic entry (e.g. after a hand edit) is left out instead of crashing a page.
    const okTopics = (Array.isArray(topics) ? topics : []).filter((t) => !!t && typeof t.id === "string" && typeof t.subject === "string" && typeof t.name === "string")
      .map((t) => ({ ...t, status: t.status === "done" ? "done" as const : "active" as const, created: typeof t.created === "string" ? t.created : "" })); // like readTopics in main
    setData({ profile, subjects, appointments, cards, words, tasks, sessions, inbox, goals, plan, worksheets, days, topics: liveTopics(okTopics), allTopics: okTopics,
      // A broken material.json (e.g. after a hand edit) gives an empty list, never a crash.
      material: (Array.isArray(material) ? material : []).filter((m) => !!m && typeof m.id === "string" && typeof m.created === "string") });
  }, [kidId]);

  useEffect(() => {
    reload();
    // When Claude finishes a job, the engine room sends "news" and we load again.
    return ibis.onNews(() => reload());
  }, [reload]);

  const store = useMemo<KidStore | null>(() => {
    if (!data) return null;
    const save = <K extends "subjects" | "cards">(key: K, file: "subjects.json" | "flashcards.json") =>
      async (value: KidData[K]) => {
        setData((d) => (d ? { ...d, [key]: value } : d));
        await ibis.write(kidId, file, value as never);
      };
    return {
      ...data,
      reload,
      setProfile: (profile) => setData((d) => (d ? { ...d, profile } : d)),
      saveSubjects: save("subjects", "subjects.json"),
      saveCards: save("cards", "flashcards.json"),
    };
  }, [data, kidId, reload]);

  if (!store) return null; // still loading
  return <KidContext.Provider value={store}>{children}</KidContext.Provider>;
}

// ---------- Ibis ----------
// The panel view comes from the engine room (src/main/ibis/host.ts) whenever something changes.
// The app pages have their own names; Ibis uses these (IBIS_PAGES).
const TO_IBIS: Record<string, string> = { overview: "today", plan: "plan", appointments: "plan", worksheets: "plan", practice: "practice", tutor: "practice", material: "material", subjects: "subjects" };
const FROM_IBIS: Record<string, string> = { today: "overview", plan: "plan", practice: "practice", material: "material", subjects: "subjects" };
export const ibisPageName = (page: string) => TO_IBIS[page] || "today";

// Shell (App.tsx) holds the view; the panel and the practice page read it from here.
export const IbisContext = createContext<IbisView | null>(null);
export const useIbisView = () => useContext(IbisContext);

const opened = new Set<string>(); // greet once per kid and app start (React may run effects twice)

// onTurnEnd: Ibis finished a turn (it may have changed the plan, made a worksheet …): load the data again.
export function useIbis(kidId: string, page: string, onTurnEnd?: () => void): IbisView | null {
  const [view, setView] = useState<IbisView | null>(null);
  const turnEnd = useRef(onTurnEnd);
  turnEnd.current = onTurnEnd;
  useEffect(() => {
    const first = !opened.has(kidId);
    opened.add(kidId);
    (first ? ibis.ibisOpen(kidId, ibisPageName(page)) : ibis.ibisView(kidId)).then((v) => { if (!failed(v)) setView(v); });
    let busy = false;
    let practising = false;
    const offView = ibis.onIbis((kid, v) => {
      if (kid !== kidId) return;
      // A practice started (also when Ibis started it from the chat): jump straight to it.
      const nowPractising = v.owner === "practice" && !!v.practice && v.practice.status !== "done";
      if (nowPractising && !practising) goTo("tutor");
      practising = nowPractising;
      const nowBusy = v.status === "thinking" || v.status === "starting" || v.practice?.status === "thinking";
      if (busy && !nowBusy) turnEnd.current?.();
      busy = nowBusy;
      setView(v);
    });
    // Ibis opens a page (and can point at a step or worksheet with "focus").
    const offPage = ibis.onIbisPage((kid, p, focus) => {
      if (kid !== kidId) return;
      goTo(FROM_IBIS[p] || "overview");
      if (focus) setTimeout(() => document.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    });
    return () => { offView(); offPage(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kidId]);
  useEffect(() => { ibis.ibisPage(kidId, ibisPageName(page)); }, [kidId, page]);
  return view;
}

// A tiny hook for the current page (#overview, #plan …). Changing the hash switches the page.
export function useHashRoute(): [string, string | undefined, string | undefined] {
  const read = () => location.hash.slice(1).split("/");
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => setParts(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return [parts[0] || "overview", parts[1], parts[2]];
}
export const goTo = (page: string) => { location.hash = page; };
