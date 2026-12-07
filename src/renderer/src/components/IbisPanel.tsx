// IbisPanel.tsx – Ibis sits next to you on every page.
// Messages from Ibis, your messages, and answer buttons when Ibis asks something.
// What you write goes to the engine room (src/main/ibis/host.ts), which passes it to Claude.
import { Fragment, useEffect, useRef, useState } from "react";
import { goTo, ibis, ibisPageName, useHashRoute, useIbisView, useKid } from "../store.tsx";
import { uploadPlace } from "../../../shared/material.ts";
import { uploadFiles } from "../lib/uploadMaterial.ts";
import { Ibis } from "./Pictures.tsx";
import { Icon, PencilLine, Send, X } from "./Icon.tsx";
import { PlanForm } from "./PlanForms.tsx";
import { Button } from "./ui.styled.tsx";
import { Bubble, Composer, DropError, Options, PanelColumn, PanelHead, PanelToggle, Talk, Typing } from "./IbisPanel.styled.tsx";

const STATUS: Record<string, string> = {
  off: "macht gerade Pause",
  starting: "kommt gleich …",
  thinking: "denkt nach …",
  waiting: "ist für dich da",
};

export function IbisPanel({ page }: { page: string }) {
  const { profile, subjects, allTopics } = useKid();
  const view = useIbisView();
  const [route, detail, extra] = useHashRoute();
  // Dropped on a subject or topic page (or on the Material page opened from one): the material goes there.
  const place = route === "subjects" || route === "material" ? uploadPlace(subjects, allTopics, detail, extra) : null;
  const [dropError, setDropError] = useState("");
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false); // only matters on small windows (drawer)
  const list = useRef<HTMLDivElement>(null);
  const messages = view?.messages ?? [];
  const busy = view?.status === "starting" || view?.status === "thinking";
  const lastIbis = [...messages].reverse().find((m) => m.from !== "kid");
  const lastIsQuestion = messages.at(-1) === lastIbis && !!lastIbis?.options?.length;

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [messages.length, busy]);

  const send = (text: string) => {
    if (!text.trim()) return;
    ibis.ibisSay(profile.id, text, ibisPageName(page));
    setDropError(""); // the kid went on: an old upload problem is not news any more
    setInput("");
  };

  return (
    <>
      <PanelToggle type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Ibis size={28} /> Ibis</PanelToggle>
      <PanelColumn $open={open} aria-label="Ibis"
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          // Photos or PDFs dropped on Ibis are material: all of them together are one material.
          // Ibis reads them and finds subject and topic (on a subject or topic page: that one).
          e.preventDefault();
          const r = await uploadFiles(profile.id, Array.from(e.dataTransfer.files), place?.context);
          if (r.sent.length) send(`Ich habe Material hochgeladen: ${r.sent.join(", ")}`);
          setDropError(r.error); // after send: it clears older problems, this one stays (also during a practice)
        }}>
        <PanelHead>
          <Ibis size={40} />
          <div style={{ flex: 1 }}><h2>Ibis</h2><small>{STATUS[view?.status ?? "starting"]}</small></div>
          {open && <Button type="button" $small $variant="quiet" aria-label="Ibis schliessen" onClick={() => setOpen(false)}><Icon of={X} size={18} /></Button>}
        </PanelHead>
        {view?.owner === "practice" && view.practice?.status !== "done" ? (
          <Talk>
            <Bubble $from="ibis">Du übst gerade mit Ibis. Ibis ist bei deiner Aufgabe.</Bubble>
            <Options><Button type="button" $small onClick={() => goTo("tutor")}><Icon of={PencilLine} size={16} /> Zur Übung</Button></Options>
          </Talk>
        ) : (
        <Talk ref={list} aria-live="polite">
          {messages.map((m, i) => (
            <Fragment key={i}>
              <Bubble $from={m.from}>{m.text}</Bubble>
              {m.form && <PlanForm form={m.form} active={!m.form.answered} />}
            </Fragment>
          ))}
          {lastIsQuestion && !busy && (
            <Options>{lastIbis!.options!.map((o) => <Button key={o} type="button" $small $variant="ghost" onClick={() => send(o)}>{o}</Button>)}</Options>
          )}
          {busy && <Typing role="status" aria-label="Ibis denkt nach"><span /><span /><span /></Typing>}
        </Talk>
        )}
        {dropError && <DropError role="alert">{dropError}</DropError>}
        <Composer onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Schreib Ibis …" aria-label="Nachricht an Ibis" maxLength={500} />
          <Button type="submit" $small aria-label="Senden"><Icon of={Send} size={18} /></Button>
        </Composer>
      </PanelColumn>
    </>
  );
}
