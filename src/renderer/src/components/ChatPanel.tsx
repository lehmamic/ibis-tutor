// ChatPanel.tsx – "Frag Ibis": a small chat at the bottom right.
// The question goes to Claude Code (see src/main/jobs.ts → ibisAnswers). Ibis helps but never gives away solutions.
import { useEffect, useRef, useState } from "react";
import { styled } from "next-yak";
import { useKid, ibis } from "../store.tsx";
import { Ibis } from "./Pictures.tsx";
import { Button } from "./ui.styled.tsx";

const Fab = styled.button`
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: var(--radius-full);
  padding: 10px 16px 10px 10px;
  border: 0;
  background: var(--blue);
  color: var(--sheet);
  font: 600 1rem var(--font-body);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
  cursor: pointer;
`;
const Panel = styled.section`
  position: fixed;
  right: 22px;
  bottom: 80px;
  width: min(380px, calc(100vw - 24px));
  height: min(520px, 70vh);
  z-index: 31;
  display: flex;
  flex-direction: column;
  background: var(--sheet);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-pop);
  overflow: hidden;
  header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1.5px solid var(--line); }
  form { display: flex; gap: 8px; padding: 10px; border-top: 1.5px solid var(--line); }
`;
const Messages = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;
const Bubble = styled.div<{ $mine: boolean }>`
  max-width: 85%;
  padding: 8px 12px;
  border-radius: 12px;
  font-size: 0.92rem;
  white-space: pre-wrap;
  align-self: ${({ $mine }) => ($mine ? "flex-end" : "flex-start")};
  background: ${({ $mine }) => ($mine ? "var(--orange-soft)" : "var(--blue-soft)")};
`;
const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 12px 10px;
`;

type Message = { mine: boolean; text: string };
const PAGE_NAMES: Record<string, string> = { overview: "Übersicht", plan: "Lernplan", practice: "Üben", subjects: "Fächer", material: "Material" };

export function ChatPanel({ page }: { page: string }) {
  const { profile } = useKid();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([{ mine: false, text: `Salut ${profile.nickname}! Ich bin Ibis. Frag mich, wenn du etwas nicht verstehst.` }]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [messages, open]);

  // Other parts of the app can open the chat with a question (e.g. "Ich verstehe es nicht" while practising).
  useEffect(() => {
    const onAsk = (e: Event) => { setOpen(true); send((e as CustomEvent<string>).detail); };
    window.addEventListener("ask-ibis", onAsk);
    return () => window.removeEventListener("ask-ibis", onAsk);
  });

  async function send(question: string) {
    if (!question.trim() || busy) return;
    setMessages((m) => [...m, { mine: true, text: question }]);
    setInput("");
    setBusy(true);
    const answer = await ibis.askIbis(profile.id, question, "Seite " + (PAGE_NAMES[page] || page));
    setBusy(false);
    setMessages((m) => [...m, { mine: false, text: answer.ok ? answer.text : "Ich kann gerade nicht antworten (" + answer.error + "). Frag Papa oder Mama." }]);
  }

  return (
    <>
      <Fab type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Ibis size={28} /> Frag Ibis</Fab>
      {open && (
        <Panel aria-label="Chat mit Ibis">
          <header>
            <Ibis size={32} />
            <div style={{ flex: 1 }}><h3>Ibis</h3><small>Hilft, verrät aber keine Lösungen</small></div>
            <Button type="button" $variant="quiet" $small aria-label="Chat schliessen" onClick={() => setOpen(false)}>✕</Button>
          </header>
          <Messages ref={list} aria-live="polite">
            {messages.map((m, i) => <Bubble key={i} $mine={m.mine}>{m.text}</Bubble>)}
            {busy && <Bubble $mine={false}>Ibis denkt nach …</Bubble>}
          </Messages>
          <Chips>
            {["Wie viel muss ich heute?", "Wie lerne ich Wörter am besten?", "Erklär mir die Mehrzahl"].map((q) => (
              <Button key={q} type="button" $variant="ghost" $small onClick={() => send(q)}>{q}</Button>
            ))}
          </Chips>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Frag Ibis …" aria-label="Nachricht an Ibis" maxLength={500} />
            <Button type="submit" disabled={busy}>➤</Button>
          </form>
        </Panel>
      )}
    </>
  );
}

// Open the chat from anywhere with a question.
export const askIbisAbout = (question: string) => window.dispatchEvent(new CustomEvent("ask-ibis", { detail: question }));
