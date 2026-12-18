import { Fragment, useEffect, useRef, useState } from 'react';

import { activeAgentOf, agentProblem, canAnswer, pauseText } from '../lib/agentState.ts';
import { pythonInstalling } from '../lib/toolsJob.ts';
import { uploadFiles } from '../lib/uploadMaterial.ts';
import { useTools } from '../lib/useTools.ts';
import { SettingsCard } from '../pages/parents/parents.styled.tsx';
import { goTo, ibis, ibisPageName, useIbisView, useKid } from '../store.tsx';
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
import { Hourglass, Icon, PencilLine, Send, TriangleAlert, Wrench, X } from './Icon.tsx';
import { Modal } from './Modal.tsx';
import { Ibis } from './Pictures.tsx';
import { PlanForm } from './PlanForms.tsx';
import { ABOUT_AGENTS, PYTHON_STILL_INSTALLING, ToolsSetup, WITHOUT_AGENT } from './ToolsSetup.tsx';
import { Button, Muted, Notice, Row, Stack } from './ui.styled.tsx';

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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tools] = useTools();
  const [setupOpen, setSetupOpen] = useState(false);
  // Why: this is the kid's view: a parents' password typed in the setup window must not stay open after it.
  const closeSetup = () => {
    setSetupOpen(false);
    void ibis.parentLogout();
  };
  const agent = activeAgentOf(tools);
  const problem = agentProblem(agent);
  const pause = pauseText(tools);
  const installing = pythonInstalling(tools);
  // Why: Ibis greets on open; when the agent becomes ready later, the panel is already open, so it greets now.
  const agentOk = canAnswer(tools);
  const wasOk = useRef<boolean | null>(null);
  useEffect(() => {
    if (agentOk && wasOk.current === false && profile) void ibis.ibisOpen(profile.id, ibisPageName(page));
    if (agent && agent.state !== 'checking') wasOk.current = agentOk;
  }, [agentOk, agent, profile, page]);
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
    setDropError('');
    setInput('');
  };

  return (
    <>
      <PanelToggle type="button" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(!drawerOpen)}>
        <Ibis size={28} /> Ibis
      </PanelToggle>
      <PanelColumn
        $open={drawerOpen}
        aria-label="Ibis"
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          e.preventDefault();
          const r = await uploadFiles(profile.id, Array.from(e.dataTransfer.files));
          if (r.sent.length) send(`Ich habe Material hochgeladen: ${r.sent.join(', ')}`);
          // Why: after send(), which clears older problems, so this one stays (also during a practice)
          setDropError(r.error);
        }}
      >
        <PanelHead>
          <Ibis size={40} />
          <div style={{ flex: 1 }}>
            <h2>Ibis</h2>
            <small>
              {problem ? 'ist nicht bereit' : pause ? 'macht eine Pause' : STATUS[view?.status ?? 'starting']}
            </small>
          </div>
          {drawerOpen && (
            <Button
              type="button"
              $small
              $variant="quiet"
              aria-label="Ibis schliessen"
              onClick={() => setDrawerOpen(false)}
            >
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
            {busy && !problem && !pause && (
              <Typing role="status" aria-label="Ibis denkt nach">
                <span />
                <span />
                <span />
              </Typing>
            )}
            {pause && (
              <Notice $tone="warm" role="status">
                <Icon of={Hourglass} size={18} />
                <span>{pause}</span>
              </Notice>
            )}
            {problem && (
              <Notice $tone="warm" role="status">
                <Icon of={TriangleAlert} size={18} />
                <Stack $gap="var(--space-2)">
                  <span>Ibis kann nicht starten: {problem}</span>
                  <div>
                    <Button type="button" $small onClick={() => setSetupOpen(true)}>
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
      {setupOpen && (
        <Modal title="Ibis einrichten" onClose={closeSetup}>
          <Muted $small>
            {ABOUT_AGENTS} {WITHOUT_AGENT}
          </Muted>
          <SettingsCard>
            <ToolsSetup only={agent?.id} />
          </SettingsCard>
          {!problem && (
            <Row>
              <Button type="button" onClick={closeSetup} disabled={installing}>
                Fertig
              </Button>
              {installing && (
                <Muted $small role="status">
                  {PYTHON_STILL_INSTALLING}
                </Muted>
              )}
            </Row>
          )}
        </Modal>
      )}
    </>
  );
}
