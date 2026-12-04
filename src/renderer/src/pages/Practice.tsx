// Practice.tsx – Practise! With Ibis (Claude leads, see Tutor.tsx), or alone: mixed exercises or the flashcards.
//
// How practising alone works (also the fallback when Claude Code is not there):
//  • The level adapts: 2 right in a row → harder, 2 wrong in a row → easier.
//  • You get 2 tries. After a wrong try, Ibis says what exactly is wrong (accent missing …).
//  • Stars: 15 for right on the first try, 8 on the second.
//  • At the end the session is saved; mistakes show up as stumbling blocks.
import { useEffect, useRef, useState } from "react";
import type { Session, SessionTask, Subject, Task } from "../../../shared/types.ts";
import { failed } from "../../../shared/types.ts";
import { goTo, ibis, ibisPageName, useKid } from "../store.tsx";
import { Ibis, Graphic } from "../components/Pictures.tsx";
import { Button, Dot, Eyebrow, Grid, Muted, Notice, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes, SubjectCard } from "./pages.styled.tsx";
import { ACCENTS, Accents, Choices, Feedback, Progress, QuestionText } from "./practice.styled.tsx";
import { checkNumber, checkWord, type CheckResult } from "../../../shared/check.ts";
import { daysBetween, today } from "../../../shared/dates.ts";
import { dueWords, nextDifficulty, starsFor } from "../../../shared/progress.ts";
import { pickTasks, wordTask } from "../../../shared/content.ts";
import { startTutor } from "./Tutor.tsx";
import { liveScope, practiceScope, scopeEnough, scopeItems } from "../../../shared/topics.ts";
import { ALONE_KINDS } from "../../../shared/plan.ts";
import { Icon, Lightbulb, MessageCircleQuestion, Sparkles, Star } from "../components/Icon.tsx";

const ROUND = 8;

