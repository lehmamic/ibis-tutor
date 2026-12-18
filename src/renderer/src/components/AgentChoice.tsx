import { type ToolsView } from '../../../shared/views/setup.ts';
import { agentStateText } from '../lib/agentState.ts';
import { agentTexts } from '../lib/agentTexts.ts';
import { ChoiceCard } from '../pages/parents/parents.styled.tsx';
import { Choices } from './ToolsSetup.styled.tsx';

type Props = { view: ToolsView; chosen: string; onChoose: (agentId: string) => void };

export function AgentChoice({ view, chosen, onChoose }: Props) {
  const busy = !!view.job?.running;
  return (
    <Choices disabled={busy}>
      <legend>Mit welchem Agent soll Ibis arbeiten?</legend>
      {view.agents.map((agent) => (
        <ChoiceCard key={agent.id}>
          <input
            type="radio"
            name="agent"
            checked={agent.id === chosen}
            disabled={!agent.runnable}
            onChange={() => onChoose(agent.id)}
          />
          <b>
            {agent.program}
            {agent.id === view.proposed && ' (Vorschlag)'}
          </b>
          <small>
            {agentStateText(agent)}. {agentTexts(agent.id).maker}
            {!agent.runnable && ' Ibis kann noch nicht damit arbeiten.'}
          </small>
        </ChoiceCard>
      ))}
    </Choices>
  );
}
