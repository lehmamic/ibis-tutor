// Tutor.tsx – "Mit Ibis üben": Ibis (Claude) leads the whole session.
//
// This page decides nothing by itself. It shows what Ibis puts on the screen (src/main/tutor/)
// and sends what you do back: your answer, «Hilfe», a question or «Fertig für heute».
// Whether an answer is right is checked by the engine room, not by Claude.
import { useEffect, useRef, useState } from "react";
import type { TutorAction, TutorView } from "../../../shared/types.ts";
import { failed } from "../../../shared/types.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { Graphic, Ibis } from "../components/Pictures.tsx";
import { Button, Dot, Eyebrow, Muted, Notice, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes } from "./pages.styled.tsx";
import { ACCENTS, Accents, Choices, Feedback, Progress, QuestionText } from "./practice.styled.tsx";
import { Coach, Say, Talk, TutorLayout, Typing } from "./tutor.styled.tsx";

// Start a session and open the page. Without a subject, Ibis chooses one.
export async function startTutor(kidId: string, subjectId?: string): Promise<string | null> {
  const view = await ibis.tutorStart(kidId, subjectId);
  if (failed(view)) return view.error;
  goTo("tutor");
  return null;
}

export function Tutor() {
  const { profile, reload } = useKid();
  const [view, setView] = useState<TutorView | null | undefined>(undefined); // undefined = still loading

  useEffect(() => {
    let id: string | null = null;
    ibis.tutorView(profile.id).then((v) => { id = v?.id ?? null; setView(v); });
    return ibis.onTutor((v) => { if (!id || v.id === id) { id = v.id; setView(v); } });
  }, [profile.id]);

  useEffect(() => { if (view?.status === "done") reload(); }, [view?.status, reload]);

  if (view === undefined) return null;
  if (view === null) return <NoSession />;
  return <Screen view={view} act={(a) => ibis.tutorAct(profile.id, a)} />;
}

function NoSession() {
  const { profile } = useKid();
  const [error, setError] = useState("");
  return (
    <Sheet style={{ maxWidth: 560 }}>
      <Row><Ibis size={56} /><h2>Gerade übst du nicht mit Ibis.</h2></Row>
      <Row>
        <Button onClick={async () => setError((await startTutor(profile.id)) || "")}>Ibis, was übe ich heute?</Button>
        <Button $variant="ghost" onClick={() => goTo("practice")}>Fach selbst wählen</Button>
      </Row>
      {error && <Notice $tone="warm">{error}</Notice>}
    </Sheet>
  );
}

function Screen({ view, act }: { view: TutorView; act: (a: TutorAction) => void }) {
  const { profile } = useKid();
  const [question, setQuestion] = useState("");
  const talk = useRef<HTMLDivElement>(null);
  const busy = view.status === "starting" || view.status === "thinking";
  useEffect(() => { talk.current?.scrollTo({ top: talk.current.scrollHeight, behavior: "smooth" }); }, [view.messages.length, busy]);

  return (
    <Stack>
      <Spread>
        <h1>{view.subject && <Dot $color={view.subject.color} />}{view.subject ? view.subject.name : "Üben"} mit Ibis</h1>
        <Row>
          <strong style={{ color: "var(--orange)" }}>⭐ {view.stars}</strong>
          {view.status !== "done" && <Button $small $variant="ghost" onClick={() => act({ type: "stop" })}>Fertig für heute</Button>}
        </Row>
      </Spread>
      {view.results.length > 0 && (
        <Progress aria-label={`${view.results.filter(Boolean).length} von ${view.results.length} beim ersten Versuch richtig`}>
          {view.results.map((ok, i) => <i key={i} data-state={ok ? "ok" : "no"} />)}
          {view.task && view.task.state !== "right" && view.task.state !== "shown" && <i data-state="now" />}
        </Progress>
      )}

      <TutorLayout>
        <Coach aria-label="Ibis">
          <Row><Ibis size={44} /><b>Ibis</b></Row>
          <Talk ref={talk} aria-live="polite">
            {view.messages.map((m, i) => <Say key={i} $kid={m.from === "kid"}>{m.text}</Say>)}
            {busy && <Typing aria-label="Ibis denkt nach"><span>●</span> <span>●</span> <span>●</span></Typing>}
          </Talk>
          {view.status !== "done" && view.status !== "failed" && (
            <form onSubmit={(e) => { e.preventDefault(); if (question.trim()) { act({ type: "message", text: question }); setQuestion(""); } }}>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Frag Ibis etwas …" aria-label="Frage an Ibis" />
              <Button $small type="submit">Senden</Button>
            </form>
          )}
        </Coach>

        <Stack>
          {view.status === "failed" && (
            <Notice $tone="warm">
              {view.error || "Ibis ist gerade nicht da."} Du kannst trotzdem weiterüben.{" "}
              <Row style={{ marginTop: 8 }}>
                {view.subject && <Button $small onClick={() => goTo("practice/" + view.subject!.id)}>Ohne Ibis üben</Button>}
                <Button $small $variant="ghost" onClick={() => startTutor(profile.id, view.subject?.id)}>Nochmals versuchen</Button>
              </Row>
            </Notice>
          )}
          {view.status === "done" ? <End view={view} /> : view.task ? <TaskCard key={view.task.shownId} view={view} act={act} busy={busy} /> : (
            view.status !== "failed" && <Sheet><Muted>Ibis sucht die passende Aufgabe für dich aus …</Muted></Sheet>
          )}
        </Stack>
      </TutorLayout>
    </Stack>
  );
}