// stepId: practising for a step of the plan (#practice/<subject>/<step>). The page practises the step's scope
// (shared/topics.ts: its topic, else its goal's topics), with Ibis or alone; alone ticks it off when its kind can
// be done alone (ALONE_KINDS). The scope is never widened by itself: «Diesmal ganzes Fach» is the kid's choice.
export function Practice({ subjectId, stepId }: { subjectId?: string; stepId?: string }) {
  const { profile, subjects, tasks, words, plan, goals, allTopics } = useKid();
  const [mode, setMode] = useState<"mixed" | "flashcards" | null>(null);
  const [error, setError] = useState("");
  const [wide, setWide] = useState(false); // the kid chose the whole subject this once, for the ways that are too thin
  const subject = subjects.find((s) => s.id === subjectId);
  const step = stepId ? plan.find((s) => s.id === stepId && s.subject === subjectId) : undefined;
  const scope = step ? liveScope(allTopics, practiceScope(step, goals.find((g) => g.id === step.goalId))) : [];
  const n = <T extends { subject: string; topicId?: string }>(s: string[], items: T[]) => (subject ? scopeItems(allTopics, subject.id, s, items).length : 0);
  // Each way by the same rule as its start (scopeEnough): with Ibis (the step's way), mixed (tasks), flashcards (words).
  const use = step?.kind === "flashcards" ? "flashcards" : "screen";
  // A way is thin when its topics have too little but the whole subject has enough: only then does widening help.
  const enough = (s: string[]) => ({ ibis: scopeEnough(use, n(s, tasks), n(s, words)), mixed: n(s, tasks) > 0, flashcards: n(s, words) > 0 });
  const inTopics = enough(scope), inSubject = enough([]);
  const thin = { ibis: !inTopics.ibis && inSubject.ibis, mixed: !inTopics.mixed && inSubject.mixed, flashcards: !inTopics.flashcards && inSubject.flashcards };
  const scopeFor = (way: keyof typeof thin) => (wide && thin[way] ? [] : scope); // «ganzes Fach» widens only a thin way
  const withIbis = async (id?: string) => setError((await startTutor(profile.id, id, step?.id, step?.kind === "practiceTest" ? "test" : "learn", undefined, wide && thin.ibis && scope.length > 0)) || "");
  const tickable = !!step && ALONE_KINDS.includes(step.kind);
  if (subject && mode) return <Round key={subject.id + mode} subject={subject} mode={mode} stepId={tickable ? step!.id : undefined} scope={scopeFor(mode)} onEnd={() => setMode(null)} />;

  const withContent = subjects.filter((s) => tasks.some((t) => t.subject === s.id) || words.some((w) => w.subject === s.id));
  if (subject) {
    const hasTasks = n(scopeFor("mixed"), tasks) > 0, hasWords = n(scopeFor("flashcards"), words) > 0;
    const ibisOk = scopeEnough(use, n(scopeFor("ibis"), tasks), n(scopeFor("ibis"), words)); // the same rule as the start (host.ts)
    const names = scope.map((id) => allTopics.find((t) => t.id === id)?.name).filter(Boolean).join(", ");
    const anyThin = !!step && (thin.ibis || thin.mixed || thin.flashcards);
    return (
      <Stack>
        <a href={step ? "#overview" : "#practice"}>{step ? "← Heute" : "← Alle Fächer"}</a>
        <h1><Dot $color={subject.color} />{step ? step.title : subject.name + " üben"}</h1>
        {step && <Muted>{subject.name}{names ? " › " + names : ""}</Muted>}
        <Grid $min="220px">
          <SubjectCard disabled={!ibisOk} onClick={() => withIbis(subject.id)}><h3><Icon of={Sparkles} size={20} /> Mit Ibis üben</h3><Muted $small>Ibis führt dich durch die Übung und hilft, wenn du feststeckst.</Muted></SubjectCard>
          <SubjectCard disabled={!hasTasks} onClick={() => setMode("mixed")}><h3>Gemischt üben</h3><Muted $small>{ROUND} Aufgaben, passt sich deiner Stufe an</Muted></SubjectCard>
          <SubjectCard disabled={!hasWords} onClick={() => setMode("flashcards")}><h3>Lernkartei</h3><Muted $small>10 Wörter. Was du nicht weisst, kommt bald wieder.</Muted></SubjectCard>
        </Grid>
        {error && <Notice $tone="warm">{error}</Notice>}
        {/* every way the page shows has its own check (thin); «ganzes Fach» widens only the thin ones (scopeFor) */}
        {scope.length > 0 && anyThin && (wide
          ? <Muted $small role="status">{thin.ibis ? "Diesmal übst du das ganze Fach." : "Was zu den Themen fehlt, übst du diesmal im ganzen Fach."} <Button $small $variant="quiet" onClick={() => setWide(false)}>Doch nicht</Button></Muted>
          : <Notice $tone="warm">Zu «{names}» gibt es noch {thin.mixed && thin.flashcards ? "nichts zum Üben" : thin.mixed ? "keine Aufgaben" : "keine Wörter für die Lernkartei"}. Lass auf der Themenseite neue Übungen machen, oder <Button $small $variant="ghost" onClick={() => setWide(true)}>übe diesmal das ganze Fach</Button></Notice>)}
        {!inSubject.ibis && <Notice $tone="warm">Für dieses Fach gibt es noch nichts zum Üben. <a href="#material">Lade Material hoch</a>.</Notice>}
      </Stack>
    );
  }
  return (
    <Stack>
      <Spread>
        <h1>Üben</h1>
        {withContent.length > 0 && <Button onClick={() => withIbis()}><Icon of={Sparkles} size={18} /> Ibis, was übe ich heute?</Button>}
      </Spread>
      {error && <Notice $tone="warm">{error}</Notice>}
      {!withContent.length && <Notice $tone="warm">Noch keine Übungen. Lade ein Foto aus deinem Heft hoch, dann macht Ibis Übungen daraus. <a href="#material">Material hochladen</a></Notice>}
      <Grid $min="220px">
        {withContent.map((s) => (
          <SubjectCard key={s.id} onClick={() => goTo("practice/" + s.id)}><h3><Dot $color={s.color} />{s.name}</h3><Muted $small>Stufe {s.level} von 5</Muted></SubjectCard>
        ))}
      </Grid>
    </Stack>
  );
}

function Round({ subject, mode, stepId, scope, onEnd }: { subject: Subject; mode: "mixed" | "flashcards"; stepId?: string; scope: string[]; onEnd: () => void }) {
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
