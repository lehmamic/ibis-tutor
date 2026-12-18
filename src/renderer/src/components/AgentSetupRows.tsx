import { type ReactNode, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import {
  type AgentJobKind,
  type AgentTestResult,
  type AgentTool,
  type AgentUsage,
  type ToolsJob,
  type ToolsView,
} from '../../../shared/views/setup.ts';
import { agentFailureText } from '../lib/agentFailureText.ts';
import { limitNote } from '../lib/agentState.ts';
import { agentTexts } from '../lib/agentTexts.ts';
import { limitText, usageText } from '../lib/quotaText.ts';
import { jobErrorText } from '../lib/toolsJob.ts';
import type { SetupActions } from '../lib/useSetupActions.tsx';
import { RowValue } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import {
  CircleCheck,
  Copy,
  Download,
  ExternalLink,
  Gauge,
  Icon,
  KeyRound,
  RefreshCw,
  SquareTerminal,
  Timer,
} from './Icon.tsx';
import { SetupLine } from './SetupLine.tsx';
import { CodeField, Command, Output, Ready } from './ToolsSetup.styled.tsx';
import { Button, ErrorText, Muted, Notice, Row, Stack } from './ui.styled.tsx';

export type AgentRowProps = { agent: AgentTool; view: ToolsView; actions: SetupActions };
type SetupRowProps = AgentRowProps & { facts?: boolean };

export function AgentSetupRows(props: AgentRowProps) {
  return (
    <>
      <ProgramRow {...props} />
      <LoginRow {...props} />
      <TestRow {...props} />
      <QuotaRow {...props} />
    </>
  );
}

const agentInstalled = ({ state }: AgentTool): boolean => state === 'loggedOut' || state === 'ready';

const jobOf = (view: ToolsView, agent: AgentTool, kinds: AgentJobKind[]): ToolsJob | null =>
  view.job?.agentId === agent.id && kinds.some((kind) => kind === view.job?.kind) ? view.job : null;

export function ProgramRow({ agent, view, actions, facts = true }: SetupRowProps) {
  const [confirming, setConfirming] = useState(false);
  const busy = !!view.job?.running;
  const { id, program, state } = agent;
  const row = `${id}-program`;
  const job = jobOf(view, agent, ['install', 'update']);
  const canConfirm = confirming && !busy;
  return (
    <SetupLine
      name={program}
      hint={`${agentTexts(id).maker} ${agent.runnable ? 'Damit denkt und arbeitet Ibis.' : 'Ibis kann noch nicht damit arbeiten; einrichten lässt es sich schon.'}`}
      value={facts ? <ProgramState agent={agent} /> : agentInstalled(agent) && <Done text="Installiert" />}
      control={
        !busy && (
          <>
            {state === 'missing' && !confirming && (
              <Button data-end onClick={() => setConfirming(true)}>
                <Icon of={Download} size={18} /> Installieren …
              </Button>
            )}
            {state === 'tooOld' && agent.updateInApp && (
              <Button data-end onClick={() => void actions.act(row, () => ibis.updateAgent(id))}>
                <Icon of={Download} size={18} /> Aktualisieren
              </Button>
            )}
            <Button
              $variant="ghost"
              data-end={
                (state === 'missing' && !confirming) || (state === 'tooOld' && agent.updateInApp) ? undefined : true
              }
              onClick={() => void actions.run(row, () => ibis.checkTools())}
            >
              <Icon of={RefreshCw} size={18} /> Erneut prüfen
            </Button>
          </>
        )
      }
      detail={
        <>
          {state === 'missing' && agent.problem && (
            <Muted $small>
              {program} startet nicht: {agent.problem}
            </Muted>
          )}
          {state === 'tooOld' && (
            <Muted $small>
              Ibis braucht mindestens Version {agent.minVersion}.
              {!agent.updateInApp && ' Dieses Programm kommt von Homebrew und wird im Terminal aktualisiert.'}
            </Muted>
          )}
          {facts && state !== 'missing' && agent.path && <Muted $small>Gefunden in {agent.path}</Muted>}
          {canConfirm && state === 'missing' && (
            <Notice $tone="warm">
              <Stack $gap="var(--space-2-5)">
                <span>
                  {agentTexts(id).installNote} Es kommt in den Ordner «.local/bin». Ein Administrator-Passwort braucht
                  es nicht. Das dauert etwa eine Minute.
                </span>
                <Row>
                  <Button
                    onClick={() => {
                      setConfirming(false);
                      void actions.act(row, () => ibis.installAgent(id));
                    }}
                  >
                    Ja, installieren
                  </Button>
                  <Button $variant="quiet" onClick={() => setConfirming(false)}>
                    Abbrechen
                  </Button>
                </Row>
              </Stack>
            </Notice>
          )}
          {job && (
            <ProgramJob job={job} agent={agent} onCancel={() => void actions.act(row, () => ibis.cancelTools())} />
          )}
          {!busy && (state === 'missing' || state === 'tooOld') && (
            <Manual
              command={state === 'missing' ? agent.installCommand : agent.updateCommand}
              open={state === 'tooOld' && !agent.updateInApp}
              onTerminal={
                view.terminal
                  ? () =>
                      void actions.act(row, () => ibis.toolsInTerminal(id, state === 'missing' ? 'install' : 'update'))
                  : undefined
              }
            />
          )}
          {actions.errorIn(row)}
          {actions.unlockIn(row)}
        </>
      }
    />
  );
}

const Done = ({ text }: { text: string }) => (
  <Ready>
    <Icon of={CircleCheck} size={18} /> {text}
  </Ready>
);

function ProgramState({ agent }: { agent: AgentTool }) {
  if (agent.state === 'checking') return <RowValue>Wird geprüft …</RowValue>;
  if (agent.state === 'missing') return <RowValue>Nicht installiert</RowValue>;
  if (agent.state === 'tooOld') return <RowValue>Zu alt: Version {agent.version}</RowValue>;
  return <Done text={agent.version ? `Version ${agent.version}` : 'Installiert'} />;
}

function ProgramJob({ job, agent, onCancel }: { job: ToolsJob; agent: AgentTool; onCancel: () => void }) {
  const updating = job.kind === 'update';
  return (
    <Stack $gap="var(--space-2)">
      {job.running && (
        <Row>
          <Muted $small role="status">
            {agent.program} wird {updating ? 'aktualisiert' : 'installiert'} …
          </Muted>
          <Button $small $variant="quiet" data-end onClick={onCancel}>
            Abbrechen
          </Button>
        </Row>
      )}
      {!job.running && job.ok && (
        <Muted $small role="status">
          {agent.program} ist {updating ? 'aktualisiert' : 'installiert'}.
          {agent.state === 'loggedOut' ? ' Jetzt noch anmelden.' : ''}
        </Muted>
      )}
      {!job.running && job.error && <ErrorText role="alert">{jobErrorText(job.error, agent.program)}</ErrorText>}
      {(job.running || !job.ok) && job.output.trim() && (
        <Output aria-label={updating ? 'Ausgabe der Aktualisierung' : 'Ausgabe der Installation'}>
          {job.output.trim()}
        </Output>
      )}
    </Stack>
  );
}

export function LoginRow({ agent, view, actions, facts = true }: SetupRowProps) {
  const { id } = agent;
  const row = `${id}-login`;
  const busy = !!view.job?.running;
  const job = jobOf(view, agent, ['login']);
  if (!agentInstalled(agent)) return null;
  const inTerminal = view.terminal ? () => void actions.act(row, () => ibis.toolsInTerminal(id, 'login')) : undefined;
  return (
    <SetupLine
      name={`Anmeldung bei ${agent.label}`}
      hint={agentTexts(id).account}
      value={<LoginState agent={agent} account={facts ? agent.account : undefined} />}
      control={
        agent.state === 'loggedOut' &&
        !busy && (
          <Button data-end onClick={() => void actions.act(row, () => ibis.loginAgent(id))}>
            <Icon of={KeyRound} size={18} /> Anmelden
          </Button>
        )
      }
      detail={
        <>
          {job?.running && (
            <LoginRunning job={job} agentId={id} act={(a) => void actions.act(row, a)} onTerminal={inTerminal} />
          )}
          {job && !job.running && job.ok && (
            <Muted $small role="status">
              Angemeldet.{agent.runnable ? ' Ibis ist bereit.' : ''}
            </Muted>
          )}
          {job && !job.running && job.error && (
            <>
              <ErrorText role="alert">{jobErrorText(job.error, agent.program)}</ErrorText>
              {agent.state === 'loggedOut' && (
                <Row>
                  {id === 'antigravity' && (
                    <Button
                      $small
                      $variant="quiet"
                      onClick={() => void actions.act(row, () => ibis.loginAgent(id, true))}
                    >
                      <Icon of={KeyRound} size={16} /> Mit einem Code anmelden
                    </Button>
                  )}
                  {inTerminal && (
                    <Button $small $variant="quiet" onClick={inTerminal}>
                      <Icon of={SquareTerminal} size={16} /> Im Terminal anmelden
                    </Button>
                  )}
                </Row>
              )}
            </>
          )}
          {actions.errorIn(row)}
          {actions.unlockIn(row)}
        </>
      }
    />
  );
}

function LoginState({ agent, account }: { agent: AgentTool; account?: string }) {
  if (agent.state === 'loggedOut') return <RowValue>Nicht angemeldet</RowValue>;
  if (agent.loginUnknown) return <RowValue>Lässt sich nicht prüfen</RowValue>;
  return <Done text={account ?? 'Angemeldet'} />;
}

type Asked<T> = 'running' | T | null;

async function ask<T>(set: (value: Asked<T>) => void, call: () => Promise<T | { error: string }>) {
  set('running');
  const result = await call();
  set(failed(result) ? null : (result as T));
  return result;
}

export function TestRow({ agent, view, actions }: AgentRowProps) {
  const [test, setTest] = useState<Asked<AgentTestResult>>(null);
  const row = `${agent.id}-test`;
  if (!agent.runnable || agent.state !== 'ready') return null;
  return (
    <SetupLine
      name="Testaufruf"
      hint="Fragt kurz etwas und misst, wie lange es dauert."
      control={
        <Button
          $variant="ghost"
          data-end
          disabled={test === 'running' || !!view.job?.running}
          onClick={() => void actions.act(row, () => ask(setTest, () => ibis.testAgent(agent.id)))}
        >
          <Icon of={Timer} size={18} /> {test === 'running' ? 'Testaufruf läuft …' : 'Testaufruf starten'}
        </Button>
      }
      detail={
        <>
          {test && test !== 'running' && <TestAnswer result={test} agent={agent} />}
          {actions.errorIn(row)}
          {actions.unlockIn(row)}
        </>
      }
    />
  );
}

export function QuotaRow({ agent, view, actions }: AgentRowProps) {
  const [usage, setUsage] = useState<Asked<AgentUsage>>(null);
  const row = `${agent.id}-usage`;
  const limit = limitNote(agent, view);
  // Why only on request: the quota comes from the internet, so it is never asked at the start of the app.
  const canAsk = agent.hasUsage && agent.state === 'ready';
  if (!canAsk && !limit) return null;
  return (
    <SetupLine
      name="Kontingent"
      hint={`Wie viel ${agent.label} mit diesem Konto noch arbeiten kann.`}
      control={
        canAsk && (
          <Button
            $variant="ghost"
            data-end
            disabled={usage === 'running' || !!view.job?.running}
            onClick={() => void actions.act(row, () => ask(setUsage, () => ibis.agentUsage(agent.id)))}
          >
            <Icon of={Gauge} size={18} /> {usage === 'running' ? 'Wird gefragt …' : 'Kontingent anzeigen'}
          </Button>
        )
      }
      detail={
        <>
          {limit && (
            <Muted $small role="status">
              {limit}
            </Muted>
          )}
          {usage && usage !== 'running' && (
            <Muted $small role="status">
              {usageText(usage)}
            </Muted>
          )}
          {actions.errorIn(row)}
          {actions.unlockIn(row)}
        </>
      }
    />
  );
}

function TestAnswer({ result, agent }: { result: AgentTestResult; agent: AgentTool }): ReactNode {
  const seconds = (result.durationMs / 1000).toFixed(1);
  if (result.ok)
    return (
      <Muted $small role="status">
        {agent.program} antwortet. Der Testaufruf dauerte {seconds} Sekunden. {limitText(result.limit)}
      </Muted>
    );
  const text = agentFailureText(result.reason, agent);
  return (
    <ErrorText role="alert">
      {text.what} {text.parents} (nach {seconds} Sekunden){result.limit ? ` ${limitText(result.limit)}` : ''}
    </ErrorText>
  );
}

function LoginRunning({
  job,
  agentId,
  act,
  onTerminal,
}: {
  job: ToolsJob;
  agentId: string;
  act: (a: () => Promise<unknown>) => void;
  onTerminal?: () => void;
}) {
  const [code, setCode] = useState('');
  // Why: with a code the agent opens no browser itself, it only prints the link.
  const withCode = agentId === 'antigravity' && !!job.codeWanted;
  return (
    <Notice>
      <Stack $gap="var(--space-2-5)">
        <span role="status">
          {withCode
            ? 'Öffne die Anmeldeseite, melde dich dort an und kopiere den Code, den sie zeigt.'
            : `${agentTexts(agentId).loginPage} Melde dich dort an. Danach geht es hier von selbst weiter.`}
        </span>
        {job.codeWanted && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) act(() => ibis.sendLoginCode(code));
            }}
          >
            <Row>
              <CodeField>
                {withCode ? 'Code von der Seite:' : 'Zeigt die Seite einen Code? Hier einfügen:'}
                <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} />
              </CodeField>
              <Button type="submit" $small disabled={!code.trim()}>
                Senden
              </Button>
            </Row>
          </form>
        )}
        <Row>
          {job.url && (
            <Button $small $variant="ghost" onClick={() => act(() => ibis.openLoginPage())}>
              <Icon of={ExternalLink} size={16} /> Anmeldeseite {withCode ? '' : 'nochmals '}öffnen
            </Button>
          )}
          {onTerminal && (
            <Button $small $variant="quiet" onClick={onTerminal}>
              <Icon of={SquareTerminal} size={16} /> Im Terminal anmelden
            </Button>
          )}
          <Button $small $variant="quiet" onClick={() => act(() => ibis.cancelTools())}>
            Abbrechen
          </Button>
        </Row>
      </Stack>
    </Notice>
  );
}

function Manual({ command, open, onTerminal }: { command: string; open: boolean; onTerminal?: () => void }) {
  const [shown, setShown] = useState(open);
  const [copied, setCopied] = useState(false);
  if (!shown)
    return (
      <Row>
        <Button $small $variant="quiet" onClick={() => setShown(true)}>
          <Icon of={SquareTerminal} size={16} /> Lieber selbst im Terminal machen
        </Button>
      </Row>
    );
  return (
    <Stack $gap="var(--space-2)">
      <Muted $small>
        Öffne das Programm «Terminal», füge diesen Befehl ein und drücke Enter. Danach hier «Erneut prüfen».
      </Muted>
      <Command>
        <code>{command}</code>
        <Button
          $small
          $variant="ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(command).catch(() => {});
            setCopied(true);
          }}
        >
          <Icon of={Copy} size={16} /> {copied ? 'Kopiert' : 'Kopieren'}
        </Button>
      </Command>
      {onTerminal && (
        <Row>
          <Button $small $variant="ghost" onClick={onTerminal}>
            <Icon of={SquareTerminal} size={16} /> Im Terminal öffnen
          </Button>
        </Row>
      )}
    </Stack>
  );
}
