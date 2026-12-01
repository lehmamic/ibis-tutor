// Subjects.tsx – «Fächer»: all subjects, the topics of one subject, and one topic.
//
//   #subjects                 every subject as a card: its level, its current topics, the next exam
//   #subjects/<subject>       the topics of a subject (current ones, done ones folded away)
//   #subjects/<subject>/<topic>  one topic: how well it sits, what is inside, stumbling blocks, material, sheets
//
// Practising, worksheets and new exercises started on a topic page stay inside that topic.
// Topics are changed by the engine room (ibis.addTopic …, see src/main/topics.ts), never written directly.
import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { failed, type Goal, type Session, type Subject, type Task, type Topic } from "../../../shared/types.ts";
import { daysBetween, inDays, pretty, today } from "../../../shared/dates.ts";
import { stumblingBlocks } from "../../../shared/progress.ts";
import { SUBJECT_COLORS } from "../../../shared/subjectColors.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { Bar, Button, ErrorText, Eyebrow, Field, Muted, Notice, Pill, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes } from "./pages.styled.tsx";
import { Modal } from "../components/Modal.tsx";
import { Menu } from "../components/Menu.tsx";
import { Select } from "../components/Select.tsx";
import { Fold } from "../components/Fold.tsx";
import { WorksheetRow } from "./Plan.tsx";
import { startTutor } from "./Tutor.tsx";
import {
  Archive, ArchiveRestore, ArrowRightLeft, BookOpen, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Icon, Layers, Merge, Pencil,
  PencilLine, Plus, Printer, Sparkles, Target, TriangleAlert, Type, Upload, WandSparkles,
} from "../components/Icon.tsx";
import {
  AddTile, Back, BlockRow, Bento, CardBody, CardTitle, Chip, Chips, Column, Crumbs, Facts, Hero, HeroActions, HeroText, ItemIcon, ItemRow,
  Medallion, PageHead, PartRow, RingBox, RingLabel, SectionHead, StatRow, StatTile, Tile, TileFoot, TileGrid, TileHead, TopicGrid, TopicHead, TopicTile,
} from "./subjects.styled.tsx";

const tint = (color: string) => ({ "--c": color }) as CSSProperties;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const percent = (x: number) => Math.round(x * 100);

// How often each task was right on the first try in the recent sessions.
function taskRecord(sessions: Session[]): Map<string, { right: number; all: number }> {
  const record = new Map<string, { right: number; all: number }>();
  for (const s of sessions) for (const t of s.tasks) {
    if (!t.taskId) continue;
    const r = record.get(t.taskId) ?? { right: 0, all: 0 };
    r.all++;
    if (t.correct) r.right++;
    record.set(t.taskId, r);
  }
  return record;
}
const solveRate = (tasks: Task[], record: Map<string, { right: number; all: number }>): number | null => {
  let right = 0, all = 0;
  for (const t of tasks) { const r = record.get(t.id); if (r) { right += r.right; all += r.all; } }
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
  const { subjects, topics } = useKid();
  const subject = subjects.find((s) => s.id === subjectId);
  const topic = topics.find((t) => t.id === topicId && t.subject === subject?.id);
  if (subject && topic) return <TopicPage key={topic.id} subject={subject} topic={topic} />;
  if (subject) return <SubjectPage key={subject.id} subject={subject} />;
  return <Overview />;
}

// ---------- The mastery ring ----------
function Ring({ value, label, large = false }: { value: number | null; label: string; large?: boolean }) {
  const r = 42, around = 2 * Math.PI * r;
  return (
    <RingBox $large={large} role="img" aria-label={value === null ? `${label}: noch nicht geübt` : `${label}: ${percent(value)} Prozent`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} />
        <circle cx="50" cy="50" r={r} strokeDasharray={around} strokeDashoffset={around * (1 - (value ?? 0))} />
      </svg>
      <RingLabel $large={large} aria-hidden="true">
        <b>{value === null ? "–" : percent(value) + "%"}</b>
        {large && <small>{value === null ? "neu" : "richtig"}</small>}
      </RingLabel>
    </RingBox>
  );
}

