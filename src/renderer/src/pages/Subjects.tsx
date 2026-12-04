// Subjects.tsx – «Fächer»: all subjects, the topics of one subject, and one topic.
//
//   #subjects                 every subject as a card: its level, its current topics, the next exam
//   #subjects/<subject>       the topics of a subject (current ones, done ones folded away)
//   #subjects/<subject>/<topic>  one topic: how well it sits, what is inside, stumbling blocks, material, sheets
//
// Practising, worksheets and new exercises started on a topic page stay inside that topic.
// Topics are changed by the engine room (ibis.addTopic …, see src/main/topics.ts), never written directly.
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { failed, type Goal, type Session, type Subject, type Topic } from "../../../shared/types.ts";
import { addDays, daysBetween, inDays, pretty, today } from "../../../shared/dates.ts";
import { stumblingBlocks } from "../../../shared/progress.ts";
import { canonicalTopic, sheetTopic } from "../../../shared/topics.ts";
import { SUBJECT_COLORS } from "../../../shared/subjectColors.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { Bar, Button, Dot, ErrorText, Field, Muted, Notice, Pill, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes, PlanHead, SheetRow, TodayColumns } from "./pages.styled.tsx";
import { Meta } from "../components/StepCard.styled.tsx";
import { Modal } from "../components/Modal.tsx";
import { Menu } from "../components/Menu.tsx";
import { Select } from "../components/Select.tsx";
import { Fold } from "../components/Fold.tsx";
import { GoalCard, WorksheetRow } from "./Plan.tsx";
import { startTutor } from "./Tutor.tsx";
import {
  Archive, ArchiveRestore, ArrowRightLeft, BookOpen, ClipboardCheck, FileText, Icon, Layers, Library, Merge, Pencil,
  PencilLine, Plus, Printer, Sparkles, TriangleAlert, Type, Upload, WandSparkles,
} from "../components/Icon.tsx";
import { CardGrid, CardLink, PartRow, TitleDot, TopicRow } from "./subjects.styled.tsx";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const percent = (x: number) => Math.round(x * 100);

// How often each task or word was right on the first try in the recent sessions (by task or word id).
function taskRecord(sessions: Session[]): Map<string, { right: number; all: number }> {
  const record = new Map<string, { right: number; all: number }>();
  for (const s of sessions) for (const t of s.tasks) {
    const id = t.taskId ?? t.wordId;
    if (!id) continue;
    const r = record.get(id) ?? { right: 0, all: 0 };
    r.all++;
    if (t.correct) r.right++;
    record.set(id, r);
  }
  return record;
}
const solveRate = (items: { id: string }[], record: Map<string, { right: number; all: number }>): number | null => {
  let right = 0, all = 0;
  for (const t of items) { const r = record.get(t.id); if (r) { right += r.right; all += r.all; } }
  return all ? right / all : null;
};

// The next exam of a subject (or of a topic, with `fits`).
function nextExam(goals: Goal[], subjectId: string, fits: (g: Goal) => boolean = () => true): Goal | undefined {
  const now = today();
  return goals.filter((g) => g.status === "active" && g.subject === subjectId && g.targetDate && g.targetDate >= now && fits(g))
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
}
const examLabel = (g: Goal) => `${g.title} · ${inDays(daysBetween(today(), g.targetDate!))}`;

export function Subjects({ subjectId, topicId }: { subjectId?: string; topicId?: string }) {
  const { subjects, allTopics } = useKid();
  const subject = subjects.find((s) => s.id === subjectId);
  const found = canonicalTopic(allTopics, topicId); // a link to a merged topic opens the one that took over
  const topic = found?.subject === subject?.id ? found : undefined;
  useEffect(() => { if (subject && topic && topic.id !== topicId) goTo(`subjects/${subject.id}/${topic.id}`); }, [subject, topic, topicId]);
  if (subject && topic) return <TopicPage key={topic.id} subject={subject} topic={topic} />;
  if (subject) return <SubjectPage key={subject.id} subject={subject} />;
  return <Overview />;
}

