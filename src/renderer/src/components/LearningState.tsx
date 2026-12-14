import type { LearningStateView } from '../../../shared/views/topicStats.ts';
import { Bar, Muted } from './ui.styled.tsx';

const share = (n: number, total: number) => (total ? (100 * n) / total : 0);

export const secureText = ({ total, practised, secure }: LearningStateView): string =>
  `${secure} von ${total} sicher · ${practised} geübt`;

export function LearningState({ state, label, color }: { state: LearningStateView; label?: string; color?: string }) {
  return (
    <>
      <Muted $small>
        {label && label + ': '}
        {secureText(state)}
      </Muted>
      <Bar percent={share(state.secure, state.total)} started={share(state.practised, state.total)} color={color} />
    </>
  );
}
