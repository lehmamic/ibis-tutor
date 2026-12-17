import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { failed } from '../../shared/contracts/api.ts';
import type { IbisPageTarget } from '../../shared/contracts/inputs.ts';
import { DEFAULT_WEEK_START } from '../../shared/contracts/settings.ts';
import type { Task, Word } from '../../shared/views/content.ts';
import type { ContentCount, ContentCountsView } from '../../shared/views/contentCounts.ts';
import type { Appointment } from '../../shared/views/goals.ts';
import type { IbisView } from '../../shared/views/ibis.ts';
import type { Profile, SessionView, Subject } from '../../shared/views/kids.ts';
import type { InboxJob, MaterialEntry } from '../../shared/views/material.ts';
import type { PlanGoalView, PlanStepView, PlanView } from '../../shared/views/plan.ts';
import type { PracticeScopesView } from '../../shared/views/practiceScopes.ts';
import type { SettingsView } from '../../shared/views/settings.ts';
import type { Topic, TopicsView } from '../../shared/views/topics.ts';
import type { TopicStatsView } from '../../shared/views/topicStats.ts';
import type { WorksheetListItem } from '../../shared/views/worksheets.ts';
import { scrollToFocus } from './scrollToFocus.ts';

export const ibis = window.ibis;

export const SettingsContext = createContext<SettingsView | null>(null);
export const useSettings = () => useContext(SettingsContext);
export const useAdults = () => useContext(SettingsContext)?.mode === 'adults';
export const useRewards = () => useContext(SettingsContext)?.rewards !== false;
export const useWeekStart = () => useContext(SettingsContext)?.weekStart ?? DEFAULT_WEEK_START;

type KidData = {
  profile: Profile;
  subjects: Subject[];
  appointments: Appointment[];
  words: Word[];
  tasks: Task[];
  sessions: SessionView[];
  recentRate: number | null;
  inbox: InboxJob[];
  goals: PlanGoalView[];
  plan: PlanStepView[];
  planView: PlanView;
  worksheets: WorksheetListItem[];
  topics: Topic[];
  allTopics: Topic[];
  liveId: Record<string, string>;
  material: MaterialEntry[];
  stats: TopicStatsView;
  counts: ContentCountsView;
  scopes: PracticeScopesView;
  loads: number;
};

type KidStore = KidData & {
  reload: () => Promise<void>;
  topicOf: (id: string | undefined) => Topic | undefined;
  countOf: (subjectId: string) => ContentCount;
  setProfile: (p: Profile) => void;
};

const NO_COUNT: ContentCount = { tasks: 0, words: 0 };
const NO_COUNTS: ContentCountsView = { ...NO_COUNT, bySubject: {} };
const NO_TOPICS: TopicsView = { all: [], live: [], liveId: {} };
const NO_SCOPES: PracticeScopesView = { steps: {}, goals: {}, topics: {}, subjects: {} };
const NO_PLAN: PlanView = {
  steps: [],
  goals: [],
  appointments: [],
  homework: [],
  nextExams: {},
  freeSteps: [],
  today: { date: '', steps: [], late: [], next: [], openMinutes: 0 },
  week: [],
  calendar: [],
  level: 1,
  rest: 0,
  levelStars: 1,
};

const KidContext = createContext<KidStore | null>(null);

export function useKid(): KidStore {
  const store = useContext(KidContext);
  if (!store) throw new Error('useKid() only works inside <KidProvider>');
  return store;
}

