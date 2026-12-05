// Practice.tsx – Practise! Choose a learning goal or a topic (or the whole subject), then with Ibis (Claude leads,
// see Tutor.tsx), or alone: mixed exercises or the flashcards.
//
// How practising alone works (also the fallback when Claude Code is not there):
//  • The level adapts: 2 right in a row → harder, 2 wrong in a row → easier.
//  • You get 2 tries. After a wrong try, Ibis says what exactly is wrong (accent missing …).
//  • Stars: 15 for right on the first try, 8 on the second.
//  • At the end the session is saved; mistakes show up as stumbling blocks.
import { useEffect, useRef, useState } from "react";
import type { Goal, PracticeStart, Session, SessionTask, Subject, Task, Topic } from "../../../shared/types.ts";
import { failed } from "../../../shared/types.ts";
import { goTo, ibis, ibisPageName, useKid } from "../store.tsx";
import { Ibis, Graphic } from "../components/Pictures.tsx";
import { Bar, Button, Dot, Eyebrow, Grid, Muted, Notice, Pill, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes, PlanHead, SubjectCard } from "./pages.styled.tsx";
import { TitleDot, TopicRow } from "./subjects.styled.tsx";
import { Fold } from "../components/Fold.tsx";
import { ScopePath, scopeHref, useGoalTopics } from "../components/Topics.tsx";
import { useTopicStats, type TopicStats } from "../topicStats.ts";
import { ACCENTS, Accents, Choices, Feedback, Progress, QuestionText, FocusTitle, RateLine, SubjectBand, Tile, TileAction, TileGrid } from "./practice.styled.tsx";
import { checkNumber, checkWord, type CheckResult } from "../../../shared/check.ts";
import { daysBetween, inDays, pretty, today } from "../../../shared/dates.ts";
import { dueWords, nextDifficulty, starsFor } from "../../../shared/progress.ts";
import { pickTasks, wordTask } from "../../../shared/content.ts";
import { startWith } from "./Tutor.tsx";
import { canonicalTopic, liveScope, practiceScope, scopeEnough, scopeItems, scopeWays } from "../../../shared/topics.ts";
import { ALONE_KINDS } from "../../../shared/plan.ts";
import { Archive, ArrowRight, CalendarDays, ClipboardCheck, Icon, Layers, Lightbulb, MessageCircleQuestion, Sparkles, Star, Target } from "../components/Icon.tsx";

const ROUND = 8;
const RESTING_TILES = 3; // topics shown as tiles when none of a subject is current