// ---------- All subjects ----------
const Levels = ({ level }: { level: number }) => (
  <LevelBoxes title={`Stufe ${level} von 5`} aria-label={`Stufe ${level} von 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= level} />)}</LevelBoxes>
);
// «75 % richtig» (beim ersten Versuch), or «noch nicht geübt»
const RatePill = ({ rate }: { rate: number | null }) =>
  rate === null ? <Pill $tone="past">noch nicht geübt</Pill> : <Pill $tone={rate >= 0.8 ? "good" : rate < 0.6 ? "bad" : undefined}>{percent(rate)} % richtig</Pill>;

function Overview() {
  const { profile, subjects, topics, tasks, words, goals, reload } = useKid();
  const stats = useTopicStats();
  const [adding, setAdding] = useState(false);
  const active = topics.filter((t) => subjects.some((s) => s.id === t.subject) && stats.isCurrent(t)).length; // only topics of subjects that still exist

  return (
    <Stack>
      <PlanHead>
        <div>
          <h1>Fächer</h1>
          <Muted $small>{plural(subjects.length, "Fach", "Fächer")} mit {plural(active, "aktuellen Thema", "aktuellen Themen")}. Üben und Blätter gehen auch nur für ein Thema.</Muted>
        </div>
        <Row><Button onClick={() => setAdding(true)}><Icon of={Plus} size={18} /> Fach</Button></Row>
      </PlanHead>
      <CardGrid>
        {subjects.map((s) => {
          const own = topics.filter((t) => t.subject === s.id);
          const current = own.filter(stats.isCurrent).sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)));
          const exam = nextExam(goals, s.id);
          const n = { tasks: tasks.filter((t) => t.subject === s.id).length, words: words.filter((w) => w.subject === s.id).length };
          return (
            <CardLink key={s.id} href={"#subjects/" + s.id} $color={s.color}>
              <Spread>
                <div>
                  <h2><Icon of={Library} size={24} />{s.name}</h2>
                  {s.book && <Muted $small>{s.book}</Muted>}
                </div>
                <Levels level={s.level} />
              </Spread>
              <Bar percent={s.level * 20} color={s.color} />
              <Row>
                {current.slice(0, SUBJECT_PILLS).map((t) => <Pill key={t.id} $tone="past">{t.name}</Pill>)}
                {current.length > SUBJECT_PILLS && <Pill $tone="past">+{current.length - SUBJECT_PILLS}</Pill>}
                {!current.length && <Muted $small>{own.length ? "Gerade kein Thema dran." : "Noch kein Thema. Lade Material hoch, Ibis legt es an."}</Muted>}
              </Row>
              {(own.length > 0 || exam) && (
                <Spread>
                  <Meta>
                    <span><Icon of={Layers} size={15} />{plural(own.length, "Thema", "Themen")}</span>
                    <span><Icon of={PencilLine} size={15} />{plural(n.tasks, "Übung", "Übungen")}</span>
                    {n.words > 0 && <span><Icon of={BookOpen} size={15} />{plural(n.words, "Wort", "Wörter")}</span>}
                  </Meta>
                  {exam && <Pill $tone="warn"><Icon of={ClipboardCheck} size={13} />{examLabel(exam)}</Pill>}
                </Spread>
              )}
            </CardLink>
          );
        })}
      </CardGrid>
      {adding && <NewSubject onClose={() => setAdding(false)} onSave={async (s) => {
        const r = await ibis.addSubject(profile.id, s);
        if (failed(r)) return r.error;
        setAdding(false);
        reload();
      }} />}
    </Stack>
  );
}

// The engine room makes the subject (id, checks); a name that is there already comes back as an error.
function NewSubject({ onClose, onSave }: { onClose: () => void; onSave: (s: { name: string; book: string; color: string }) => Promise<string | void> }) {
  const [name, setName] = useState("");
  const [book, setBook] = useState("");
  const [color, setColor] = useState<string>(SUBJECT_COLORS.rose);
  const [error, setError] = useState("");
  return (
    <Modal title="Neues Fach" onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); setError((await onSave({ name: name.trim() || "Neues Fach", book: book.trim(), color })) || ""); }}>
        <Stack $gap="var(--space-2-5)">
          <Field>Name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="z.B. Musik" /></Field>
          <Field>Lehrmittel (wenn es eines gibt)<input value={book} onChange={(e) => setBook(e.target.value)} /></Field>
          <Field>Farbe<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
          <Muted $small>Danach Material hochladen: Ibis liest die Seiten, findet das Thema und macht daraus Übungen.</Muted>
          {error && <ErrorText>{error}</ErrorText>}
          <Row><Button type="submit">Hinzufügen</Button></Row>
        </Stack>
      </form>
    </Modal>
  );
}

// ---------- One subject: its topics ----------
// Levin gets a new topic about every two weeks: a topic nobody touched for three weeks moves from the cards
// to the list «Frühere Themen». Nothing is saved for that; practising it again brings the card back.
const RECENT_DAYS = 21;
const LIST_SEARCH_FROM = 8; // from this many earlier topics, the list gets a search field
const SUBJECT_PILLS = 3;    // topics named on a subject card
function useTopicStats() {
  const { tasks, words, sessions, goals, material: all, inbox, subjects, allTopics } = useKid();
  return useMemo(() => {
    const material = all.filter((m) => m.status !== "rejected" && m.status !== "failed"); // rejected or withdrawn material is not part of a topic
    const record = taskRecord(sessions);
    const tid = (id?: string) => canonicalTopic(allTopics, id)?.id; // an old id of a merged topic counts for the topic it went into
    const ofTopic = (t: Topic) => tasks.filter((x) => tid(x.topicId) === t.id);
    const wordsOf = (t: Topic) => words.filter((x) => tid(x.topicId) === t.id);
    const materialOf = (t: Topic) => material.filter((m) => tid(m.topicId) === t.id); // the topic of its job (material.ts, materialList)
    // Stumbling blocks of a topic: mistakes while practising its tasks and words, and blocks from its material (still current in the subject).
    const blocks = (t: Topic) => {
      const ids = new Set([...ofTopic(t), ...wordsOf(t)].map((x) => x.id));
      const fromPractice = stumblingBlocks(sessions.map((s) => ({ ...s, tasks: s.tasks.filter((x) => ids.has(x.taskId ?? x.wordId ?? "")) })), t.subject);
      const current = new Set(subjects.find((s) => s.id === t.subject)?.stumblingBlocks ?? []);
      const fromSheets = [...new Set(inbox.filter((j) => j.status === "approved" && tid(j.topicId) === t.id)
        .flatMap((j) => j.result?.stumblingBlocks ?? []))].filter((b) => current.has(b));
      return { fromPractice, fromSheets };
    };
    // Goals of a topic. A goal that names its topics (topicIds) is about exactly those, like its plan steps
    // (goals.ts). Only a goal that names none is guessed: its material, or its lines naming the topic or a tag.
    const goalsOf = (t: Topic) => {
      const tags = [t.name, ...new Set(ofTopic(t).map((x) => x.topic))].map((x) => x.toLowerCase());
      const viaMaterial = new Set(materialOf(t).filter((m) => m.goalId).map((m) => m.goalId));
      const about = (g: Goal) => g.topicIds?.length ? g.topicIds.some((id) => tid(id) === t.id)
        : viaMaterial.has(g.id) || g.topics.some((line) => tags.some((tag) => tag.length > 2 && line.toLowerCase().includes(tag)));
      return goals.filter((g) => g.status === "active" && g.subject === t.subject && about(g));
    };
    // When a topic was last worked on: made, new material, or practised (a session with one of its tasks or words).
    const topicOf = new Map([...tasks, ...words].filter((x) => x.topicId).map((x) => [x.id, tid(x.topicId)]));
    const last = new Map<string, string>();
    const touch = (id: string | undefined, day: string) => { if (id && day > (last.get(id) ?? "")) last.set(id, day); };
    for (const m of material) touch(tid(m.topicId), m.created.slice(0, 10));
    for (const s of sessions) for (const x of s.tasks) touch(topicOf.get(x.taskId ?? x.wordId ?? ""), s.date.slice(0, 10));
    const lastActive = (t: Topic) => [last.get(t.id) ?? "", (t.created ?? "").slice(0, 10)].sort().at(-1)!;
    // On a card: an active topic worked on in the last weeks, or with an exam ahead. The others rest in the list below.
    const isCurrent = (t: Topic) => t.status === "active" &&
      (lastActive(t) >= addDays(today(), -RECENT_DAYS) || goalsOf(t).some((g) => !!g.targetDate && g.targetDate >= today()));
    return {
      record, ofTopic, wordsOf, materialOf, blocks, goalsOf, lastActive, isCurrent,
      rate: (t: Topic) => solveRate([...ofTopic(t), ...wordsOf(t)], record), // tasks and flashcards together
    };
  }, [tasks, words, sessions, goals, all, inbox, subjects, allTopics]);
}

function SubjectPage({ subject }: { subject: Subject }) {
  const { profile, topics, allTopics, tasks, words, worksheets, reload } = useKid();
  const stats = useTopicStats();
  const [adding, setAdding] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [making, setMaking] = useState(false);
  const own = topics.filter((t) => t.subject === subject.id);
  const current = own.filter(stats.isCurrent);
  const earlier = own.filter((t) => !stats.isCurrent(t)).sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)));
  const sheets = worksheets.filter((w) => w.subject === subject.id && !w.goalId && !sheetTopic(allTopics, w)); // the others are with their goal or topic
  const n = { tasks: tasks.filter((t) => t.subject === subject.id).length, words: words.filter((w) => w.subject === subject.id).length };
  // Stumbling blocks of the subject that no topic shows (e.g. from material whose job file is gone): shown here, so none gets lost.
  const shownAtTopics = new Set(own.flatMap((t) => stats.blocks(t).fromSheets));
  const loose = subject.stumblingBlocks.filter((b) => !shownAtTopics.has(b));
  const makeSheet = async () => {
    setMaking(true);
    const r = await ibis.createWorksheet(profile.id, { subjectId: subject.id });
    setMaking(false);
    setSheetError(failed(r) ? r.error : "");
    reload();
  };

  return (
    <Stack>
      <a href="#subjects">← Alle Fächer</a>
      <PlanHead>
        <div>
          <h1><TitleDot $color={subject.color} />{subject.name}</h1>
          <Muted $small>{subject.book ? subject.book + " · " : ""}{plural(own.length, "Thema", "Themen")} · {plural(n.tasks, "Übung", "Übungen")}{n.words ? " · " + plural(n.words, "Wort", "Wörter") : ""} · Stufe {subject.level} von 5</Muted>
        </div>
        <Row>
          <Button onClick={() => setAdding(true)}><Icon of={Plus} size={18} /> Thema</Button>
          <Button $variant="ghost" onClick={() => goTo("material")}><Icon of={Upload} size={18} /> Material</Button>
        </Row>
      </PlanHead>

      {current.length ? (
        <CardGrid>{current.map((t) => <TopicCard key={t.id} topic={t} color={subject.color} stats={stats} />)}</CardGrid>
      ) : (
        <Notice><Icon of={Layers} /><span>{earlier.length ? "Gerade ist kein Thema dran. Neues Material legt ein neues Thema an, frühere findest du unten." : "Noch kein Thema. Lade Material hoch: Ibis erkennt das Thema und legt es an. Oder leg selbst eines an."}</span></Notice>
      )}
      {earlier.length > 0 && <EarlierTopics topics={earlier} stats={stats} open={!current.length} />}

      {loose.length > 0 && (
        <Sheet>
          <h2>Stolpersteine im Fach</h2>
          <Muted $small>Aus Material, das zu keinem Thema gehört.</Muted>
          {loose.map((b) => <Row key={b}><Pill $tone="warn">vom Blatt</Pill><span>{b}</span></Row>)}
        </Sheet>
      )}

      <Sheet>
        <Spread>
          <h2>Gemischtes Arbeitsblatt</h2>
          <Button $variant="ghost" $small disabled={making || n.tasks < 4} onClick={makeSheet}><Icon of={Printer} size={16} /> {making ? "Wird erstellt …" : "Neues Blatt"}</Button>
        </Spread>
        <Muted $small>Aufgaben aus dem ganzen Fach. Ein Blatt zu einem Thema machst du auf der Seite des Themas.</Muted>
        {sheetError && <ErrorText role="alert"><Icon of={TriangleAlert} size={14} /> {sheetError}</ErrorText>}
        {sheets.map((w) => <WorksheetRow key={w.id} id={w.id} />)}
      </Sheet>
      {adding && <TopicNameDialog subject={subject} onClose={() => setAdding(false)} />}
    </Stack>
  );
}

type Stats = ReturnType<typeof useTopicStats>;

// A topic, like a learning goal: title, how well it sits (bar), what is inside.
function TopicCard({ topic, color, stats }: { topic: Topic; color: string; stats: Stats }) {
  const tasks = stats.ofTopic(topic), words = stats.wordsOf(topic), material = stats.materialOf(topic);
  const tags = [...new Set(tasks.map((t) => t.topic))];
  const rate = stats.rate(topic);
  const { fromPractice, fromSheets } = stats.blocks(topic);
  const block = fromPractice[0]?.tag ?? fromSheets[0];
  const exam = stats.goalsOf(topic).filter((g) => g.targetDate && g.targetDate >= today()).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
  return (
    <CardLink href={`#subjects/${topic.subject}/${topic.id}`} $color={color} $done={topic.status === "done"}>
      <Spread>
        <div>
          <h2><Icon of={Layers} size={24} />{topic.name}</h2>
          <Muted $small>{tags.slice(0, 4).join(" · ") || "Noch keine Übungen"}</Muted>
        </div>
        <RatePill rate={rate} />
      </Spread>
      <Bar percent={rate === null ? 0 : percent(rate)} color={color} />
      <Spread>
        <Meta>
          <span><Icon of={FileText} size={15} />{material.length} Material</span>
          <span><Icon of={PencilLine} size={15} />{plural(tasks.length, "Übung", "Übungen")}</span>
          {words.length > 0 && <span><Icon of={BookOpen} size={15} />{plural(words.length, "Wort", "Wörter")}</span>}
        </Meta>
        {exam && <Pill $tone="warn"><Icon of={ClipboardCheck} size={13} />{examLabel(exam)}</Pill>}
      </Spread>
      {block && <Muted $small><Icon of={TriangleAlert} size={14} /> {block}</Muted>}
    </CardLink>
  );
}