// ---------- All subjects ----------
function Overview() {
  const { subjects, topics, tasks, words, goals, saveSubjects } = useKid();
  const [adding, setAdding] = useState(false);
  const allTasks = tasks.length, allTopics = topics.filter((t) => t.status === "active").length;

  return (
    <Stack>
      <PageHead>
        <div>
          <h1>Fächer</h1>
          <Muted>{plural(subjects.length, "Fach", "Fächer")} · {plural(allTopics, "aktuelles Thema", "aktuelle Themen")} · {plural(allTasks, "Übung", "Übungen")}</Muted>
        </div>
      </PageHead>
      <TileGrid>
        {subjects.map((s) => {
          const own = topics.filter((t) => t.subject === s.id);
          const current = own.filter((t) => t.status === "active");
          const exam = nextExam(goals, s.id);
          const n = { tasks: tasks.filter((t) => t.subject === s.id).length, words: words.filter((w) => w.subject === s.id).length };
          return (
            <Tile key={s.id} href={"#subjects/" + s.id} style={tint(s.color)} aria-label={`${s.name}, ${plural(current.length, "aktuelles Thema", "aktuelle Themen")}`}>
              <TileHead>
                <Medallion aria-hidden="true">{s.name.slice(0, 1)}</Medallion>
                <div>
                  <h3>{s.name}</h3>
                  {s.book && <Muted $small>{s.book}</Muted>}
                </div>
                <LevelBoxes title={`Stufe ${s.level} von 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= s.level} />)}</LevelBoxes>
              </TileHead>
              <Chips>
                {current.slice(0, 4).map((t) => <Chip key={t.id} $tone="subject">{t.name}</Chip>)}
                {current.length > 4 && <Chip>+{current.length - 4}</Chip>}
                {!current.length && <Muted $small>Noch keine Themen</Muted>}
              </Chips>
              <TileFoot>
                {n.tasks || n.words || own.length ? (
                  <Facts>
                    <span><Icon of={Layers} size={15} />{plural(own.length, "Thema", "Themen")}</span>
                    <span title="Übungen"><Icon of={PencilLine} size={15} />{n.tasks}</span>
                    {n.words > 0 && <span title="Wörter"><Icon of={BookOpen} size={15} />{n.words}</span>}
                  </Facts>
                ) : <Muted $small><Icon of={Upload} size={14} /> Noch kein Material</Muted>}
                {exam && <Chip $tone="warm"><Icon of={ClipboardCheck} size={14} />{examLabel(exam)}</Chip>}
              </TileFoot>
            </Tile>
          );
        })}
        <AddTile type="button" onClick={() => setAdding(true)}>
          <Icon of={Plus} size={26} />
          <b>Fach hinzufügen</b>
          <span>z.B. Musik oder ein Instrument</span>
        </AddTile>
      </TileGrid>
      {adding && <NewSubject onClose={() => setAdding(false)} onSave={(s) => { saveSubjects([...subjects, s]); setAdding(false); }} />}
    </Stack>
  );
}

function NewSubject({ onClose, onSave }: { onClose: () => void; onSave: (s: Subject) => void }) {
  const [name, setName] = useState("");
  const [book, setBook] = useState("");
  const [color, setColor] = useState<string>(SUBJECT_COLORS.rose);
  return (
    <Modal title="Neues Fach" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ id: "s-" + Date.now().toString(36), name: name.trim() || "Neues Fach", book: book.trim(), color, level: 1, stumblingBlocks: [], material: 0 }); }}>
        <Stack $gap="var(--space-2-5)">
          <Field>Name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="z.B. Musik" /></Field>
          <Field>Lehrmittel (wenn es eines gibt)<input value={book} onChange={(e) => setBook(e.target.value)} /></Field>
          <Field>Farbe<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
          <Muted $small>Danach Material hochladen: Ibis liest die Seiten, findet das Thema und macht daraus Übungen.</Muted>
          <Row><Button type="submit">Hinzufügen</Button></Row>
        </Stack>
      </form>
    </Modal>
  );
}

// ---------- One subject: its topics ----------
function useTopicStats() {
  const { tasks, words, sessions, goals, material, inbox, subjects } = useKid();
  return useMemo(() => {
    const record = taskRecord(sessions);
    const ofTopic = (t: Topic) => tasks.filter((x) => x.topicId === t.id);
    // Stumbling blocks of a topic: mistakes while practising its tasks, and blocks from its material (still current in the subject).
    const blocks = (t: Topic) => {
      const ids = new Set(ofTopic(t).map((x) => x.id));
      const fromPractice = stumblingBlocks(sessions.map((s) => ({ ...s, tasks: s.tasks.filter((x) => x.taskId && ids.has(x.taskId)) })), t.subject);
      const current = new Set(subjects.find((s) => s.id === t.subject)?.stumblingBlocks ?? []);
      const materialIds = new Set(material.filter((m) => m.topicId === t.id).map((m) => m.id));
      const fromSheets = [...new Set(inbox.filter((j) => j.status === "approved" && (j.topicId === t.id || (j.materialId && materialIds.has(j.materialId))))
        .flatMap((j) => j.result?.stumblingBlocks ?? []))].filter((b) => current.has(b));
      return { fromPractice, fromSheets };
    };
    // Goals of a topic: its material was made for the goal, or the goal names the topic or one of its tags.
    const goalsOf = (t: Topic) => {
      const tags = [t.name, ...new Set(ofTopic(t).map((x) => x.topic))].map((x) => x.toLowerCase());
      const viaMaterial = new Set(material.filter((m) => m.topicId === t.id && m.goalId).map((m) => m.goalId));
      return goals.filter((g) => g.status === "active" && g.subject === t.subject &&
        (viaMaterial.has(g.id) || g.topics.some((line) => tags.some((tag) => tag.length > 2 && line.toLowerCase().includes(tag)))));
    };
    return {
      record, ofTopic, blocks, goalsOf,
      wordsOf: (t: Topic) => words.filter((w) => w.topicId === t.id),
      rate: (t: Topic) => solveRate(ofTopic(t), record),
      materialOf: (t: Topic) => material.filter((m) => m.topicId === t.id || (!m.topicId && m.status !== "approved" && inbox.some((j) => j.id === m.jobId && j.topicId === t.id))),
    };
  }, [tasks, words, sessions, goals, material, inbox, subjects]);
}

function SubjectPage({ subject }: { subject: Subject }) {
  const { profile, topics, tasks, words, worksheets, goals, reload } = useKid();
  const stats = useTopicStats();
  const [adding, setAdding] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [making, setMaking] = useState(false);
  const own = topics.filter((t) => t.subject === subject.id);
  const current = own.filter((t) => t.status === "active"), done = own.filter((t) => t.status === "done");
  const sheets = worksheets.filter((w) => w.subject === subject.id && !w.goalId && !w.topicId); // the others are with their goal or topic
  const n = { tasks: tasks.filter((t) => t.subject === subject.id).length, words: words.filter((w) => w.subject === subject.id).length };
  const exam = nextExam(goals, subject.id);
  const makeSheet = async () => {
    setMaking(true);
    const r = await ibis.createWorksheet(profile.id, { subjectId: subject.id });
    setMaking(false);
    setSheetError(failed(r) ? r.error : "");
    reload();
  };

  return (
    <Stack style={tint(subject.color)}>
      <Back href="#subjects"><Icon of={ChevronLeft} size={16} />Alle Fächer</Back>
      <Hero>
        <Medallion $large aria-hidden="true">{subject.name.slice(0, 1)}</Medallion>
        <HeroText>
          <h1>{subject.name}</h1>
          {subject.book && <Muted>{subject.book}</Muted>}
          <StatRow>
            <StatTile><b>{own.length}</b><span>Themen</span></StatTile>
            <StatTile><b>{n.tasks}</b><span>Übungen</span></StatTile>
            {n.words > 0 && <StatTile><b>{n.words}</b><span>Wörter</span></StatTile>}
            <StatTile><b><LevelBoxes title={`Stufe ${subject.level} von 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= subject.level} />)}</LevelBoxes></b><span>Stufe {subject.level} von 5</span></StatTile>
          </StatRow>
        </HeroText>
        <HeroActions>
          <Button onClick={() => setAdding(true)}><Icon of={Plus} size={18} />Thema</Button>
          <Button $variant="ghost" onClick={() => goTo("material")}><Icon of={Upload} size={18} />Material</Button>
        </HeroActions>
      </Hero>

      <SectionHead>
        <h2>Aktuelle Themen</h2>
        <Muted $small>Üben, Blätter und neue Übungen bleiben im Thema.{exam ? ` Nächste Prüfung: ${exam.title}, ${pretty(exam.targetDate!)}.` : ""}</Muted>
      </SectionHead>
      {current.length ? (
        <TopicGrid>{current.map((t) => <TopicCard key={t.id} topic={t} stats={stats} />)}</TopicGrid>
      ) : (
        <Notice><Icon of={Layers} /><span>Noch kein aktuelles Thema. Lade Material hoch: Ibis erkennt das Thema und legt es an. Oder leg selbst eines an.</span></Notice>
      )}
      {done.length > 0 && (
        <Fold label="Abgeschlossen, nur noch zum Wiederholen" count={done.length}>
          <TopicGrid>{done.map((t) => <TopicCard key={t.id} topic={t} stats={stats} />)}</TopicGrid>
        </Fold>
      )}

      <Sheet>
        <CardTitle><h2><Icon of={Printer} size={22} />Gemischtes Arbeitsblatt</h2>
          <Button $variant="ghost" $small disabled={making || n.tasks < 4} onClick={makeSheet}><Icon of={Printer} size={16} />{making ? "Wird erstellt …" : "Blatt erstellen"}</Button>
        </CardTitle>
        <Muted $small>Aufgaben aus dem ganzen Fach. Ein Blatt zu einem Thema machst du auf der Seite des Themas.</Muted>
        {sheetError && <ErrorText role="alert"><Icon of={TriangleAlert} size={14} /> {sheetError}</ErrorText>}
        {sheets.map((w) => <WorksheetRow key={w.id} id={w.id} />)}
      </Sheet>
      {adding && <TopicNameDialog subject={subject} onClose={() => setAdding(false)} />}
    </Stack>
  );
}

type Stats = ReturnType<typeof useTopicStats>;

function TopicCard({ topic, stats }: { topic: Topic; stats: Stats }) {
  const tasks = stats.ofTopic(topic), words = stats.wordsOf(topic), material = stats.materialOf(topic);
  const tags = [...new Set(tasks.map((t) => t.topic))];
  const { fromPractice, fromSheets } = stats.blocks(topic);
  const block = fromPractice[0]?.tag ?? fromSheets[0];
  const exam = stats.goalsOf(topic).filter((g) => g.targetDate && g.targetDate >= today()).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
  return (
    <TopicTile href={`#subjects/${topic.subject}/${topic.id}`} $done={topic.status === "done"}>
      <TopicHead>
        <Stack $gap="var(--space-1)">
          <h3>{topic.name}</h3>
          <Muted $small>{tags.slice(0, 3).join(" · ") || "Noch keine Übungen"}</Muted>
        </Stack>
        <Ring value={stats.rate(topic)} label={topic.name} />
      </TopicHead>
      <Facts>
        <span><Icon of={FileText} size={15} />{plural(material.length, "Material", "Material")}</span>
        <span><Icon of={PencilLine} size={15} />{plural(tasks.length, "Übung", "Übungen")}</span>
        {words.length > 0 && <span><Icon of={BookOpen} size={15} />{plural(words.length, "Wort", "Wörter")}</span>}
      </Facts>
      {(block || exam) && (
        <Chips>
          {exam && <Chip $tone="warm"><Icon of={ClipboardCheck} size={14} />{examLabel(exam)}</Chip>}
          {block && <Chip><Icon of={TriangleAlert} size={14} />{block}</Chip>}
        </Chips>
      )}
    </TopicTile>
  );
}

// ---------- One topic ----------
function TopicPage({ subject, topic }: { subject: Subject; topic: Topic }) {
  const { profile, topics, cards, worksheets, inbox, reload } = useKid();
  const stats = useTopicStats();
  const [dialog, setDialog] = useState<"" | "rename" | "merge">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const tasks = stats.ofTopic(topic), words = stats.wordsOf(topic), material = stats.materialOf(topic);
  const rate = stats.rate(topic);
  const { fromPractice, fromSheets } = stats.blocks(topic);
  const goals = stats.goalsOf(topic);
  const sheets = worksheets.filter((w) => w.topicId === topic.id);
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
  const exercises = () => run(() => ibis.makeExercises(profile.id, subject.id, topic.id), `Ibis macht neue Übungen zu «${topic.name}». Sie kommen in den Eingang${profile ? ", Papa oder Mama gibt sie frei" : ""}.`);
  const setStatus = (status: "active" | "done") => run(() => ibis.updateTopic(profile.id, topic.id, { status }), status === "done" ? "Abgeschlossen: Ibis nimmt das Thema nur noch zum Wiederholen." : "Das Thema ist wieder aktuell.");
  const move = (materialId: string, to: string) => run(() => ibis.moveMaterial(profile.id, materialId, to), `Verschoben nach «${others.find((t) => t.id === to)?.name}», mit den Übungen und Wörtern.`);

  return (
    <Stack style={tint(subject.color)}>
      <Crumbs aria-label="Pfad">
        <a href="#subjects">Fächer</a><Icon of={ChevronRight} size={14} /><a href={"#subjects/" + subject.id}>{subject.name}</a>
      </Crumbs>
      <Hero>
        <Ring value={rate} label="So sicher sitzt das Thema" large />
        <HeroText>
          <Eyebrow>{subject.name}</Eyebrow>
          <h1>{topic.name}</h1>
          <Row>
            {topic.status === "done" ? <Pill $tone="past">abgeschlossen</Pill> : <Pill>aktuell</Pill>}
            {goals.map((g) => <Pill key={g.id} $tone="warn"><Icon of={g.kind === "exam" ? ClipboardCheck : Target} size={13} />{g.title}{g.targetDate ? " · " + inDays(daysBetween(today(), g.targetDate)) : ""}</Pill>)}
          </Row>
          <Facts>
            <span><Icon of={PencilLine} size={15} />{plural(tasks.length, "Übung", "Übungen")}</span>
            {words.length > 0 && <span><Icon of={BookOpen} size={15} />{plural(words.length, "Wort", "Wörter")}</span>}
            <span><Icon of={FileText} size={15} />{plural(material.length, "Material", "Material")}</span>
          </Facts>
        </HeroText>
        <HeroActions>
          <Button onClick={practise} disabled={!tasks.length && !words.length}><Icon of={Sparkles} size={18} />Mit Ibis üben</Button>
          <Button $variant="ghost" onClick={sheet} disabled={busy || tasks.length < 4}><Icon of={Printer} size={18} />Arbeitsblatt</Button>
          <Menu label={`Mehr zu ${topic.name}`} items={[
            { label: "Neue Übungen machen", icon: WandSparkles, onSelect: exercises, disabled: !tasks.length && !words.length },
            { label: "Umbenennen", icon: Pencil, onSelect: () => setDialog("rename") },
            topic.status === "done"
              ? { label: "Wieder aktuell", icon: ArchiveRestore, onSelect: () => setStatus("active") }
              : { label: "Abschliessen", icon: Archive, onSelect: () => setStatus("done") },
            { label: "Mit anderem Thema zusammenführen", icon: Merge, onSelect: () => setDialog("merge"), disabled: !others.length },
          ]} />
        </HeroActions>
      </Hero>
      {error && <ErrorText role="alert"><Icon of={TriangleAlert} size={14} /> {error}</ErrorText>}
      {note && <Notice><Icon of={Sparkles} /><span>{note}</span></Notice>}

      <Bento>
        <Sheet data-span="7">
          <CardTitle><h2><Icon of={Layers} size={22} />Was drin ist</h2><Muted $small>richtig beim 1. Versuch</Muted></CardTitle>
          {parts.length ? (
            <>
              <CardBody>{parts.slice(0, PARTS_SHOWN).map((p) => <Part key={p.tag} {...p} />)}</CardBody>
              {parts.length > PARTS_SHOWN && <Fold label="Weitere Inhalte" count={parts.length - PARTS_SHOWN}><CardBody>{parts.slice(PARTS_SHOWN).map((p) => <Part key={p.tag} {...p} />)}</CardBody></Fold>}
            </>
          ) : <Muted>Noch keine Übungen. Lade Material zu diesem Thema hoch.</Muted>}
        </Sheet>

        <Column data-span="5">
          <Sheet>
            <CardTitle><h2><Icon of={TriangleAlert} size={22} />Stolpersteine</h2></CardTitle>
            {!fromPractice.length && !fromSheets.length && <Muted>Noch keine. Sobald du übst, erkennt Ibis, wo du stolperst.</Muted>}
            {fromPractice.map((m) => <BlockRow key={m.tag}><Pill $tone="bad">{m.n}× beim Üben</Pill><span>{m.tag}</span></BlockRow>)}
            {fromSheets.map((b) => <BlockRow key={b}><Pill $tone="warn">vom Blatt</Pill><span>{b}</span></BlockRow>)}
          </Sheet>
          {words.length > 0 && (
            <Sheet>
              <CardTitle><h2><Icon of={BookOpen} size={22} />Lernkartei</h2><Muted $small>{known} von {words.length} sitzen</Muted></CardTitle>
              <Bar percent={(100 * known) / words.length} color="var(--c)" />
            </Sheet>
          )}
        </Column>

        <Sheet data-span="7">
          <CardTitle><h2><Icon of={FileText} size={22} />Material</h2><Button $variant="ghost" $small onClick={() => goTo("material")}><Icon of={Upload} size={16} />Hochladen</Button></CardTitle>
          {material.length ? (
            <CardBody>
              {material.slice().sort((a, b) => b.created.localeCompare(a.created)).map((m) => (
                <ItemRow key={m.id}>
                  <ItemIcon><Icon of={m.source === "text" ? Type : FileText} size={20} /></ItemIcon>
                  <div>
                    <b>{title(m.jobId) || m.text?.slice(0, 40) || m.file || "Material"}</b>
                    <Muted $small>{new Date(m.created).toLocaleDateString("de-CH")} · {plural(m.tasks, "Übung", "Übungen")}{m.words ? " · " + plural(m.words, "Wort", "Wörter") : ""}{m.status === "waiting" ? " · wartet auf Freigabe" : ""}</Muted>
                  </div>
                  {others.length > 0 && m.status !== "running" && (
                    <Select small auto value="" placeholder="Verschieben" aria-label={`«${title(m.jobId) || "Material"}» in ein anderes Thema verschieben`}
                      options={others.map((t) => ({ value: t.id, label: "→ " + t.name }))} onChange={(to) => move(m.id, to)} />
                  )}
                </ItemRow>
              ))}
            </CardBody>
          ) : <Muted>Noch kein Material in diesem Thema.</Muted>}
          {others.length > 0 && material.length > 0 && <Muted $small><Icon of={ArrowRightLeft} size={13} /> Gehört etwas zu einem anderen Thema? Verschiebe es, die Übungen und Wörter gehen mit.</Muted>}
        </Sheet>

        <Column data-span="5">
          <Sheet>
            <CardTitle><h2><Icon of={Printer} size={22} />Arbeitsblätter</h2></CardTitle>
            {sheets.length ? sheets.map((w) => <WorksheetRow key={w.id} id={w.id} compact />) : <Muted $small>Noch kein Blatt zu diesem Thema. «Arbeitsblatt» oben macht eines nur aus «{topic.name}».</Muted>}
          </Sheet>
          {goals.length > 0 && (
            <Sheet>
              <CardTitle><h2><Icon of={Target} size={22} />Lernziele</h2><a href="#plan">Lernplan</a></CardTitle>
              {goals.map((g) => (
                <BlockRow key={g.id}>
                  <Icon of={g.kind === "exam" ? ClipboardCheck : Target} size={18} />
                  <span><b>{g.title}</b><Muted $small>{g.targetDate ? `${pretty(g.targetDate)} (${inDays(daysBetween(today(), g.targetDate))})` : "ohne Termin"}</Muted></span>
                </BlockRow>
              ))}
            </Sheet>
          )}
        </Column>
      </Bento>

      {dialog === "rename" && <TopicNameDialog subject={subject} topic={topic} onClose={() => setDialog("")} />}
      {dialog === "merge" && <MergeDialog topic={topic} others={others} onClose={() => setDialog("")} />}
    </Stack>
  );
}

// One line of «Was drin ist». The weakest ones come first, so the kid sees where to work.
const PARTS_SHOWN = 7;
function Part({ tag, count, rate }: { tag: string; count: number; rate: number | null }) {
  return (
    <PartRow>
      <span>{tag}</span>
      {rate === null ? <Muted $small>noch nicht geübt</Muted> : <Bar percent={percent(rate)} color={rate < 0.6 ? "var(--bad)" : "var(--c)"} />}
      <small>{rate === null ? plural(count, "Übung", "Übungen") : `${percent(rate)}% · ${count}`}</small>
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