// #practice                     what to practise: the learning goals, then each subject with its topics
// #practice/<subject>           the whole subject
// #practice/<subject>/<focus>   a plan step, a learning goal or a topic (the id says which)
// A focus page practises its scope (shared/topics.ts): a step's topic, else its goal's topics; a goal's topics; a
// topic. With Ibis or alone; alone ticks a step off when its kind can be done alone (ALONE_KINDS). The scope is
// never widened by itself: «Diesmal ganzes Fach» is the kid's choice.
export function Practice({ subjectId, focus }: { subjectId?: string; focus?: string }) {
  const { profile, subjects, tasks, words, plan, goals, allTopics } = useKid();
  const [mode, setMode] = useState<"mixed" | "flashcards" | null>(null);
  const [error, setError] = useState("");
  const [wide, setWide] = useState(false); // the kid chose the whole subject this once, for the ways that are too thin
  // The focus is looked up in every subject: a goal moved to another subject, or a merged topic, leads on to where
  // it is now. A focus that is gone says so: it never becomes the whole subject by itself.
  const step = focus ? plan.find((s) => s.id === focus) : undefined;
  const goal = focus && !step ? goals.find((g) => g.id === focus && g.status === "active") : undefined;
  const topic = focus && !step && !goal ? canonicalTopic(allTopics, focus) : undefined; // a merged topic leads to the one that took over
  const at = step?.subject ?? goal?.subject ?? topic?.subject ?? subjectId;
  const here = step?.id ?? goal?.id ?? topic?.id;
  useEffect(() => { if (here && (at !== subjectId || here !== focus)) goTo(`practice/${at}/${here}`); }, [at, here, subjectId, focus]);
  const subject = subjects.find((s) => s.id === at);
  const scope = step ? practiceScope(allTopics, step, goals.find((g) => g.id === step.goalId))
    : goal ? practiceScope(allTopics, undefined, goal) : topic ? [topic.id] : [];
  const n = <T extends { subject: string; topicId?: string }>(s: string[], items: T[]) => (subject ? scopeItems(allTopics, subject.id, s, items).length : 0);
  // Each way by the same rule as its start and as the step card (shared/topics.ts, scopeWays): with Ibis (the step's
  // way), mixed (tasks), flashcards (words). «ganzes Fach» is offered and widens only where the subject has enough.
  const use = step?.kind === "flashcards" ? "flashcards" : "screen";
  const check = scopeWays(allTopics, at ?? "", scope, { ibis: use, mixed: "mixed", flashcards: "flashcards" }, tasks, words);
  const thin = { ibis: check.ibis.widen, mixed: check.mixed.widen, flashcards: check.flashcards.widen };
  const scopeFor = (way: keyof typeof thin) => (wide && thin[way] ? [] : scope); // «ganzes Fach» widens only a thin way
  const withIbis = async (start: PracticeStart) => setError((await startWith(profile.id, start)) || "");
  const tickable = !!step && ALONE_KINDS.includes(step.kind);
  if (focus && !here) return (
    <Stack>
      <a href="#practice">← Üben</a>
      <Notice $tone="warm">Das gibt es nicht mehr: Das Ziel ist erledigt oder gelöscht, oder das Thema wurde entfernt. <a href="#practice">Wähl auf «Üben» etwas Neues.</a></Notice>
    </Stack>
  );
  if (subject && mode) return <Round key={subject.id + mode} subject={subject} mode={mode} stepId={tickable ? step!.id : undefined} goalId={wide && thin[mode] ? undefined : step?.goalId ?? goal?.id} scope={scopeFor(mode)} onEnd={() => setMode(null)} />;

  if (subject) {
    const hasTasks = n(scopeFor("mixed"), tasks) > 0, hasWords = n(scopeFor("flashcards"), words) > 0;
    const ibisOk = scopeEnough(use, n(scopeFor("ibis"), tasks), n(scopeFor("ibis"), words)); // the same rule as the start (host.ts)
    const names = scope.map((id) => allTopics.find((t) => t.id === id)?.name).filter(Boolean).join(", ");
    const anyThin = thin.ibis || thin.mixed || thin.flashcards;
    const subjectEmpty = !scopeEnough(use, n([], tasks), n([], words)); // the whole subject has nothing for this way either
    const ibisStart: PracticeStart = step ? { stepId: step.id, mode: step.kind === "practiceTest" ? "test" : "learn" }
      : goal ? { goalId: goal.id } : topic ? { topicId: topic.id } : { subjectId: subject.id };
    const title = step ? step.title : goal ? goal.title : topic ? topic.name : subject.name + " üben";
    return (
      <Stack>
        <a href={step ? "#overview" : "#practice"}>{step ? "← Heute" : "← Üben"}</a>
        <div>
          <FocusTitle><TitleDot $color={subject.color} />{title}</FocusTitle>
          {(step || goal || topic) && <Muted><ScopePath subject={subject} scope={topic ? [] : scope} whole={!topic} /></Muted>}
        </div>
        <Grid $min="220px">
          <SubjectCard disabled={!ibisOk} onClick={() => withIbis({ ...ibisStart, ...(wide && thin.ibis ? { wholeSubject: true } : {}) })}><h3><Icon of={Sparkles} size={20} /> Mit Ibis üben</h3><Muted $small>Ibis führt dich durch die Übung und hilft, wenn du feststeckst.</Muted></SubjectCard>
          <SubjectCard disabled={!hasTasks} onClick={() => setMode("mixed")}><h3>Gemischt üben</h3><Muted $small>{ROUND} Aufgaben, passt sich deiner Stufe an</Muted></SubjectCard>
          <SubjectCard disabled={!hasWords} onClick={() => setMode("flashcards")}><h3>Lernkartei</h3><Muted $small>10 Wörter. Was du nicht weisst, kommt bald wieder.</Muted></SubjectCard>
        </Grid>
        {error && <Notice $tone="warm">{error}</Notice>}
        {/* every way the page shows has its own check (thin); «ganzes Fach» widens only the thin ones (scopeFor) */}
        {anyThin && (wide
          ? <Muted $small role="status">{thin.ibis ? "Diesmal übst du das ganze Fach." : "Was zu den Themen fehlt, übst du diesmal im ganzen Fach."} <Button $small $variant="quiet" onClick={() => setWide(false)}>Doch nicht</Button></Muted>
          : <Notice $tone="warm">Zu «{names}» gibt es noch {thin.mixed && thin.flashcards ? "nichts zum Üben" : thin.mixed ? "keine Aufgaben" : "keine Wörter für die Lernkartei"}. Lass auf der <a href={scopeHref(subject.id, scope)}>{scope.length === 1 ? "Themenseite" : "Fachseite"}</a> neue Übungen machen, oder <Button $small $variant="ghost" onClick={() => setWide(true)}>übe diesmal das ganze Fach</Button></Notice>)}
        {subjectEmpty && <Notice $tone="warm">Für dieses Fach gibt es noch nichts zum Üben. <a href="#material">Lade Material hoch</a>.</Notice>}
      </Stack>
    );
  }
  return <Overview onIbis={() => withIbis({})} error={error} />;
}