export function KidProvider({ kidId, children }: { kidId: string; children: ReactNode }) {
  const [data, setData] = useState<KidData | null>(null);

  const reload = useCallback(async () => {
    const [
      profile,
      subjects,
      words,
      tasks,
      sessions,
      inbox,
      worksheets,
      topics,
      material,
      stats,
      scopes,
      plan,
      counts,
    ] = await Promise.all([
      ibis.read(kidId, 'profile.json', null as unknown as Profile),
      ibis.read(kidId, 'subjects.json', []),
      ibis.read(kidId, 'words.json', []),
      ibis.read(kidId, 'tasks.json', []),
      ibis.recentSessions(kidId),
      ibis.inbox(kidId),
      ibis.listWorksheets(kidId),
      ibis.topics(kidId),
      ibis.materialList(kidId),
      ibis.topicStats(kidId),
      ibis.practiceScopes(kidId),
      ibis.planView(kidId),
      ibis.contentCounts(kidId),
    ]);
    // Why: no checks here; the engine room checks every file when it reads it (shared/normalize.ts).
    setData((previous) => {
      const lastTopics: TopicsView = previous
        ? { all: previous.allTopics, live: previous.topics, liveId: previous.liveId }
        : NO_TOPICS;
      // Why: a failed read keeps what was shown, so a short hiccup does not empty every topic and scope.
      const topicView = failed(topics) ? lastTopics : topics;
      const planView = failed(plan) ? (previous?.planView ?? NO_PLAN) : plan;
      const recent = failed(sessions)
        ? { sessions: previous?.sessions ?? [], rate: previous?.recentRate ?? null }
        : sessions;
      return {
        profile,
        subjects,
        appointments: planView.appointments,
        words,
        tasks,
        sessions: recent.sessions,
        recentRate: recent.rate,
        inbox,
        goals: planView.goals,
        plan: planView.steps,
        planView,
        worksheets,
        topics: topicView.live,
        allTopics: topicView.all,
        liveId: topicView.liveId,
        material,
        stats: failed(stats) ? {} : stats,
        counts: failed(counts) ? (previous?.counts ?? NO_COUNTS) : counts,
        scopes: failed(scopes) ? (previous?.scopes ?? NO_SCOPES) : scopes,
        loads: (previous?.loads ?? 0) + 1,
      };
    });
  }, [kidId]);

  useEffect(() => {
    void reload();
    return ibis.onNews(() => void reload());
  }, [reload]);

  const store = useMemo<KidStore | null>(() => {
    if (!data) return null;
    return {
      ...data,
      reload,
      topicOf: (id) => (id ? data.allTopics.find((t) => t.id === data.liveId[id]) : undefined),
      countOf: (subjectId) => data.counts.bySubject[subjectId] ?? NO_COUNT,
      setProfile: (profile) => setData((d) => (d ? { ...d, profile } : d)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new kid gives a new value even before its data is loaded
  }, [data, kidId, reload]);

  if (!store) return null;
  return <KidContext.Provider value={store}>{children}</KidContext.Provider>;
}

const TO_IBIS: Record<string, string> = {
  overview: 'today',
  plan: 'plan',
  appointments: 'plan',
  worksheets: 'plan',
  practice: 'practice',
  tutor: 'practice',
  material: 'material',
  subjects: 'subjects',
  lesson: 'subjects',
  reference: 'subjects',
  glossary: 'subjects',
};
const FROM_IBIS: Record<string, string> = {
  today: 'overview',
  plan: 'plan',
  practice: 'practice',
  material: 'material',
  subjects: 'subjects',
};
function routeFromIbis(page: string, target?: IbisPageTarget): string {
  if (!target) return FROM_IBIS[page] || 'overview';
  if (page === 'reference' && target.topicId) return `reference/${target.topicId}`;
  if (page === 'glossary') return `glossary/${target.subjectId}`;
  return ['subjects', target.subjectId, ...(page === 'topic' && target.topicId ? [target.topicId] : [])].join('/');
}
export const ibisPageName = (page: string) => TO_IBIS[page] || 'today';

export const IbisContext = createContext<IbisView | null>(null);
export const useIbisView = () => useContext(IbisContext);

// Why: a module-level set, so Ibis greets once per kid and app start even when React runs effects twice.
const opened = new Set<string>();

export function useIbis(kidId: string, page: string, onTurnEnd?: () => void): IbisView | null {
  const [view, setView] = useState<IbisView | null>(null);
  const turnEnd = useRef(onTurnEnd);
  turnEnd.current = onTurnEnd;
  useEffect(() => {
    const first = !opened.has(kidId);
    opened.add(kidId);
    void (first ? ibis.ibisOpen(kidId, ibisPageName(page)) : ibis.ibisView(kidId)).then((v) => {
      if (!failed(v)) setView(v);
    });
    let busy = false;
    let practising = false;
    const offView = ibis.onIbis((kid, v) => {
      if (kid !== kidId) return;
      const nowPractising = v.owner === 'practice' && !!v.practice && v.practice.status !== 'done';
      if (nowPractising && !practising) goTo('tutor');
      practising = nowPractising;
      const nowBusy = v.status === 'thinking' || v.status === 'starting' || v.practice?.status === 'thinking';
      if (busy && !nowBusy) turnEnd.current?.();
      busy = nowBusy;
      setView(v);
    });
    const offPage = ibis.onIbisPage((kid, p, focus, target) => {
      if (kid !== kidId) return;
      if (p === 'lesson' && focus) return goTo(`lesson/${focus}`);
      const route = routeFromIbis(p, target);
      goTo(route);
      if (focus) scrollToFocus(route, focus);
    });
    return () => {
      offView();
      offPage();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kidId]);
  useEffect(() => {
    void ibis.ibisPage(kidId, ibisPageName(page));
  }, [kidId, page]);
  return view;
}

export function useHashRoute(): [string, string | undefined, string | undefined] {
  const read = () => location.hash.slice(1).split('/');
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => setParts(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [parts[0] || 'overview', parts[1], parts[2]];
}
export const goTo = (page: string) => {
  location.hash = page;
};

export type ParentsTarget = { tab: 'subjects'; subjectId: string } | { tab: 'approvals' };

const PARENTS_REQUEST = 'ibis-parents-request';

export const askParents = (target: ParentsTarget) =>
  window.dispatchEvent(new CustomEvent<ParentsTarget>(PARENTS_REQUEST, { detail: target }));

export function onParentsRequest(listener: (target: ParentsTarget) => void): () => void {
  const handle = (e: Event) => listener((e as CustomEvent<ParentsTarget>).detail);
  window.addEventListener(PARENTS_REQUEST, handle);
  return () => window.removeEventListener(PARENTS_REQUEST, handle);
}
