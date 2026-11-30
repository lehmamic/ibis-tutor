// store.tsx – The "memory" of the user interface.
//
// React components need data: the profile, the subjects, the appointments …
// Instead of loading them again on every page, we load them ONCE here and share them through a
// React "context". Every page can then call useKid() and gets everything it needs.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Appointment, Cards, Goal, Job, PlanStep, Profile, Session, Subject, Task, Word } from "../../shared/types.ts";

// window.ibis is the bridge from src/preload. It talks to the engine room.
export const ibis = window.ibis;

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
};

type KidStore = KidData & {
  reload: () => Promise<void>;
  setProfile: (p: Profile) => void;
  saveSubjects: (s: Subject[]) => Promise<void>;
  saveAppointments: (a: Appointment[]) => Promise<void>;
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
    const [profile, subjects, appointments, cards, words, tasks, sessions, inbox, goals, plan] = await Promise.all([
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
    ]);
    setData({ profile, subjects, appointments, cards, words, tasks, sessions, inbox, goals, plan });
  }, [kidId]);

  useEffect(() => {
    reload();
    // When Claude finishes a job, the engine room sends "news" and we load again.
    return ibis.onNews(() => reload());
  }, [reload]);

  const store = useMemo<KidStore | null>(() => {
    if (!data) return null;
    const save = <K extends "subjects" | "appointments" | "cards">(key: K, file: "subjects.json" | "appointments.json" | "flashcards.json") =>
      async (value: KidData[K]) => {
        setData((d) => (d ? { ...d, [key]: value } : d));
        await ibis.write(kidId, file, value as never);
      };
    return {
      ...data,
      reload,
      setProfile: (profile) => setData((d) => (d ? { ...d, profile } : d)),
      saveSubjects: save("subjects", "subjects.json"),
      saveAppointments: save("appointments", "appointments.json"),
      saveCards: save("cards", "flashcards.json"),
    };
  }, [data, kidId, reload]);

  if (!store) return null; // still loading
  return <KidContext.Provider value={store}>{children}</KidContext.Provider>;
}

// A tiny hook for the current page (#overview, #plan …). Changing the hash switches the page.
export function useHashRoute(): [string, string | undefined] {
  const read = () => location.hash.slice(1).split("/");
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => setParts(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return [parts[0] || "overview", parts[1]];
}
export const goTo = (page: string) => { location.hash = page; };
