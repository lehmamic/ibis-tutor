import type { LucideIcon } from 'lucide-react';

import { CircleCheck, CircleDashed, Hourglass, Icon, TriangleAlert } from '../../components/Icon.tsx';
import type { AgentRowState, AgentTone } from '../../lib/agentList.ts';
import { StateText } from './agents.styled.tsx';

const ICONS: Record<AgentTone, LucideIcon> = {
  good: CircleCheck,
  warn: TriangleAlert,
  busy: Hourglass,
  off: CircleDashed,
};

export const AgentStateText = ({ state }: { state: AgentRowState }) => (
  <StateText data-tone={state.tone}>
    <Icon of={ICONS[state.tone]} size={14} /> {state.text}
  </StateText>
);
