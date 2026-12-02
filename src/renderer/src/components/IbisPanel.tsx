// IbisPanel.tsx – Ibis sits next to you on every page.
// Messages from Ibis, your messages, and answer buttons when Ibis asks something.
// What you write goes to the engine room (src/main/ibis/host.ts), which passes it to Claude.
import { Fragment, useEffect, useRef, useState } from "react";
import { goTo, ibis, ibisPageName, useIbisView, useKid } from "../store.tsx";
import { Ibis } from "./Pictures.tsx";
import { Icon, PencilLine, Send, X } from "./Icon.tsx";
import { PlanForm } from "./PlanForms.tsx";
import { Button } from "./ui.styled.tsx";
import { Bubble, Composer, Options, PanelColumn, PanelHead, PanelToggle, Talk, Typing } from "./IbisPanel.styled.tsx";

const STATUS: Record<string, string> = {
  off: "macht gerade Pause",
  starting: "kommt gleich …",
  thinking: "denkt nach …",
  waiting: "ist für dich da",
};

export function IbisPanel({ page }: { page: string }) {
  const { profile } = useKid();
  const view = useIbisView();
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
    setInput("");
  };

  return (
    <>
      <PanelToggle type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Ibis size={28} /> Ibis</PanelToggle>
      <PanelColumn $open={open} aria-label="Ibis"
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          // A photo or PDF dropped on Ibis is material: Ibis reads it and finds subject and topic.
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files).filter((f) => /\.(jpe?g|png|heic|pdf)$/i.test(f.name));
          const batch = "b-" + Date.now().toString(36); // dropped together: most likely one topic
          for (const f of files) await ibis.uploadMaterial(profile.id, { name: f.name, bytes: await f.arrayBuffer() }, batch);
          if (files.length) send(`Ich habe Material hochgeladen: ${files.map((f) => f.name).join(", ")}`);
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
        <Composer onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Schreib Ibis …" aria-label="Nachricht an Ibis" maxLength={500} />
          <Button type="submit" $small aria-label="Senden"><Icon of={Send} size={18} /></Button>
        </Composer>
      </PanelColumn>
    </>
  );
}