// ---------- What to practise: the learning goals, then each subject with its topics ----------
function Overview({ onIbis, error }: { onIbis: () => void; error: string }) {
  const { subjects, topics, tasks, words, goals } = useKid();
  const stats = useTopicStats();
  const hasContent = (id: string) => tasks.some((t) => t.subject === id) || words.some((w) => w.subject === id);
  const shown = subjects.filter((s) => hasContent(s.id) || topics.some((t) => t.subject === s.id));
  // goals soonest first; goals without a date after them
  const active = goals.filter((g) => g.status === "active" && subjects.some((s) => s.id === g.subject))
    .sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"));
  return (
    <Stack $gap="var(--space-6)">
      <PlanHead>
        <div>
          <h1>Üben</h1>
          <Muted $small>Wähl ein Ziel oder ein Thema. Dann übst du nur, was dazugehört.</Muted>
        </div>
        {shown.some((s) => hasContent(s.id)) && <Button onClick={onIbis}><Icon of={Sparkles} size={18} /> Ibis, was übe ich heute?</Button>}
      </PlanHead>
      {error && <Notice $tone="warm">{error}</Notice>}
      {!shown.length && <Notice $tone="warm">Noch keine Übungen. Lade ein Foto aus deinem Heft hoch, dann macht Ibis Übungen daraus. <a href="#material">Material hochladen</a></Notice>}

      {active.length > 0 && (
        <Stack $gap="var(--space-3)">
          <h2>Für deine Ziele</h2>
          <TileGrid>{active.map((g) => <GoalTile key={g.id} goal={g} />)}</TileGrid>
        </Stack>
      )}

      <Stack $gap="var(--space-5)">
        {shown.map((s) => {
          const own = topics.filter((t) => t.subject === s.id);
          const recent = own.filter(stats.isCurrent).sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)));
          // the current topics as tiles; when none is current (after the holidays), the last few active ones,
          // so there is always something to choose. Everything else stays in the fold.
          const tiles = recent.length ? recent : own.filter((t) => t.status === "active").sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a))).slice(0, RESTING_TILES);
          const earlier = own.filter((t) => !tiles.includes(t)).sort((a, b) => a.name.localeCompare(b.name, "de"));
          return (
            <SubjectBand key={s.id} aria-label={s.name}>
              <header>
                <h2><TitleDot $color={s.color} />{s.name} <LevelBoxes title={`Stufe ${s.level} von 5`} aria-label={`Stufe ${s.level} von 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= s.level} />)}</LevelBoxes></h2>
                {hasContent(s.id) && <Button $small $variant="ghost" onClick={() => goTo("practice/" + s.id)}>Ganzes Fach üben <Icon of={ArrowRight} size={16} /></Button>}
              </header>
              {tiles.length > 0 && <TileGrid>{tiles.map((t) => <TopicTile key={t.id} topic={t} color={s.color} stats={stats} />)}</TileGrid>}
              {earlier.length > 0 && (
                <Fold label="Frühere Themen zum Wiederholen" count={earlier.length}>
                  <div>{earlier.map((t) => <EarlierTopic key={t.id} topic={t} stats={stats} />)}</div>
                </Fold>
              )}
            </SubjectBand>
          );
        })}
      </Stack>
    </Stack>
  );
}

// A learning goal: practises its topics mixed (the whole subject when it has none).
function GoalTile({ goal }: { goal: Goal }) {
  const { subjects, tasks, words, allTopics } = useKid();
  const subject = subjects.find((s) => s.id === goal.subject)!;
  const topics = useGoalTopics(goal);
  const scope = topics.map((t) => t.id);
  const empty = !scopeItems(allTopics, goal.subject, scope, tasks).length && !scopeItems(allTopics, goal.subject, scope, words).length;
  const days = goal.targetDate ? daysBetween(today(), goal.targetDate) : null;
  return (
    <Tile href={`#practice/${goal.subject}/${goal.id}`} $color={subject.color}>
      <Spread>
        <h3><Icon of={goal.kind === "exam" ? ClipboardCheck : Target} size={20} />{goal.title}</h3>
      </Spread>
      <p><Dot $color={subject.color} />{subject.name} › {topics.length ? topics.map((t) => t.name).join(", ") : "ganzes Fach"}</p>
      {days !== null && (
        <Row><Pill $tone={goal.kind === "exam" ? "warn" : "past"}>
          <Icon of={goal.kind === "exam" ? ClipboardCheck : CalendarDays} size={13} />{goal.kind === "exam" ? "Prüfung " + inDays(days) : "bis " + pretty(goal.targetDate!)}
        </Pill></Row>
      )}
      {empty && <TileAction $muted>Noch nichts zum Üben</TileAction>}
    </Tile>
  );
}

