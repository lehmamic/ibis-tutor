import { Fragment, type ReactNode } from 'react';

import { useSetupActions } from '../lib/useSetupActions.tsx';
import { useTools } from '../lib/useTools.ts';
import { AgentSetupRows } from './AgentSetupRows.tsx';
import { PythonSetupRow } from './PythonSetupRow.tsx';

export const PYTHON_STILL_INSTALLING = 'Die Rechen-Werkzeuge werden noch installiert. Warte, bis es fertig ist.';
export const ABOUT_AGENTS =
  'Ibis arbeitet mit einem Agent: einem Programm auf diesem Computer, das für Ibis denkt. Es braucht ein eigenes Konto.';
export const WITHOUT_AGENT =
  'Ohne Agent geht die App trotzdem, aber Ibis fehlt: kein Chat mit Ibis, kein Lernplan von Ibis, kein Üben mit Ibis, und neues Material wird nicht gelesen.';

type Props = { only?: string; afterAgent?: (agentId: string) => ReactNode };

export function ToolsSetup({ only, afterAgent }: Props) {
  const [view, setView] = useTools();
  const actions = useSetupActions(setView);
  if (!view) return null;
  return (
    <>
      {view.agents
        .filter((agent) => !only || agent.id === only)
        .map((agent) => (
          <Fragment key={agent.id}>
            <AgentSetupRows agent={agent} view={view} actions={actions} />
            {afterAgent?.(agent.id)}
          </Fragment>
        ))}
      <PythonSetupRow view={view} actions={actions} />
    </>
  );
}
