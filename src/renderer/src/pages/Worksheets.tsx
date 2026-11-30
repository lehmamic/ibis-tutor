// Worksheets.tsx – Make a worksheet to print, and send a filled-in sheet back (as a photo) to be checked.
import { useState } from "react";
import { failed } from "../../../shared/types.ts";
import { goTo, ibis, useKid } from "../store.tsx";
import { Button, Field, Grid, Muted, Notice, Sheet, Stack } from "../components/ui.styled.tsx";
import { pickTasks } from "../../../shared/content.ts";
import { worksheetHtml } from "../lib/worksheet.ts";

export function Worksheets() {
  const { profile, subjects, tasks } = useKid();
  const withTasks = subjects.filter((s) => tasks.some((t) => t.subject === s.id));
  const [subjectId, setSubjectId] = useState(withTasks[0]?.id ?? "");
  const [focus, setFocus] = useState<"mixed" | "weak">("mixed");
  const [message, setMessage] = useState("");

  async function create() {
    const subject = subjects.find((s) => s.id === subjectId);
    if (!subject) return;
    let pool = tasks.filter((t) => t.subject === subject.id);
    if (focus === "weak" && subject.stumblingBlocks.length) {
      const weak = pool.filter((t) => subject.stumblingBlocks.some((b) => b.toLowerCase().includes(t.topic.toLowerCase())));
      if (weak.length >= 4) pool = weak;
    }
    const chosen = pickTasks(pool, subject.level, 12);
    const title = subject.name + " · " + new Date().toLocaleDateString("de-CH");
    const file = await ibis.createWorksheet(profile.id, worksheetHtml({ title, subject: subject.name, nickname: profile.nickname, tasks: chosen }), title);
    setMessage(failed(file) ? "Das hat nicht geklappt: " + file.error : "Fertig! Das PDF ist gespeichert und geöffnet: " + file);
  }

  return (
    <Stack>
      <h1>Arbeitsblätter</h1>
      <Grid>
        <Sheet>
          <h2>Neues Blatt</h2>
          <Muted $small>Im Design der Lernstation, mit Lösungsblatt zum Selbstkontrollieren.</Muted>
          {!withTasks.length ? (
            <Notice $tone="warm">Noch keine Übungen. <a href="#material">Lade zuerst Material hoch</a>.</Notice>
          ) : (
            <>
              <Field>Fach<select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>{withTasks.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field>Schwerpunkt<select value={focus} onChange={(e) => setFocus(e.target.value as "mixed" | "weak")}><option value="mixed">Gemischt</option><option value="weak">Meine Stolpersteine</option></select></Field>
              <div><Button onClick={create}>🖨️ Blatt erstellen</Button></div>
            </>
          )}
          {message && <Notice>{message}</Notice>}
        </Sheet>
        <Sheet>
          <h2>Ausgefülltes Blatt zurück</h2>
          <Muted $small>Fotografiere oder scanne das Blatt. Claude wertet es aus und findet deine Stolpersteine.</Muted>
          <div><Button onClick={() => goTo("material")}>📷 Scan hochladen</Button></div>
        </Sheet>
      </Grid>
    </Stack>
  );
}
