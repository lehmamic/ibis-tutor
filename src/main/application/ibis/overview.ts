import { isOpenHomework, usableReading } from '../../domain/material/homework.ts';
import type { Job } from '../../domain/material/types.ts';
import { liveTopics } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { sheetContent, sheetTopic } from '../../domain/worksheets/sheetTopic.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import type { IbisEvent } from '../abstractions/IIbisEvents.ts';
import { planOverview } from '../goals/planOverview.ts';
import { readinessBrief, readinessOf } from '../goals/readiness.ts';
import { homeworkSince } from '../methods/homeworkNow.ts';
import { learningSummary } from '../methods/learningSummary.ts';
import { loadTopicBlocks, subjectBlocks } from '../methods/topicBlocks.ts';
import { scopeText } from '../topics/scopeText.ts';
import { missionBriefs } from '../workspace/workspace.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { topicLesson } from './topicLesson.ts';

const LAST_SESSIONS = 5;
const JOURNAL_LINES = 10;
const LISTED_SHEETS = 20;

type TaskRef = { id: string; topicId?: string };

const sheetBrief = (topics: readonly TopicProps[], tasks: readonly TaskRef[], w: WorksheetRecord) => ({
  id: w.id,
  code: w.code,
  title: w.title,
  status: w.status,
  stepId: w.stepId,
  goalId: w.goalId,
  topicId: sheetTopic(topics, w, tasks)?.id,
});

const homeworkPhotos = (jobs: readonly Job[], since: string) =>
  jobs
    .filter((j) => isOpenHomework(j, since) && usableReading(j))
    .map((j) => ({ jobId: j.id, title: j.title, date: j.created.slice(0, 10) }));

export async function talkOverview(
  deps: IbisDeps,
  kidId: string,
  page: string,
): Promise<{ overview: object; events: IbisEvent[] }> {
  const today = deps.clock.today();
  const [profile, subjects, sessions, journal, events, sheets, book, goalBook, content, plan, briefs, lessons, jobs] =
    await Promise.all([
      deps.profiles.read(kidId),
      deps.subjects.read(kidId),
      deps.record.recentSessions(kidId, LAST_SESSIONS),
      deps.journal.read(kidId, JOURNAL_LINES),
      deps.ibisEvents.peek(kidId),
      deps.sheets.worksheets.list(kidId),
      deps.topics.read(kidId),
      deps.goals.read(kidId),
      deps.record.read(kidId),
      planOverview(deps, kidId),
      missionBriefs(deps.workspace, kidId),
      deps.lessons.read(kidId),
      deps.jobs.readAll(kidId),
    ]);
  const topics = book.list();
  const [blocks, readiness] = await Promise.all([
    loadTopicBlocks(deps, kidId, { topics, content, subjects: subjects.list() }),
    readinessOf(
      deps,
      kidId,
      goalBook.goals.filter((g) => g.isActive).map((g) => g.state),
      goalBook.steps.map((s) => s.state),
    ),
  ]);
  const printed = sheetContent(content);
  const goals = goalBook.goals.map((g) => g.state);
  const kid = profile.state;
  const source = { methods: deps.methods, topics, states: content.states, today };
  const own = <T extends { topicId?: string }>(list: readonly T[], topicId: string) =>
    list.filter((x) => canonical(topics, x.topicId)?.id === topicId);
  const lessonOf = (t: TopicProps) => {
    const { practised } = learningSummary(source, {
      ...content,
      tasks: own(content.tasks, t.id),
      words: own(content.words, t.id),
    });
    const lesson = topicLesson(lessons, topics, { id: t.id, practised }, blocks.get(t.id)?.active ?? []);
    return lesson ? { lesson } : {};
  };
  const overview = {
    page,
    kid: {
      nickname: kid.nickname,
      age: kid.age,
      grade: kid.grade,
      about: kid.about,
      maxMinutes: kid.maxMinutes,
      freeDays: kid.freeDays,
    },
    subjects: subjects.list().map((s) => ({
      id: s.id,
      name: s.name,
      learning: learningSummary(source, {
        ...content,
        tasks: content.tasks.filter((t) => t.subject === s.id),
        words: content.words.filter((w) => w.subject === s.id),
      }),
      stumblingBlocks: subjectBlocks(blocks, topics, s.id),
      ...briefs[s.id],
      topics: liveTopics(topics)
        .filter((t) => t.subject === s.id)
        .map((t) => ({ id: t.id, name: t.name, status: t.status, ...lessonOf(t) })),
    })),
    ...plan,
    goals: plan.goals.map((g) => {
      const ready = readiness.get(g.id);
      return ready ? { ...g, readiness: readinessBrief(ready) } : g;
    }),
    openWorksheets: sheets.filter((w) => w.status !== 'checked').map((w) => sheetBrief(topics, printed, w)),
    homeworkPhotos: homeworkPhotos(jobs, homeworkSince(today)),
    lastSessions: sessions.map((s) => ({
      date: s.date.slice(0, 10),
      subject: s.subject,
      ...(scopeText(topics, goals, s) ? { practised: scopeText(topics, goals, s) } : {}),
      mode: s.mode,
      right: s.correct,
      of: s.total,
      summary: s.summary,
    })),
    journal: journal.map((j) => `${j.at.slice(0, 10)} ${j.kind}: ${j.text}`),
    newEvents: events.map((e) => e.text),
  };
  return { overview, events };
}

export async function worksheetList(deps: IbisDeps, kidId: string): Promise<object> {
  const [book, content, sheets] = await Promise.all([
    deps.topics.read(kidId),
    deps.record.read(kidId),
    deps.sheets.worksheets.list(kidId),
  ]);
  const topics = book.list();
  const printed = sheetContent(content);
  return sheets.slice(0, LISTED_SHEETS).map((w) => ({
    ...sheetBrief(topics, printed, w),
    created: w.created.slice(0, 10),
    focus: w.focus,
    test: w.test,
  }));
}
