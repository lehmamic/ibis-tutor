// IbisPanel.tsx – Ibis sits next to you on every page.
// Messages from Ibis, your messages, and answer buttons when Ibis asks something.
// What you write goes to the engine room (src/main/ibis/IbisHost.ts), which passes it to Claude.
// When Claude Code is missing or not logged in, the panel says so and opens the same setup as the settings (ClaudeSetup).
import { Fragment, useEffect, useRef, useState } from 'react';

import { uploadFiles } from '../lib/uploadMaterial.ts';
import { useTools } from '../lib/useTools.ts';
import { SettingsCard } from '../pages/parents/parents.styled.tsx';
import { goTo, ibis, ibisPageName, useIbisView, useKid } from '../store.tsx';
import { CLAUDE_ABOUT, claudeProblem, ClaudeSetup, WITHOUT_CLAUDE } from './ClaudeSetup.tsx';
import {
  Bubble,
  Composer,
  DropError,
  Options,
  PanelColumn,
  PanelHead,
  PanelToggle,
  Talk,
  Typing,
} from './IbisPanel.styled.tsx';
import { Icon, PencilLine, Send, TriangleAlert, Wrench, X } from './Icon.tsx';
import { Modal } from './Modal.tsx';
import { Ibis } from './Pictures.tsx';
import { PlanForm } from './PlanForms.tsx';
import { Button, Muted, Notice, Stack } from './ui.styled.tsx';

const STATUS: Record<string, string> = {
  off: 'kann gerade nicht antworten',
  starting: 'kommt gleich …',
  thinking: 'denkt nach …',
  waiting: 'ist für dich da',
};

export function IbisPanel({ page }: { page: string }) {
  const { profile } = useKid();
  const view = useIbisView();
  const [dropError, setDropError] = useState('');
  const [input, setInput] = useState('');
  const [open, setOpen] = useState(false); // only matters on small windows (drawer)
  const [tools] = useTools();
  const [setup, setSetup] = useState(false); // the window to set up Claude Code
  // This is the kid's view: a parents' password typed in the window must not stay open after it.
  const closeSetup = () => {
    setSetup(false);
    void ibis.parentLogout();
  };
  const problem = claudeProblem(tools);
  // Claude Code just became ready (installed or logged in): this panel is on screen, so Ibis greets now.
  const claudeOk = tools?.claude.state === 'ready';
  const wasOk = useRef<boolean | null>(null); // null: not known yet (no answer, or still checking)
  useEffect(() => {
    if (claudeOk && wasOk.current === false && profile) void ibis.ibisOpen(profile.id, ibisPageName(page));
    if (tools && tools.claude.state !== 'checking') wasOk.current = claudeOk;
  }, [claudeOk, tools, profile, page]);
  const list = useRef<HTMLDivElement>(null);
  const messages = view?.messages ?? [];
  const busy = view?.status === 'starting' || view?.status === 'thinking';
  const lastIbis = [...messages].reverse().find((m) => m.from !== 'kid');
  const lastIsQuestion = messages.at(-1) === lastIbis && !!lastIbis?.options?.length;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, busy]);

  const send = (text: string) => {
    if (!text.trim()) return;
    void ibis.ibisSay(profile.id, text, ibisPageName(page));
    setDropError(''); // the kid went on: an old upload problem is not news any more
    setInput('');
  };

  return (
    <>
      <PanelToggle type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ibis size={28} /> Ibis
      </PanelToggle>
      <PanelColumn
        $open={open}
        aria-label="Ibis"
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          // Photos or PDFs dropped on Ibis are material: all of them together are one material.
          // Ibis finds subject and topic itself, on every page (the panel shows no place they would go to;
          // to put material into a subject or topic, the kid uploads it from there).
          e.preventDefault();
          const r = await uploadFiles(profile.id, Array.from(e.dataTransfer.files));
          if (r.sent.length) send(`Ich habe Material hochgeladen: ${r.sent.join(', ')}`);
          setDropError(r.error); // after send: it clears older problems, this one stays (also during a practice)
        }}
      >
        <PanelHead>
          <Ibis size={40} />
          <div style={{ flex: 1 }}>
            <h2>Ibis</h2>
            <small>{problem ? 'ist nicht bereit' : STATUS[view?.status ?? 'starting']}</small>
          </div>
          {open && (
            <Button type="button" $small $variant="quiet" aria-label="Ibis schliessen" onClick={() => setOpen(false)}>
              <Icon of={X} size={18} />
            </Button>
          )}
        </PanelHead>
        {view?.owner === 'practice' && view.practice?.status !== 'done' ? (
          <Talk>
            <Bubble $from="ibis">Du übst gerade mit Ibis. Ibis ist bei deiner Aufgabe.</Bubble>
            <Options>
              <Button type="button" $small onClick={() => goTo('tutor')}>
                <Icon of={PencilLine} size={16} /> Zur Übung
              </Button>
            </Options>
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
              <Options>
                {lastIbis!.options!.map((o) => (
                  <Button key={o} type="button" $small $variant="ghost" onClick={() => send(o)}>
                    {o}
                  </Button>
                ))}
              </Options>
            )}
            {busy && !problem && (
              <Typing role="status" aria-label="Ibis denkt nach">
                <span />
                <span />
                <span />
              </Typing>
            )}
            {problem && (
              <Notice $tone="warm" role="status">
                <Icon of={TriangleAlert} size={18} />
                <Stack $gap="var(--space-2)">
                  <span>Ibis kann nicht starten: {problem}</span>
                  <div>
                    <Button type="button" $small onClick={() => setSetup(true)}>
                      <Icon of={Wrench} size={16} /> Einrichten
                    </Button>
                  </div>
                </Stack>
              </Notice>
            )}
          </Talk>
        )}
        {dropError && <DropError role="alert">{dropError}</DropError>}
        <Composer
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Schreib Ibis …"
            aria-label="Nachricht an Ibis"
            maxLength={500}
          />
          <Button type="submit" $small aria-label="Senden">
            <Icon of={Send} size={18} />
          </Button>
        </Composer>
      </PanelColumn>
      {setup && (
        <Modal title="Ibis einrichten" onClose={closeSetup}>
          <Muted $small>
            {CLAUDE_ABOUT} {WITHOUT_CLAUDE}
          </Muted>
          <SettingsCard>
            <ClaudeSetup />
          </SettingsCard>
          {!problem && (
            <div>
              <Button type="button" onClick={closeSetup}>
                Fertig
              </Button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
