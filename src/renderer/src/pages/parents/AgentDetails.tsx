import { type ReactNode, useId } from 'react';

import type { AgentChange, AgentView } from '../../../../shared/views/settings.ts';
import { type AgentRowProps, LoginRow, ProgramRow, QuotaRow, TestRow } from '../../components/AgentSetupRows.tsx';
import { SetupLine } from '../../components/SetupLine.tsx';
import { Muted } from '../../components/ui.styled.tsx';
import type { AgentRow } from '../../lib/agentList.ts';
import { AgentModelSettings } from './AgentModelSettings.tsx';
import { DefaultPill, DetailHead, DetailPane, DetailSection } from './agents.styled.tsx';
import { AgentStateText } from './AgentStateText.tsx';
import { RowValue } from './parents.styled.tsx';

export function AgentDetails({
  id,
  hidden,
  row,
  setting,
  error,
  onChange,
  ...setup
}: AgentRowProps & {
  id: string;
  hidden: boolean;
  row: AgentRow;
  setting?: AgentView;
  error?: string;
  onChange: (change: Partial<AgentChange>) => void;
}) {
  const { agent } = setup;
  const title = useId();
  return (
    <DetailPane id={id} hidden={hidden} aria-labelledby={title}>
      <DetailHead>
        <h3 id={title}>{agent.label}</h3>
        {agent.version && <Muted $small>Version {agent.version}</Muted>}
        {row.isDefault && <DefaultPill>Standard</DefaultPill>}
      </DetailHead>

      <Section title="Status">
        <SetupLine
          name="Zustand"
          value={<AgentStateText state={row.state} />}
          detail={agent.state !== 'missing' && agent.path && <Muted $small>Gefunden in {agent.path}</Muted>}
        />
        {agent.account && <SetupLine name="Konto" value={<RowValue>{agent.account}</RowValue>} />}
        <QuotaRow {...setup} />
      </Section>

      <Section title="Einrichtung">
        <ProgramRow {...setup} facts={false} />
        <LoginRow {...setup} facts={false} />
        <TestRow {...setup} />
      </Section>

      {setting && (agent.state === 'ready' || setting.runnable) && (
        <Section title="Modell und Aufwand">
          <AgentModelSettings key={setting.model} agent={setting} error={error} onChange={onChange} />
        </Section>
      )}
    </DetailPane>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <DetailSection aria-labelledby={id}>
      <h4 id={id}>{title}</h4>
      <div>{children}</div>
    </DetailSection>
  );
}