function TaskCard({ view, act, busy }: { view: TutorView; act: (a: TutorAction) => void; busy: boolean }) {
  const task = view.task!;
  const [answer, setAnswer] = useState("");
  const over = task.state === "right" || task.state === "shown";
  const send = (text: string) => { if (!over && text.trim()) { act({ type: "answer", text }); setAnswer(""); } };

  return (
    <Sheet>
      <Spread>
        <Eyebrow>{task.topic}</Eyebrow>
        {task.level > 0 && <LevelBoxes title={"Stufe " + task.level}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= task.level} />)}</LevelBoxes>}
      </Spread>
      <QuestionText>{task.question.map((part, i) => (typeof part === "string" ? part : <span key={i} className="big" lang={part.lang}>{part.big}</span>))}</QuestionText>
      {task.graphic && <Graphic graphic={task.graphic} />}

      {task.kind === "choice" ? (
        <Choices>{task.choices?.map((c) => <button key={c} type="button" disabled={over} onClick={() => send(c)}>{c}</button>)}</Choices>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); send(answer); }}>
          <Stack $gap="8px">
            <Row>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input autoFocus value={answer} disabled={over} onChange={(e) => setAnswer(e.target.value)} aria-label="Antwort" autoComplete="off" spellCheck={false}
                  inputMode={task.kind === "number" ? "decimal" : "text"} />
              </div>
              {!over && <Button type="submit">Prüfen</Button>}
            </Row>
            {task.kind === "word" && !over && (
              <Accents role="group" aria-label="Sonderzeichen">
                {ACCENTS.map((ch) => <button key={ch} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setAnswer(answer + ch)}>{ch}</button>)}
              </Accents>
            )}
          </Stack>
        </form>
      )}

      {task.state === "retry" && <Feedback $ok={false}><strong>Noch nicht ganz.</strong>{task.appHint && <span>{task.appHint}</span>}</Feedback>}
      {task.state === "right" && <Feedback $ok><strong>Richtig!</strong>{task.explain && <span>{task.explain}</span>}</Feedback>}
      {task.state === "shown" && <Feedback $ok={false}><strong>Lösung: {task.solution}</strong>{task.explain && <span>{task.explain}</span>}</Feedback>}

      <Row>
        {!over && <Button $variant="ghost" disabled={busy} onClick={() => act({ type: "help" })}>💡 Hilfe</Button>}
        {over && <Muted $small>{busy ? "Ibis überlegt, was als Nächstes kommt …" : ""}</Muted>}
      </Row>
    </Sheet>
  );
}

function End({ view }: { view: TutorView }) {
  const right = view.results.filter(Boolean).length;
  return (
    <Sheet>
      <Row><Ibis size={56} /><div><Eyebrow>Geschafft</Eyebrow><h2>{right} von {view.results.length} beim ersten Versuch</h2></div></Row>
      <p style={{ color: "var(--orange)", fontWeight: 700 }}>+{view.stars} Sterne ⭐</p>
      {view.summary && <Muted>{view.summary}</Muted>}
      <Row>
        <Button onClick={() => goTo("overview")}>Zur Übersicht</Button>
        <Button $variant="ghost" onClick={() => goTo("practice")}>Weiter üben</Button>
      </Row>
    </Sheet>
  );
}
