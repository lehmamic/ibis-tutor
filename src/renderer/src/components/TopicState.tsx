import type { SelfRatingLevel } from '../../../shared/views/topics.ts';
import type { TopicStateView } from '../../../shared/views/topicStats.ts';
import { Fold } from './Fold.tsx';
import { BoxColumn, Boxes, Legend, StateTrack, Swatch } from './TopicState.styled.tsx';
import { Muted, Pill, Spread, Stack } from './ui.styled.tsx';

const SECURE_BOX_INDEX = 4;

const share = (n: number, total: number) => (total ? (100 * n) / total : 0);

const RATING_WORDS: Record<SelfRatingLevel, string> = {
  known: 'kann ich',
  unsure: 'bin unsicher',
  new: 'ist neu für mich',
};

export const topicLine = ({ total, practised, secure }: Pick<TopicStateView, 'total' | 'practised' | 'secure'>) =>
  `${practised} von ${total} geübt, ${secure} sicher`;

export function StateBar({ state }: { state: TopicStateView }) {
  const { total, inProgress, secure, neverPractised } = state;
  return (
    <StateTrack
      role="img"
      aria-label={`${secure} sicher, ${inProgress} in Arbeit, ${neverPractised} nie geübt, von ${total}`}
    >
      <i data-state="secure" style={{ width: share(secure, total) + '%' }} />
      <i data-state="progress" style={{ width: share(inProgress, total) + '%' }} />
    </StateTrack>
  );
}

export function StateLegend({ state }: { state: TopicStateView }) {
  return (
    <Legend>
      <li>
        <Swatch $state="secure" />
        <b>{state.secure}</b> sicher
      </li>
      <li>
        <Swatch $state="progress" />
        <b>{state.inProgress}</b> in Arbeit
      </li>
      <li>
        <Swatch $state="new" />
        <b>{state.neverPractised}</b> nie geübt
      </li>
    </Legend>
  );
}

export function TopicState({ state }: { state: TopicStateView }) {
  if (!state.total) return <Muted>Noch nichts zum Üben in diesem Thema.</Muted>;
  return (
    <Stack $gap="var(--space-2-5)">
      <Spread>
        <Muted $small>
          {state.practised} von {state.total} einmal geübt
        </Muted>
        <Pill $tone="past">Lernphase: {state.phaseLabel}</Pill>
      </Spread>
      <StateBar state={state} />
      <StateLegend state={state} />
      {state.selfRating && <SelfRatingLine rating={state.selfRating} />}
      {state.boxes && state.practised > 0 && (
        <Fold label="Fächer im Karteikasten zeigen" count={state.practised}>
          <BoxList boxes={state.boxes} />
        </Fold>
      )}
    </Stack>
  );
}

function SelfRatingLine({ rating }: { rating: NonNullable<TopicStateView['selfRating']> }) {
  return (
    <Muted $small>
      Du sagst: «{RATING_WORDS[rating.level]}».{' '}
      {rating.fits === false && 'Deine Antworten der letzten Tage sagen etwas anderes. Schau es mit Ibis an.'}
      {rating.fits === true && 'Deine Antworten passen dazu.'}
    </Muted>
  );
}

function BoxList({ boxes }: { boxes: number[] }) {
  const most = Math.max(1, ...boxes);
  return (
    <Boxes aria-label="Fächer im Karteikasten">
      {boxes.map((n, i) => (
        <li key={i}>
          <BoxColumn data-secure={i === SECURE_BOX_INDEX || undefined} aria-hidden="true">
            <i style={{ height: share(n, most) + '%' }} />
          </BoxColumn>
          <b>{n}</b>
          <span>Fach {i + 1}</span>
        </li>
      ))}
    </Boxes>
  );
}
