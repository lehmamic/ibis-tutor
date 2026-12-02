// Material.tsx – Upload photos or PDFs, or type topics and examples. Claude reads them in the background,
// finds subject and topics itself (you can correct them) and makes words and exercises.
// Everything first goes to the inbox. Only after a parent approves it, it shows up for practising (adults: right away).
import { useState } from "react";
import { failed } from "../../../shared/types.ts";
import { ibis, useAdults, useKid } from "../store.tsx";
import { Button, ButtonLabel, Field, Muted, Row, Sheet, Stack, ErrorText } from "../components/ui.styled.tsx";
import { DropZone } from "./pages.styled.tsx";
import { Icon, Upload } from "../components/Icon.tsx";
import { InboxList } from "../components/InboxList.tsx";

export function Material() {
  const { profile, inbox: allJobs, reload } = useKid();
  const adults = useAdults();
  const inbox = allJobs.filter((j) => j.kind !== "worksheet-check"); // returned worksheets are shown with the plan
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");

  async function upload(files: FileList | File[]) {
    setError("");
    const batch = "b-" + Date.now().toString(36); // uploaded together: most likely one topic
    for (const file of Array.from(files)) {
      const r = await ibis.uploadMaterial(profile.id, { name: file.name, bytes: await file.arrayBuffer() }, batch);
      if (failed(r)) setError(r.error);
    }
    reload();
  }

  async function sendText() {
    const r = await ibis.addMaterialText(profile.id, text);
    if (failed(r)) return setError(r.error);
    setError("");
    setText("");
    reload();
  }

  return (
    <Stack>
      <h1>Material</h1>
      <Sheet>
        <DropZone $over={over}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <Icon of={Upload} size={36} />
          <h3>Fotos oder PDF hierher ziehen</h3>
          <Muted $small>Lehrmittelseiten, Wörterlisten, ausgefüllte Arbeitsblätter. Ibis erkennt Fach und Thema selbst und macht Wörter und Übungen daraus.</Muted>
          <ButtonLabel>Dateien wählen</ButtonLabel>
          <input type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        </DropZone>
        <form onSubmit={(e) => { e.preventDefault(); sendText(); }}>
          <Stack $gap="8px">
            <Field>Oder schreib auf, was du lernen musst
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000}
                placeholder="z.B. Dezimalzahlen: Stellenwerte bis Tausendstel, Beispiel 3.456 = 3 E + 4 z + 5 h + 6 t" />
            </Field>
            <Row><Button type="submit" $small disabled={text.trim().length < 10}>An Ibis schicken</Button></Row>
          </Stack>
        </form>
        {error && <ErrorText role="alert">{error}</ErrorText>}
      </Sheet>

      <Sheet>
        <h2>Eingang</h2>
        <Muted $small>{adults
          ? "Was Claude erstellt, kommt hierher und ist gleich zum Üben bereit."
          : "Was Claude erstellt, kommt zuerst hierher. Erst wenn Papa oder Mama es freigibt, kannst du damit üben."}</Muted>
        <InboxList jobs={inbox} empty="Noch leer." />
      </Sheet>
    </Stack>
  );
}

