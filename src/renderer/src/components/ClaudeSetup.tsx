import { type ReactNode, useId, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type ClaudeTestResult, type ToolsView } from '../../../shared/views/setup.ts';
import { CLAUDE_FAILURE_TEXT } from '../lib/claudeFailureText.ts';
import { useTools } from '../lib/useTools.ts';
import { RowControl, RowDetail, RowLabel, RowValue, SettingRow } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import { CodeField, Command, Output, Ready, UnlockForm } from './ClaudeSetup.styled.tsx';
import {
  CircleCheck,
  Copy,
  Download,
  ExternalLink,
  Icon,
  KeyRound,
  Lock,
  RefreshCw,
  SquareTerminal,
  Timer,
} from './Icon.tsx';
import { Button, ErrorText, Field, Muted, Notice, Row, Stack } from './ui.styled.tsx';

export const CLAUDE_ABOUT =
  'Ibis arbeitet mit Claude Code, einem Programm von Anthropic. Es braucht das Programm auf diesem Computer und ein Claude-Konto mit Abo.';
export const PYTHON_ABOUT =
  'Damit Ibis Mathe mit einem Rechenprogramm nachprüfen und Graphen zeichnen kann. Ohne Python geht Ibis auch, rechnet dann aber ohne diese Kontrolle.';
export const PYTHON_STILL_INSTALLING = 'Die Rechen-Werkzeuge werden noch installiert. Warte, bis es fertig ist.';
export const WITHOUT_CLAUDE =
  'Ohne Claude Code geht die App trotzdem, aber Ibis fehlt: kein Chat mit Ibis, kein Lernplan von Ibis, kein Üben mit Ibis, und neues Material wird nicht gelesen.';

type Which = 'claude' | 'login' | 'python';