// Earlier topics: one short line each (newest first), folded away. With many, a search field.
function EarlierTopics({ topics, stats, open }: { topics: Topic[]; stats: Stats; open: boolean }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? topics.filter((t) => t.name.toLowerCase().includes(q) || stats.ofTopic(t).some((x) => x.topic.toLowerCase().includes(q))) : topics;
  return (
    <Sheet>
      <Fold label="Frühere Themen" count={topics.length} open={open}>
        <Stack $gap="var(--space-2)">
          <Muted $small>Länger nicht geübt oder abgeschlossen. Ibis nimmt sie zum Wiederholen. Übst du eines, kommt es wieder nach oben.</Muted>
          {topics.length >= LIST_SEARCH_FROM && <input type="search" aria-label="Frühere Themen durchsuchen" placeholder="Thema oder Stichwort suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />}
          <div>
            {shown.map((t) => {
              const n = stats.ofTopic(t).length;
              return (
                <TopicRow key={t.id} href={`#subjects/${t.subject}/${t.id}`}>
                  <Icon of={t.status === "done" ? Archive : Layers} size={20} />
                  <div>
                    <b>{t.name}</b>
                    <Muted $small>{t.status === "done" ? "abgeschlossen" : "ruht"}{stats.lastActive(t) ? ` · zuletzt ${pretty(stats.lastActive(t))}` : ""} · {plural(n, "Übung", "Übungen")}</Muted>
                  </div>
                  <RatePill rate={stats.rate(t)} />
                </TopicRow>
              );
            })}
            {!shown.length && <Muted $small>Nichts gefunden.</Muted>}
          </div>
        </Stack>
      </Fold>
    </Sheet>
  );
}

// ---------- One topic ----------
function TopicPage({ subject, topic }: { subject: Subject; topic: Topic }) {
  const { profile, topics, allTopics, cards, worksheets, inbox, reload } = useKid();
  const stats = useTopicStats();
  const [dialog, setDialog] = useState<"" | "rename" | "merge">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false); // new exercises asked for once on this visit
  const tasks = stats.ofTopic(topic), words = stats.wordsOf(topic), material = stats.materialOf(topic);
  const rate = stats.rate(topic);
  const { fromPractice, fromSheets } = stats.blocks(topic);
  const goals = stats.goalsOf(topic);
  const sheets = worksheets.filter((w) => sheetTopic(allTopics, w)?.id === topic.id); // the one rule for a sheet's topic (shared/topics.ts)
  const others = topics.filter((t) => t.subject === subject.id && t.id !== topic.id);
  const known = words.filter((w) => (cards[w.id]?.box ?? 0) >= 2).length;
  const parts = [...new Set(tasks.map((t) => t.topic))].map((tag) => {
    const own = tasks.filter((t) => t.topic === tag);
    return { tag, count: own.length, rate: solveRate(own, stats.record) };
  }).sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2) || b.count - a.count);
  const title = (jobId: string) => inbox.find((j) => j.id === jobId)?.title;

  const run = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    const r = await work();
    setBusy(false);
    if (failed(r as never)) { setError((r as { error: string }).error); return false; }
    setError("");
    if (done) setNote(done);
    await reload();
    return true;
  };
  const practise = async () => { const e = await startTutor(profile.id, subject.id, undefined, "learn", topic.id); if (e) setError(e); };
  const sheet = () => run(() => ibis.createWorksheet(profile.id, { topicId: topic.id }));
  const exercises = async () => { if (await run(() => ibis.makeExercises(profile.id, subject.id, topic.id), `Ibis macht neue Übungen zu «${topic.name}». Sie kommen in den Eingang.`)) setAsked(true); };
  const making = asked || inbox.some((j) => j.kind === "exercises" && j.status === "running" && canonicalTopic(allTopics, j.topicId)?.id === topic.id);
  const setStatus = (status: "active" | "done") => run(() => ibis.updateTopic(profile.id, topic.id, { status }), status === "done" ? "Abgeschlossen: Ibis nimmt das Thema nur noch zum Wiederholen." : "Das Thema ist wieder aktuell.");
  const move = (materialId: string, to: string) => run(() => ibis.moveMaterial(profile.id, materialId, to), `Verschoben nach «${others.find((t) => t.id === to)?.name}», mit den Übungen und Wörtern.`);

  return (
    <Stack>
      <a href={"#subjects/" + subject.id}>← {subject.name}</a>
      <PlanHead>
        <div>
          <h1>{topic.name}</h1>
          <Muted $small><Dot $color={subject.color} />{subject.name} · {topic.status === "done" ? "abgeschlossen" : stats.isCurrent(topic) ? "aktuell" : "ruht"} · {plural(tasks.length, "Übung", "Übungen")}{words.length ? " · " + plural(words.length, "Wort", "Wörter") : ""} · {material.length} Material</Muted>
        </div>
        <Row>
          <Button onClick={practise} disabled={!tasks.length && !words.length}><Icon of={Sparkles} size={18} /> Mit Ibis üben</Button>
          <Button $variant="ghost" onClick={sheet} disabled={busy || tasks.length < 4}><Icon of={Printer} size={18} /> Arbeitsblatt</Button>
          <Menu label={`Mehr zu ${topic.name}`} items={[
            { label: making ? "Ibis macht schon neue Übungen" : "Neue Übungen machen", icon: WandSparkles, onSelect: exercises, disabled: busy || making || (!tasks.length && !words.length) },
            { label: "Umbenennen", icon: Pencil, onSelect: () => setDialog("rename") },
            topic.status === "done"
              ? { label: "Wieder aktuell", icon: ArchiveRestore, onSelect: () => setStatus("active") }
              : { label: "Abschliessen", icon: Archive, onSelect: () => setStatus("done") },
            { label: "Mit anderem Thema zusammenführen", icon: Merge, onSelect: () => setDialog("merge"), disabled: !others.length },
          ]} />
        </Row>
      </PlanHead>
      {error && <ErrorText role="alert"><Icon of={TriangleAlert} size={14} /> {error}</ErrorText>}
      {note && <Notice><Icon of={Sparkles} /><span>{note}</span></Notice>}

      <TodayColumns>
        <Stack>
          <Sheet>
            <Spread><h2>Was drin ist</h2><Muted $small>richtig beim 1. Versuch</Muted></Spread>
            {parts.length ? (
              <>
                <div>{parts.slice(0, PARTS_SHOWN).map((p) => <Part key={p.tag} {...p} color={subject.color} />)}</div>
                {parts.length > PARTS_SHOWN && <Fold label="Weitere Inhalte" count={parts.length - PARTS_SHOWN}><div>{parts.slice(PARTS_SHOWN).map((p) => <Part key={p.tag} {...p} color={subject.color} />)}</div></Fold>}
              </>
            ) : <Muted>Noch keine Übungen. Lade Material zu diesem Thema hoch.</Muted>}
          </Sheet>

          <Sheet>
            <Spread><h2>Material</h2><Button $variant="ghost" $small onClick={() => goTo("material")}><Icon of={Upload} size={16} /> Hochladen</Button></Spread>
            {material.length ? (
              <div>
                {material.slice().sort((a, b) => b.created.localeCompare(a.created)).map((m) => (
                  <SheetRow key={m.id}>
                    <Icon of={m.source === "text" ? Type : FileText} size={20} />
                    <div>
                      <b>{title(m.jobId) || m.text?.slice(0, 40) || m.file || "Material"}</b>
                      <Muted $small>{new Date(m.created).toLocaleDateString("de-CH")} · {plural(m.tasks, "Übung", "Übungen")}{m.words ? " · " + plural(m.words, "Wort", "Wörter") : ""}{m.status === "waiting" ? " · wartet auf Freigabe" : ""}</Muted>
                    </div>
                    {others.length > 0 && m.status !== "running" && (
                      <div>
                        <Select small auto value="" placeholder="Verschieben" aria-label={`«${title(m.jobId) || "Material"}» in ein anderes Thema verschieben`}
                          options={others.map((t) => ({ value: t.id, label: "→ " + t.name }))} onChange={(to) => move(m.id, to)} />
                      </div>
                    )}
                  </SheetRow>
                ))}
              </div>
            ) : <Muted>Noch kein Material in diesem Thema.</Muted>}
            {others.length > 0 && material.length > 0 && <Muted $small><Icon of={ArrowRightLeft} size={13} /> Gehört etwas zu einem anderen Thema? Verschiebe es, die Übungen und Wörter gehen mit.</Muted>}
          </Sheet>
        </Stack>

        <Stack>
          <Sheet>
            <Spread><h2>Mein Stand</h2><RatePill rate={rate} /></Spread>
            <Bar percent={rate === null ? 0 : percent(rate)} color={subject.color} />
            <Muted $small>{rate === null ? "Übe das Thema einmal, dann siehst du hier, wie gut es sitzt." : "So oft war deine Antwort beim ersten Versuch richtig."}</Muted>
            {words.length > 0 && <>
              <span>Lernkartei: {known} von {words.length} Wörtern sitzen</span>
              <Bar percent={(100 * known) / words.length} color={subject.color} />
            </>}
          </Sheet>
          <Sheet>
            <h2>Stolpersteine</h2>
            {!fromPractice.length && !fromSheets.length && <Muted>Noch keine. Sobald du übst, erkennt Ibis, wo du stolperst.</Muted>}
            {fromPractice.map((m) => <Row key={m.tag}><Pill $tone="bad">{m.n}× beim Üben</Pill><span>{m.tag}</span></Row>)}
            {fromSheets.map((b) => <Row key={b}><Pill $tone="warn">vom Blatt</Pill><span>{b}</span></Row>)}
          </Sheet>
          {goals.map((g) => <GoalCard key={g.id} goal={g} />)}
          <Sheet>
            <h2>Arbeitsblätter</h2>
            {sheets.length ? sheets.map((w) => <WorksheetRow key={w.id} id={w.id} compact />) : <Muted $small>Noch kein Blatt zu diesem Thema. «Arbeitsblatt» oben macht eines nur aus «{topic.name}».</Muted>}
          </Sheet>
        </Stack>
      </TodayColumns>

      {dialog === "rename" && <TopicNameDialog subject={subject} topic={topic} onClose={() => setDialog("")} />}
      {dialog === "merge" && <MergeDialog topic={topic} others={others} onClose={() => setDialog("")} />}
    </Stack>
  );
}

