// Subjects.tsx – All subjects, and the details of one subject (level, stumbling blocks, what to practise).
import { useState } from "react";
import { styled } from "next-yak";
import { failed, type Subject } from "../../../shared/types.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { Bar, Button, Dot, Field, Grid, Muted, Notice, Pill, Row, Sheet, Spread, Stack } from "../components/ui.styled.tsx";
import { LevelBoxes, SubjectCard } from "./pages.styled.tsx";
import { Modal } from "../components/Modal.tsx";
import { stumblingBlocks } from "../../../shared/progress.ts";
import { Icon, Printer, Sparkles, TriangleAlert, Upload } from "../components/Icon.tsx";
import { WorksheetRow } from "./Plan.tsx";
import { SUBJECT_COLORS } from "../../../shared/subjectColors.ts";

const AddCard = styled(SubjectCard)`
  border-style: dashed;
  align-items: center;
  justify-content: center;
`;

export function Subjects({ subjectId }: { subjectId?: string }) {
  const { subjects, saveSubjects, words, tasks } = useKid();
  const [adding, setAdding] = useState(false);
  const subject = subjects.find((s) => s.id === subjectId);
  if (subject) return <SubjectDetail subject={subject} />;

  return (
    <Stack>
      <h1>Fächer</h1>
      <Grid $min="220px">
        {subjects.map((s) => {
          const w = words.filter((x) => x.subject === s.id).length, t = tasks.filter((x) => x.subject === s.id).length;
          return (
            <SubjectCard key={s.id} onClick={() => goTo("subjects/" + s.id)}>
              <Spread><h3><Dot $color={s.color} />{s.name}</h3><Muted $small>Stufe {s.level}</Muted></Spread>
              <Bar percent={s.level * 20} color={s.color} />
              <Muted $small>{s.book ? s.book + " · " : ""}{w} Wörter · {t} Übungen</Muted>
              {s.stumblingBlocks[0] && <small><Icon of={TriangleAlert} size={14} /> {s.stumblingBlocks[0]}</small>}
            </SubjectCard>
          );
        })}
        <AddCard onClick={() => setAdding(true)}><h3>+ Fach hinzufügen</h3><Muted $small>z.B. Musik oder ein Instrument</Muted></AddCard>
      </Grid>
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
        <Stack $gap="10px">
          <Field>Name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="z.B. Musik" /></Field>
          <Field>Lehrmittel (wenn es eines gibt)<input value={book} onChange={(e) => setBook(e.target.value)} /></Field>
          <Field>Farbe<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
          <Muted $small>Danach Material hochladen: Ibis liest die Seiten und macht daraus Übungen.</Muted>
          <Row><Button type="submit">Hinzufügen</Button></Row>
        </Stack>
      </form>
    </Modal>
  );
}

function SubjectDetail({ subject }: { subject: Subject }) {
  const { profile, words, tasks, sessions, cards, worksheets, reload } = useKid();
  const [asked, setAsked] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [making, setMaking] = useState(false);
  const sheets = worksheets.filter((w) => w.subject === subject.id && !w.goalId); // sheets of a goal are shown with the goal
  const makeSheet = async () => {
    setMaking(true);
    const r = await ibis.createWorksheet(profile.id, { subjectId: subject.id });
    setMaking(false);
    setSheetError(failed(r) ? r.error : "");
    reload();
  };
  const ownWords = words.filter((w) => w.subject === subject.id);
  const ownTasks = tasks.filter((t) => t.subject === subject.id);
  const mistakes = stumblingBlocks(sessions, subject.id);
  const known = ownWords.filter((w) => (cards[w.id]?.box ?? 0) >= 2).length;
  const topics = [...new Set(ownTasks.map((t) => t.topic))];

  return (
    <Stack>
      <a href="#subjects">← Alle Fächer</a>
      <h1><Dot $color={subject.color} style={{ width: 16, height: 16 }} />{subject.name}</h1>
      {subject.book && <Muted>{subject.book}</Muted>}
      <Grid>
        <Sheet>
          <h2>Mein Stand</h2>
          <Row><span>Schwierigkeit</span><LevelBoxes title={`Stufe ${subject.level} von 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} data-on={k <= subject.level} />)}</LevelBoxes></Row>
          <Muted $small>Wirst du besser, steigt die Stufe von selbst.</Muted>
          {ownWords.length > 0 && <><span>Lernkartei: {known} von {ownWords.length} Wörtern sitzen</span><Bar percent={(100 * known) / ownWords.length} color={subject.color} /></>}
          <Muted $small>{ownTasks.length} Übungen{topics.length ? ": " + topics.slice(0, 6).join(", ") : ""}</Muted>
        </Sheet>
        <Sheet>
          <h2>Stolpersteine</h2>
          {!subject.stumblingBlocks.length && !mistakes.length && <Muted>Noch keine. Sobald du übst, erkennt Ibis, wo du stolperst.</Muted>}
          {mistakes.map((m) => <Row key={m.tag}><Pill $tone="bad">{m.n}× beim Üben</Pill><span>{m.tag}</span></Row>)}
          {subject.stumblingBlocks.map((s) => <Row key={s}><Pill $tone="warn">vom Blatt</Pill><span>{s}</span></Row>)}
          <Row>
            <Button onClick={() => goTo("practice/" + subject.id)} disabled={!ownTasks.length && !ownWords.length}>Üben</Button>
            <Button $variant="ghost" onClick={async () => { await ibis.makeExercises(profile.id, subject.id); setAsked(true); }} disabled={asked || (!ownTasks.length && !ownWords.length)}>
              <Icon of={Sparkles} size={18} /> Neue Übungen machen
            </Button>
            <Button $variant="ghost" onClick={() => goTo("material")}><Icon of={Upload} size={18} /> Material hochladen</Button>
          </Row>
          {asked && <Notice>Claude macht neue Übungen zu deinen Stolpersteinen. Sie kommen in den Eingang, Papa oder Mama gibt sie frei.</Notice>}
        </Sheet>
        <Sheet>
          <h2>Arbeitsblätter</h2>
          <Muted $small>Ein gemischtes Blatt aus dem ganzen Fach. Blätter zu einem Lernziel findest du im Lernplan.</Muted>
          <div><Button $variant="ghost" disabled={making || ownTasks.length < 4} onClick={makeSheet}><Icon of={Printer} size={18} /> {making ? "Wird erstellt …" : "Arbeitsblatt erstellen"}</Button></div>
          {sheetError && <Muted $small role="alert"><Icon of={TriangleAlert} size={14} /> {sheetError}</Muted>}
          {sheets.map((w) => <WorksheetRow key={w.id} id={w.id} />)}
        </Sheet>
      </Grid>
    </Stack>
  );
}