// A topic: how much is in it and how well it sits. Without anything to practise, it leads to its topic page,
// where Ibis can make exercises.
function TopicTile({ topic, color, stats }: { topic: Topic; color: string; stats: TopicStats }) {
  const nTasks = stats.ofTopic(topic).length, nWords = stats.wordsOf(topic).length;
  const rate = stats.rate(topic);
  const empty = !nTasks && !nWords;
  const exam = stats.goalsOf(topic).filter((g) => g.kind === "exam" && g.targetDate && g.targetDate >= today()).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
  return (
    <Tile href={empty ? `#subjects/${topic.subject}/${topic.id}` : `#practice/${topic.subject}/${topic.id}`} $color={color}>
      <h3>{topic.name}</h3>
      <p>{empty ? "Noch nichts zum Üben" : [nTasks && `${nTasks} ${nTasks === 1 ? "Übung" : "Übungen"}`, nWords && `${nWords} ${nWords === 1 ? "Wort" : "Wörter"}`].filter(Boolean).join(" · ")}</p>
      {exam && <Row><Pill $tone="warn"><Icon of={ClipboardCheck} size={13} />{exam.title} · {inDays(daysBetween(today(), exam.targetDate!))}</Pill></Row>}
      {empty ? <TileAction>Übungen machen lassen <Icon of={ArrowRight} size={15} /></TileAction> : <RateLine>
        {rate === null ? <><Bar percent={0} color={color} /><small>noch nicht geübt</small></>
          : <><Bar percent={Math.round(rate * 100)} color={color} /><small>{Math.round(rate * 100)} % richtig</small></>}
      </RateLine>}
    </Tile>
  );
}

// An earlier topic (not current, or done): one line in the fold.
function EarlierTopic({ topic, stats }: { topic: Topic; stats: TopicStats }) {
  const n = stats.ofTopic(topic).length + stats.wordsOf(topic).length;
  const rate = stats.rate(topic);
  return (
    <TopicRow href={n ? `#practice/${topic.subject}/${topic.id}` : `#subjects/${topic.subject}/${topic.id}`}>
      <Icon of={topic.status === "done" ? Archive : Layers} size={18} />
      <div><b>{topic.name}</b><Muted $small>{topic.status === "done" ? "abgeschlossen" : "ruht"} · {n ? `${n} zum Üben` : "noch nichts zum Üben"}</Muted></div>
      <Muted $small>{rate === null ? "" : Math.round(rate * 100) + " % richtig"}</Muted>
    </TopicRow>
  );
}