// One line of «Was drin ist». The weakest ones come first, so the kid sees where to work.
const PARTS_SHOWN = 7;
function Part({ tag, count, rate, color }: { tag: string; count: number; rate: number | null; color: string }) {
  return (
    <PartRow>
      <span>{tag}</span>
      {rate === null ? <Muted $small>noch nicht geübt</Muted> : <Bar percent={percent(rate)} color={rate < 0.6 ? "var(--bad)" : color} />}
      <small>{rate === null ? plural(count, "Übung", "Übungen") : `${percent(rate)} % · ${count}`}</small>
    </PartRow>
  );
}

// ---------- Dialogs ----------
function TopicNameDialog({ subject, topic, onClose }: { subject: Subject; topic?: Topic; onClose: () => void }) {
  const { profile, reload } = useKid();
  const [name, setName] = useState(topic?.name ?? "");
  const [error, setError] = useState("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const r = topic ? await ibis.updateTopic(profile.id, topic.id, { name }) : await ibis.addTopic(profile.id, subject.id, name);
    if (failed(r)) return setError(r.error);
    await reload();
    onClose();
    if (!topic) goTo(`subjects/${subject.id}/${r.id}`);
  };
  return (
    <Modal title={topic ? "Thema umbenennen" : `Neues Thema in ${subject.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <Stack $gap="var(--space-3)">
          <Field>Name<input required autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="z.B. Brüche oder Unité 3" /></Field>
          {!topic && <Muted $small>Meistens legt Ibis Themen selbst an, wenn du Material hochlädst.</Muted>}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Row><Button type="submit" disabled={!name.trim()}>{topic ? "Speichern" : "Anlegen"}</Button></Row>
        </Stack>
      </form>
    </Modal>
  );
}

function MergeDialog({ topic, others, onClose }: { topic: Topic; others: Topic[]; onClose: () => void }) {
  const { profile, reload } = useKid();
  const [into, setInto] = useState("");
  const [error, setError] = useState("");
  const target = others.find((t) => t.id === into);
  const merge = async (e: FormEvent) => {
    e.preventDefault();
    const r = await ibis.mergeTopic(profile.id, topic.id, into);
    if (failed(r)) return setError(r.error);
    await reload();
    onClose();
    goTo(`subjects/${topic.subject}/${into}`);
  };
  return (
    <Modal title="Themen zusammenführen" onClose={onClose}>
      <form onSubmit={merge}>
        <Stack $gap="var(--space-3)">
          <Field>«{topic.name}» geht auf in
            <Select value={into} onChange={setInto} placeholder="Thema wählen …" options={others.map((t) => ({ value: t.id, label: t.name }))} />
          </Field>
          {target && <Muted $small>Material, Übungen, Wörter und Blätter von «{topic.name}» kommen zu «{target.name}». Danach gibt es «{topic.name}» nicht mehr.</Muted>}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Row><Button type="submit" disabled={!into}><Icon of={Merge} size={18} />Zusammenführen</Button></Row>
        </Stack>
      </form>
    </Modal>
  );
}
