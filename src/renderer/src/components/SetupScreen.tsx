import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { activeAgentOf, agentIn, agentNotReady } from '../lib/agentState.ts';
import { pythonInstalling } from '../lib/toolsJob.ts';
import { useTools } from '../lib/useTools.ts';
import { SettingsCard } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import { AgentChoice } from './AgentChoice.tsx';
import { Center } from './Center.styled.tsx';
import { ABOUT_AGENTS, PYTHON_STILL_INSTALLING, ToolsSetup, WITHOUT_AGENT } from './ToolsSetup.tsx';
import { Button, ErrorText, Muted, Row, Stack } from './ui.styled.tsx';

type Props = { choose: boolean; onDone: () => void };

export function SetupScreen({ choose, onDone }: Props) {
  const [view] = useTools();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState('');
  const installing = pythonInstalling(view);
  const chosen = choose ? (picked ?? view?.proposed) : view?.active;
  const ready = !agentNotReady(agentIn(view, chosen) ?? activeAgentOf(view));

  async function finish() {
    const r = choose && chosen ? await ibis.chooseAgent(chosen) : null;
    if (r && failed(r)) return setError(r.error);
    onDone();
  }

  return (
    <Center $wide>
      <Stack>
        <h1>Ibis einrichten</h1>
        <Muted>
          {ABOUT_AGENTS} {WITHOUT_AGENT} Python ist optional: Damit prüft Ibis seine Mathe mit einem Rechenprogramm
          nach.
        </Muted>
        {choose && view && chosen && <AgentChoice view={view} chosen={chosen} onChoose={setPicked} />}
        <SettingsCard>
          <ToolsSetup only={choose ? chosen : undefined} />
        </SettingsCard>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <Row>
          <Button $variant={ready ? undefined : 'ghost'} onClick={() => void finish()} disabled={installing}>
            {ready ? 'Weiter' : 'Später'}
          </Button>
          {installing ? (
            <Muted $small role="status">
              {PYTHON_STILL_INSTALLING}
            </Muted>
          ) : (
            <Muted $small>In den Einstellungen unter «Werkzeuge» lässt sich alles später ändern.</Muted>
          )}
        </Row>
      </Stack>
    </Center>
  );
}