function Round({ subject, mode, stepId, goalId, scope, onEnd }: { subject: Subject; mode: "mixed" | "flashcards"; stepId?: string; goalId?: string; scope: string[]; onEnd: () => void }) {
  const { profile, setProfile, tasks, words, cards, allTopics, reload } = useKid();
  // Only the step's scope (never widened by itself: the page offers the whole subject when the scope is empty).
  const pool = <T extends { subject: string; topicId?: string }>(all: T[]): T[] => scopeItems(allTopics, subject.id, scope, all);
  // The list of tasks is chosen once, when the round starts.
  const [list, setList] = useState<Task[]>(() => mode === "flashcards"
    ? dueWords(pool(words), cards, today(), 10, daysBetween).map(wordTask)
    : pickTasks(pool(tasks), subject.level, ROUND));
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [state, setState] = useState<"ask" | "retry" | "right" | "shown">("ask");
  const [answer, setAnswer] = useState("");
  const [lastCheck, setLastCheck] = useState<CheckResult | null>(null);
  const [results, setResults] = useState<SessionTask[]>([]);
  const [level, setLevel] = useState(subject.level);
  const [levelNote, setLevelNote] = useState("");
  const [stars, setStars] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [saved, setSaved] = useState(false);

  const task = list[index];
  const finished = index >= list.length;

  // The engine room saves the session, the flashcard boxes and the level (practiceResult.ts).
  // Saved by itself: when the round is done, or when the kid leaves it halfway (what was answered counts).
  const save = (all: SessionTask[], whole: boolean) => ibis.saveSession(profile.id, {
    subject: subject.id, mode: mode === "flashcards" ? "flashcards" : "mixed", date: new Date().toISOString(),
    total: all.length, correct: all.filter((r) => r.correct).length, stars, tasks: all, ...(stepId && whole ? { stepId } : {}),
    ...(goalId ? { goalId } : {}), ...(scope.length === 1 ? { topicId: scope[0] } : {}), // as a practice with Ibis saves it (practice.ts, saveRuns)
  }, level !== subject.level ? level : undefined);
  const unsaved = useRef<null | (() => void)>(null);
  unsaved.current = results.length && !saved ? () => { void save(results, false).then(() => reload()); } : null;
  useEffect(() => {
    const leave = () => { unsaved.current?.(); unsaved.current = null; }; // closing the window runs no React cleanup
    window.addEventListener("beforeunload", leave);
    return () => { window.removeEventListener("beforeunload", leave); leave(); };
  }, []);

  async function finish() {
    setSaved(true);
    const p = await save(results, true);
    if (stepId) await ibis.updateStep(profile.id, stepId, { status: "done" });
    if (!failed(p)) setProfile(p);
    await reload();
  }
  useEffect(() => { if (finished && results.length && !saved) void finish(); }, [finished]);

  function check(given: string) {
    if (task.kind !== "choice" && !given.trim()) { setLastCheck({ ok: false, hint: "Schreib etwas hin, auch wenn du unsicher bist." }); return; } // no try used
    const result = task.kind === "choice" ? { ok: given === task.solutions[0] } : task.kind === "number" ? checkNumber(given, task.solutions[0]) : checkWord(given, task.solutions);
    const attempt = attempts + 1;
    setAttempts(attempt);
    setLastCheck(result);
    if (!result.ok && attempt < 2) { setState("retry"); return; }
    const correct = result.ok && attempt === 1;
    setState(result.ok ? "right" : "shown");
    setStars((s) => s + (result.ok ? starsFor(attempt) : 0));
    // The mistake tag says what kind of mistake it was (e.g. "Akzent"). It becomes a stumbling block.
    const record: SessionTask = { topic: task.topic, level: task.level, correct, attempts: attempt, tag: correct ? undefined : lastCheck?.tag || result.tag || task.topic, wordId: task.wordId, taskId: task.wordId ? undefined : task.id };
    const all = [...results, record];
    setResults(all);
    if (mode === "flashcards" && !correct && task.wordId && !list.slice(index + 1).some((t) => t.wordId === task.wordId)) setList([...list, task]); // once more at the end
    if (mode === "mixed") {
      const change = nextDifficulty(level, all.slice(-2).map((r) => r.correct));
      setLevel(change.level);
      setLevelNote(change.up ? "⬆️ Stark! Jetzt wird es etwas schwieriger." : change.down ? "Wir machen es etwas leichter. Kein Problem!" : "");
    }
  }

  function next() {
    setIndex(index + 1); setAttempts(0); setState("ask"); setAnswer(""); setLastCheck(null); setShowHint(false);
  }

  if (!list.length) return <Notice $tone="warm">Hier gibt es noch nichts zu üben. <Button $small $variant="ghost" onClick={onEnd}>Zurück</Button></Notice>;

  if (finished) {
    const right = results.filter((r) => r.correct).length;
    return (
      <Sheet style={{ maxWidth: 640 }}>
        <Row><Ibis size={56} /><div><Eyebrow>Geschafft</Eyebrow><h2>{right} von {results.length} beim ersten Versuch</h2></div></Row>
        <p style={{ color: "var(--orange)", fontWeight: 700 }}><Icon of={Star} size={18} /> +{stars} Sterne</p>
        <Muted>Ibis merkt sich deine Fehler und bringt sie bald wieder. So bleiben sie hängen.</Muted>
        <Row>
          <Button onClick={() => goTo("overview")}>Zur Übersicht</Button>
          <Button $variant="ghost" onClick={onEnd}>Nochmals</Button>
        </Row>
      </Sheet>
    );
  }

  const locked = state === "right" || state === "shown";
  return (
    <Sheet style={{ maxWidth: 680 }}>
      <Progress aria-hidden="true">{list.map((_, i) => <i key={i} data-state={i < results.length ? (results[i].correct ? "ok" : "no") : i === index ? "now" : ""} />)}</Progress>
      <Spread>
        <Eyebrow>Aufgabe {index + 1} von {list.length} · {task.topic}</Eyebrow>
        {mode === "mixed" && <LevelBoxes title={"Stufe " + task.level}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= task.level} />)}</LevelBoxes>}
      </Spread>
      {levelNote && state === "ask" && <Notice $tone="warm">{levelNote}</Notice>}
      <QuestionText>{task.question.map((part, i) => (typeof part === "string" ? part : <span key={i} className="big" lang={part.lang}>{part.big}</span>))}</QuestionText>
      {task.graphic && <Graphic graphic={task.graphic} />}

      {task.kind === "choice" ? (
        <Choices>{task.choices?.map((c) => <button key={c} type="button" disabled={locked} onClick={() => check(c)}>{c}</button>)}</Choices>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (!locked) check(answer); }}>
          <Stack $gap="8px">
            <Row>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input autoFocus value={answer} disabled={locked} onChange={(e) => setAnswer(e.target.value)} aria-label="Antwort" autoComplete="off" spellCheck={false}
                  inputMode={task.kind === "number" ? "decimal" : "text"} />
              </div>
              {!locked && <Button type="submit">Prüfen</Button>}
            </Row>
            {task.kind === "word" && !locked && (
              <Accents role="group" aria-label="Sonderzeichen">
                {ACCENTS.map((ch) => (
                  <button key={ch} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setAnswer(answer + ch)}>{ch}</button>
                ))}
              </Accents>
            )}
          </Stack>
        </form>
      )}

      {showHint && <Muted><Icon of={Lightbulb} size={16} /> {task.hint}</Muted>}
      {state === "retry" && <Feedback $ok={false}><strong>Noch nicht ganz.</strong><span>{lastCheck?.hint || "Schau nochmals genau hin und versuch es ein zweites Mal."}</span></Feedback>}
      {state === "ask" && lastCheck?.hint && <Muted>{lastCheck.hint}</Muted>}
      {state === "right" && <Feedback $ok><strong>Richtig! +{starsFor(attempts)} Sterne</strong><span>{task.explain}</span></Feedback>}
      {state === "shown" && <Feedback $ok={false}><strong>Lösung: {task.solutions[0]}</strong><span>{task.explain}</span></Feedback>}

      <Row>
        {locked && <Button autoFocus onClick={next}>{index + 1 >= list.length ? "Fertig" : "Weiter"}</Button>}
        {!locked && !showHint && task.hint && <Button $variant="ghost" onClick={() => setShowHint(true)}><Icon of={Lightbulb} size={18} /> Tipp</Button>}
        <Button $variant="ghost" onClick={() => ibis.ibisSay(profile.id, `Ich verstehe diese Aufgabe nicht: «${task.question.map((p) => (typeof p === "string" ? p : p.big)).join("")}». Erklär sie mir anders, ohne die Lösung zu verraten.`, ibisPageName("practice"))}>
          <Icon of={MessageCircleQuestion} size={18} /> Ich verstehe es nicht
        </Button>
      </Row>
    </Sheet>
  );
}
