import { useState } from 'react';

import { type ToolsView } from '../../../shared/views/setup.ts';
import { jobErrorText } from '../lib/toolsJob.ts';
import type { SetupActions } from '../lib/useSetupActions.tsx';
import { RowValue } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import { CircleCheck, Download, ExternalLink, Icon, RefreshCw } from './Icon.tsx';
import { SetupLine } from './SetupLine.tsx';
import { Output, Ready } from './ToolsSetup.styled.tsx';
import { Button, ErrorText, Muted, Notice, Row, Stack } from './ui.styled.tsx';

const PYTHON_ABOUT =
  'Damit Ibis Mathe mit einem Rechenprogramm nachprüfen und Graphen zeichnen kann. Ohne Python geht Ibis auch, rechnet dann aber ohne diese Kontrolle.';

export function PythonSetupRow({ view, actions }: { view: ToolsView; actions: SetupActions }) {
  const [askingPython, setAskingPython] = useState<'packages' | 'xcode' | null>(null);
  const { python, job } = view;
  const busy = !!job?.running;
  const pythonJob = job?.kind === 'python' ? job : null;
  if (python.state === 'unsupported') return null;
  return (
    <SetupLine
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
              <Button $variant="ghost" data-end onClick={() => actions.run('python', () => ibis.checkTools())}>
                <Icon of={RefreshCw} size={18} /> Erneut prüfen
              </Button>
            )}
          </>
        )
      }
      detail={
        <>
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
                  <Button
                    $small
                    $variant="ghost"
                    onClick={() => actions.run('python', () => ibis.openPythonDownload())}
                  >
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
                      void actions.act('python', () => ibis.installXcodeTools());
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
                  {python.update ? 'Die Skills brauchen neue Rechen-Werkzeuge. ' : ''}Ibis Tutor lädt die Python-Pakete
                  sympy, numpy, matplotlib und pillow von pypi.org (etwa 110 MB) und legt sie in einen eigenen Ordner
                  der App. Ein Administrator-Passwort braucht es nicht. Das dauert ein bis zwei Minuten.
                </span>
                <Row>
                  <Button
                    onClick={() => {
                      setAskingPython(null);
                      void actions.act('python', () => ibis.installPython());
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
                  <Button
                    $small
                    $variant="quiet"
                    data-end
                    onClick={() => actions.act('python', () => ibis.cancelTools())}
                  >
                    Abbrechen
                  </Button>
                </Row>
              )}
              {!pythonJob.running && pythonJob.ok && (
                <Muted $small role="status">
                  Bereit. Ibis prüft seine Mathe ab dem nächsten Gespräch mit Python.
                </Muted>
              )}
              {!pythonJob.running && !pythonJob.ok && pythonJob.error && (
                <ErrorText role="alert">{jobErrorText(pythonJob.error, 'Python')}</ErrorText>
              )}
              {(pythonJob.running || !pythonJob.ok) && pythonJob.output.trim() && (
                <Output aria-label="Ausgabe der Installation">{pythonJob.output.trim()}</Output>
              )}
            </Stack>
          )}
          {actions.errorIn('python')}
          {actions.unlockIn('python')}
        </>
      }
    />
  );
}