export function ClaudeSetup({ afterLogin }: { afterLogin?: ReactNode } = {}) {
  const [view, setView] = useTools();
  const [confirmingInstall, setConfirmingInstall] = useState(false);
  const [askingPython, setAskingPython] = useState<'packages' | 'xcode' | null>(null);
  const [showCommand, setShowCommand] = useState(false);
  const [error, setError] = useState<{ row: Which; text: string } | null>(null);
  const [unlock, setUnlock] = useState<{ row: Which; run: () => Promise<unknown> } | null>(null);
  const [testCall, setTestCall] = useState<'running' | ClaudeTestResult | null>(null);
  if (!view) return null;
  const { claude, python, job } = view;
  const busy = !!job?.running;

  // Why: installing and logging in use the parents' Claude account, so a locked parents' password is asked first.
  async function act(row: Which, action: () => Promise<unknown>) {
    setError(null);
    if ((await ibis.hasParentPassword()) && !(await ibis.parentsOpen())) return setUnlock({ row, run: action });
    await run(row, action);
  }
  async function run(row: Which, action: () => Promise<unknown>) {
    const r = await action();
    if (r && typeof r === 'object' && failed(r)) return setError({ row, text: r.error });
    if (r && typeof r === 'object' && 'claude' in r) setView(r as ToolsView);
  }
  const errorIn = (row: Which) => error?.row === row && <ErrorText role="alert">{error.text}</ErrorText>;
  const unlockIn = (row: Which) =>
    unlock?.row === row && (
      <ParentUnlock
        onUnlocked={async () => {
          const u = unlock;
          setUnlock(null);
          await run(u.row, u.run);
        }}
        onCancel={() => setUnlock(null)}
      />
    );

  const installJob = job?.kind === 'install' ? job : null;
  const loginJob = job?.kind === 'login' ? job : null;
  const pythonJob = job?.kind === 'python' ? job : null;
  const installed = claude.state === 'loggedOut' || claude.state === 'ready';

  async function runTestCall() {
    setTestCall('running');
    const result = await ibis.testClaude();
    setTestCall(failed(result) ? null : result);
    return result;
  }

  return (
    <>
      <Line
        name="Claude Code"
        hint="Das Programm, mit dem Ibis denkt und arbeitet."
        value={
          claude.state === 'checking' ? (
            <RowValue>Wird geprüft …</RowValue>
          ) : claude.state === 'missing' ? (
            <RowValue>Nicht installiert</RowValue>
          ) : (
            <Ready>
              <Icon of={CircleCheck} size={18} /> {claude.version ? `Version ${claude.version}` : 'Installiert'}
            </Ready>
          )
        }
        control={
          !busy && (
            <>
              {claude.state === 'missing' && !confirmingInstall && (
                <Button data-end onClick={() => setConfirmingInstall(true)}>
                  <Icon of={Download} size={18} /> Installieren …
                </Button>
              )}
              <Button
                $variant="ghost"
                data-end={claude.state !== 'missing' || confirmingInstall ? true : undefined}
                onClick={() => run('claude', () => ibis.checkTools())}
              >
                <Icon of={RefreshCw} size={18} /> Erneut prüfen
              </Button>
            </>
          )
        }
        detail={
          <>
            {claude.state === 'missing' && claude.problem && (
              <Muted $small>Claude Code startet nicht: {claude.problem}</Muted>
            )}
            {installed && claude.path && <Muted $small>Gefunden in {claude.path}</Muted>}
            {installed && !busy && <TestCall result={testCall} onTest={() => act('claude', runTestCall)} />}
            {confirmingInstall && !busy && claude.state === 'missing' && (
              <Notice $tone="warm">
                <Stack $gap="var(--space-2-5)">
                  <span>
                    Ibis Tutor lädt Claude Code von claude.ai und installiert es für deinen Benutzer auf diesem Computer
                    (im Ordner «.local/bin»). Ein Administrator-Passwort braucht es nicht. Das dauert etwa eine Minute.
                  </span>
                  <Row>
                    <Button
                      onClick={() => {
                        setConfirmingInstall(false);
                        void act('claude', () => ibis.installClaude());
                      }}
                    >
                      Ja, installieren
                    </Button>
                    <Button $variant="quiet" onClick={() => setConfirmingInstall(false)}>
                      Abbrechen
                    </Button>
                  </Row>
                </Stack>
              </Notice>
            )}
            {installJob && (
              <Stack $gap="var(--space-2)">
                {installJob.running && (
                  <Row>
                    <Muted $small role="status">
                      Claude Code wird installiert …
                    </Muted>
                    <Button $small $variant="quiet" data-end onClick={() => act('claude', () => ibis.cancelTools())}>
                      Abbrechen
                    </Button>
                  </Row>
                )}
                {!installJob.running && installJob.ok && (
                  <Muted $small role="status">
                    Claude Code ist installiert.{claude.state === 'loggedOut' ? ' Jetzt noch anmelden.' : ''}
                  </Muted>
                )}
                {!installJob.running && !installJob.ok && installJob.error && (
                  <ErrorText role="alert">{installJob.error}</ErrorText>
                )}
                {(installJob.running || !installJob.ok) && installJob.output.trim() && (
                  <Output aria-label="Ausgabe der Installation">{installJob.output.trim()}</Output>
                )}
              </Stack>
            )}
            {claude.state === 'missing' &&
              !busy &&
              (showCommand ? (
                <Manual view={view} onTerminal={() => act('claude', () => ibis.toolsInTerminal('install'))} />
              ) : (
                <Row>
                  <Button $small $variant="quiet" onClick={() => setShowCommand(true)}>
                    <Icon of={SquareTerminal} size={16} /> Lieber selbst im Terminal installieren
                  </Button>
                </Row>
              ))}
            {errorIn('claude')}
            {unlockIn('claude')}
          </>
        }
      />

      {installed && (
        <Line
          name="Anmeldung"
          hint="Ibis braucht ein Claude-Konto mit Abo, zum Beispiel Claude Pro."
          value={
            claude.state === 'ready' ? (
              claude.loginUnknown ? (
                <RowValue>Lässt sich nicht prüfen</RowValue>
              ) : (
                <Ready>
                  <Icon of={CircleCheck} size={18} /> {claude.account ?? 'Angemeldet'}
                </Ready>
              )
            ) : (
              <RowValue>Nicht angemeldet</RowValue>
            )
          }
          control={
            claude.state === 'loggedOut' &&
            !busy && (
              <Button data-end onClick={() => act('login', () => ibis.loginClaude())}>
                <Icon of={KeyRound} size={18} /> Anmelden
              </Button>
            )
          }
          detail={
            <>
              {loginJob?.running && (
                <LoginRunning job={loginJob} terminal={view.terminal} act={(a) => act('login', a)} />
              )}
              {loginJob && !loginJob.running && loginJob.ok && (
                <Muted $small role="status">
                  Angemeldet. Ibis ist bereit.
                </Muted>
              )}
              {loginJob && !loginJob.running && !loginJob.ok && loginJob.error && (
                <>
                  <ErrorText role="alert">{loginJob.error}</ErrorText>
                  {view.terminal && claude.state === 'loggedOut' && (
                    <Row>
                      <Button $small $variant="quiet" onClick={() => act('login', () => ibis.toolsInTerminal('login'))}>
                        <Icon of={SquareTerminal} size={16} /> Im Terminal anmelden
                      </Button>
                    </Row>
                  )}
                </>
              )}
              {errorIn('login')}
              {unlockIn('login')}
            </>
          }
        />
      )}
      {afterLogin}

      {python.state !== 'unsupported' && (
        <Line
          name="Python (optional)"
          hint={PYTHON_ABOUT}
          value={
            python.state === 'checking' ? (
              <RowValue>Wird geprüft …</RowValue>
            ) : python.state === 'missing' ? (
              <RowValue>Nicht installiert</RowValue>
            ) : python.state === 'noPackages' ? (
              <RowValue>Python {python.version}, Rechen-Werkzeuge fehlen</RowValue>
            ) : (
              <Ready>
                <Icon of={CircleCheck} size={18} /> Python {python.version}
              </Ready>
            )
          }
          control={
            !busy &&
            !askingPython && (
              <>
                {python.state === 'noPackages' && (
                  <Button data-end onClick={() => setAskingPython('packages')}>
                    <Icon of={Download} size={18} /> Installieren …
                  </Button>
                )}
                {python.state === 'missing' && (
                  <Button $variant="ghost" data-end onClick={() => run('python', () => ibis.checkTools())}>
                    <Icon of={RefreshCw} size={18} /> Erneut prüfen
                  </Button>
                )}
              </>
            )
          }
          detail={
            <>
              {python.state === 'ready' && python.claudeTooOld && (
                <Muted $small>
                  Diese Version von Claude Code kann die Rechen-Werkzeuge nicht sicher ausführen. Aktualisiere es im
                  Terminal mit «claude update», danach «Erneut prüfen».
                </Muted>
              )}
              {python.state === 'missing' && !busy && (
                <Stack $gap="var(--space-2)">
                  <Muted $small>
                    {python.xcode
                      ? 'Auf dem Mac bringen die Entwickler-Werkzeuge von Apple Python mit. Oder lade Python von python.org und installiere es.'
                      : 'Lade Python von python.org und installiere es. Danach hier «Erneut prüfen».'}
                  </Muted>
                  {askingPython !== 'xcode' && (
                    <Row>
                      {python.xcode && (
                        <Button $small onClick={() => setAskingPython('xcode')}>
                          <Icon of={Download} size={16} /> Werkzeuge von Apple installieren …
                        </Button>
                      )}
                      <Button $small $variant="ghost" onClick={() => run('python', () => ibis.openPythonDownload())}>
                        <Icon of={ExternalLink} size={16} /> python.org öffnen
                      </Button>
                    </Row>
                  )}
                </Stack>
              )}
              {askingPython === 'xcode' && python.state === 'missing' && (
                <Notice $tone="warm">
                  <Stack $gap="var(--space-2-5)">
                    <span>
                      Es öffnet sich ein Fenster von Apple. Klicke dort auf «Installieren» und warte, bis es fertig ist
                      (etwa 5 bis 10 Minuten). Danach hier «Erneut prüfen».
                    </span>
                    <Row>
                      <Button
                        onClick={() => {
                          setAskingPython(null);
                          void act('python', () => ibis.installXcodeTools());
                        }}
                      >
                        Fenster öffnen
                      </Button>
                      <Button $variant="quiet" onClick={() => setAskingPython(null)}>
                        Abbrechen
                      </Button>
                    </Row>
                  </Stack>
                </Notice>
              )}
              {askingPython === 'packages' && !busy && python.state === 'noPackages' && (
                <Notice $tone="warm">
                  <Stack $gap="var(--space-2-5)">
                    <span>
                      {python.update ? 'Die Skills brauchen neue Rechen-Werkzeuge. ' : ''}Ibis Tutor lädt die
                      Python-Pakete sympy, numpy, matplotlib und pillow von pypi.org (etwa 110 MB) und legt sie in einen
                      eigenen Ordner der App. Ein Administrator-Passwort braucht es nicht. Das dauert ein bis zwei
                      Minuten.
                    </span>
                    <Row>
                      <Button
                        onClick={() => {
                          setAskingPython(null);
                          void act('python', () => ibis.installPython());
                        }}
                      >
                        Ja, installieren
                      </Button>
                      <Button $variant="quiet" onClick={() => setAskingPython(null)}>
                        Abbrechen
                      </Button>
                    </Row>
                  </Stack>
                </Notice>
              )}
              {pythonJob && (
                <Stack $gap="var(--space-2)">
                  {pythonJob.running && (
                    <Row>
                      <Muted $small role="status">
                        Die Rechen-Werkzeuge werden installiert …
                      </Muted>
                      <Button $small $variant="quiet" data-end onClick={() => act('python', () => ibis.cancelTools())}>
                        Abbrechen
                      </Button>
                    </Row>
                  )}
                  {!pythonJob.running && pythonJob.ok && !(python.state === 'ready' && python.claudeTooOld) && (
                    <Muted $small role="status">
                      Bereit. Ibis prüft seine Mathe ab dem nächsten Gespräch mit Python.
                    </Muted>
                  )}
                  {!pythonJob.running && !pythonJob.ok && pythonJob.error && (
                    <ErrorText role="alert">{pythonJob.error}</ErrorText>
                  )}
                  {(pythonJob.running || !pythonJob.ok) && pythonJob.output.trim() && (
                    <Output aria-label="Ausgabe der Installation">{pythonJob.output.trim()}</Output>
                  )}
                </Stack>
              )}
              {errorIn('python')}
              {unlockIn('python')}
            </>
          }
        />
      )}
    </>
  );
}

