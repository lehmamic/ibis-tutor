import { useEffect, useId, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { AgentChange, AgentView } from '../../../../shared/views/settings.ts';
import { ErrorText } from '../../components/ui.styled.tsx';
import { agentRows, moved } from '../../lib/agentList.ts';
import { agentIn } from '../../lib/agentState.ts';
import { useSetupActions } from '../../lib/useSetupActions.tsx';
import { useTools } from '../../lib/useTools.ts';
import { ibis } from '../../store.tsx';
import { AgentDetails } from './AgentDetails.tsx';
import { AgentList, AgentOrder } from './AgentList.tsx';
import { AgentsCard, ListPane, Split } from './agents.styled.tsx';

const LIST = 'list';

const changeOf = (a: AgentView): AgentChange => ({
  id: a.id,
  enabled: a.enabled,
  ...(a.savedModel ? { model: a.savedModel } : {}),
  ...(a.effort ? { effort: a.effort } : {}),
});

export function AgentsSetting() {
  const [tools, setTools] = useTools();
  const actions = useSetupActions(setTools);
  const [agents, setAgents] = useState<AgentView[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<{ place: string; text: string } | null>(null);
  const id = useId();
  const states = tools?.agents.map((agent) => `${agent.id} ${agent.state}`).join();
  useEffect(() => {
    void ibis.agents().then((r) => (failed(r) ? setError({ place: LIST, text: r.error }) : setAgents(r)));
  }, [states]);

  if (!tools) return null;
  const rows = agentRows(tools, agents);
  const selected = rows.find((row) => row.id === picked) ?? rows.find((row) => row.isDefault) ?? rows[0];
  if (!selected) return null;
  const several = rows.filter((row) => row.runnable).length > 1;
  const panelId = (agentId: string) => `${id}-${agentId}`;

  async function save(place: string, changes: AgentChange[]): Promise<boolean> {
    // Why: without a pick the default is selected, and a save can change the default under the user's hands.
    setPicked(selected.id);
    const r = await ibis.setAgents(changes);
    setError(failed(r) ? { place, text: r.error } : null);
    if (failed(r)) return false;
    setAgents(r);
    return true;
  }

  const change = (place: string, agentId: string, changed: Partial<AgentChange>) =>
    void save(
      place,
      (agents ?? []).map((a) => (a.id === agentId ? { ...changeOf(a), ...changed } : changeOf(a))),
    );

  return (
    <AgentsCard>
      <Split>
        <ListPane>
          <AgentList
            rows={rows}
            selected={selected.id}
            panelId={panelId}
            loading={!agents}
            onSelect={setPicked}
            onEnable={(agentId, enabled) => change(LIST, agentId, { enabled })}
          />
          {error?.place === LIST && <ErrorText role="alert">{error.text}</ErrorText>}
          {agents && several && (
            <AgentOrder
              row={selected}
              count={rows.length}
              onMove={(step) => save(LIST, moved(agents, selected.id, step).map(changeOf))}
            />
          )}
        </ListPane>
        <div>
          {rows.map((row) => {
            const agent = agentIn(tools, row.id);
            return (
              agent && (
                <AgentDetails
                  key={row.id}
                  id={panelId(row.id)}
                  hidden={row.id !== selected.id}
                  row={row}
                  agent={agent}
                  view={tools}
                  actions={actions}
                  setting={agents?.find((a) => a.id === row.id)}
                  error={error?.place === row.id ? error.text : undefined}
                  onChange={(changed) => change(row.id, row.id, changed)}
                />
              )
            );
          })}
        </div>
      </Split>
    </AgentsCard>
  );
}