function TestCall({ result, onTest }: { result: 'running' | ClaudeTestResult | null; onTest: () => void }) {
  const seconds = (ms: number) => (ms / 1000).toFixed(1);
  return (
    <Stack $gap="var(--space-1-5)">
      <Row>
        <Button $small $variant="quiet" disabled={result === 'running'} onClick={onTest}>
          <Icon of={Timer} size={16} /> {result === 'running' ? 'Testaufruf läuft …' : 'Testaufruf'}
        </Button>
        <Muted $small>Fragt Claude kurz etwas und misst, wie lange es dauert.</Muted>
      </Row>
      {result && result !== 'running' && result.ok && (
        <Muted $small role="status">
          Claude antwortet. Der Testaufruf dauerte {seconds(result.durationMs)} Sekunden.
        </Muted>
      )}
      {result && result !== 'running' && !result.ok && (
        <ErrorText role="alert">
          {CLAUDE_FAILURE_TEXT[result.reason].what} {CLAUDE_FAILURE_TEXT[result.reason].parents} (nach{' '}
          {seconds(result.durationMs)} Sekunden)
        </ErrorText>
      )}
    </Stack>
  );
}

function Line({
  name,
  hint,
  value,
  control,
  detail,
}: {
  name: string;
  hint: string;
  value: ReactNode;
  control?: ReactNode;
  detail?: ReactNode;
}) {
  const id = useId();
  return (
    <SettingRow aria-labelledby={id}>
      <RowLabel>
        <b id={id}>{name}</b>
        <small>{hint}</small>
      </RowLabel>
      <RowControl>
        {value}
        {control}
      </RowControl>
      {detail && <RowDetail>{detail}</RowDetail>}
    </SettingRow>
  );
}

function LoginRunning({
  job,
  terminal,
  act,
}: {
  job: NonNullable<ToolsView['job']>;
  terminal: boolean;
  act: (a: () => Promise<unknown>) => void;
}) {
  const [code, setCode] = useState('');
  return (
    <Notice>
      <Stack $gap="var(--space-2-5)">
        <span role="status">
          Im Browser hat sich die Anmeldeseite von Claude geöffnet. Melde dich dort an. Danach geht es hier von selbst
          weiter.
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
                Zeigt die Seite einen Code? Hier einfügen:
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
              <Icon of={ExternalLink} size={16} /> Anmeldeseite nochmals öffnen
            </Button>
          )}
          {terminal && (
            <Button $small $variant="quiet" onClick={() => act(() => ibis.toolsInTerminal('login'))}>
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

function Manual({ view, onTerminal }: { view: ToolsView; onTerminal: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Stack $gap="var(--space-2)">
      <Muted $small>
        Öffne das Programm «Terminal», füge diesen Befehl ein und drücke Enter. Danach hier «Erneut prüfen».
      </Muted>
      <Command>
        <code>{view.installCommand}</code>
        <Button
          $small
          $variant="ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(view.installCommand).catch(() => {});
            setCopied(true);
          }}
        >
          <Icon of={Copy} size={16} /> {copied ? 'Kopiert' : 'Kopieren'}
        </Button>
      </Command>
      {view.terminal && (
        <Row>
          <Button $small $variant="ghost" onClick={onTerminal}>
            <Icon of={SquareTerminal} size={16} /> Im Terminal öffnen
          </Button>
        </Row>
      )}
    </Stack>
  );
}

function ParentUnlock({ onUnlocked, onCancel }: { onUnlocked: () => void; onCancel: () => void }) {
  const [pw, setPw] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <Notice $tone="warm">
      <UnlockForm
        onSubmit={async (e) => {
          e.preventDefault();
          if (await ibis.parentLogin(pw)) onUnlocked();
          else setWrong(true);
        }}
      >
        <Stack $gap="var(--space-2)">
          <Field>
            <span>
              <Icon of={Lock} size={16} /> Das machen die Eltern. Eltern-Passwort:
            </span>
            <input
              type="password"
              autoFocus
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Row>
            <Button type="submit" $small>
              OK
            </Button>
            <Button type="button" $small $variant="quiet" onClick={onCancel}>
              Abbrechen
            </Button>
            {wrong && <ErrorText role="alert">Falsches Passwort.</ErrorText>}
          </Row>
        </Stack>
      </UnlockForm>
    </Notice>
  );
}

export function claudeProblem(view: ToolsView | null): string | null {
  if (view?.claude.state === 'missing') return 'Claude Code ist auf diesem Computer nicht installiert.';
  if (view?.claude.state === 'loggedOut') return 'Claude Code ist nicht angemeldet.';
  return null;
}
