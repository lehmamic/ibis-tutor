import type { RewardKind, RewardPartView } from '../../../shared/views/practice.ts';
import { DifficultyDots, RewardLines } from './Rewards.styled.tsx';

const MAX_DIFFICULTY = 5;

const LABELS: Record<RewardKind, (n: number) => string> = {
  firstTry: (n) => `${n} richtig beim ersten Versuch`,
  secondTry: (n) => `${n} richtig beim zweiten Versuch`,
  boxUp: (n) => (n === 1 ? '1 Karte ein Fach höher' : `${n} Karten ein Fach höher`),
  secure: (n) => (n === 1 ? '1 Karte sitzt jetzt sicher' : `${n} Karten sitzen jetzt sicher`),
  topic: (n) => (n === 1 ? 'Ein Thema sitzt sicher' : `${n} Themen sitzen sicher`),
  block: (n) => (n === 1 ? 'Stolperstein besiegt' : `${n} Stolpersteine besiegt`),
  step: () => 'Geplante Übung erledigt',
};

export function RewardParts({ parts }: { parts: readonly RewardPartView[] }) {
  if (!parts.length) return null;
  return (
    <RewardLines aria-label="Dafür gab es Sterne">
      {parts.map((p) => (
        <li key={p.kind}>
          <span>{LABELS[p.kind](p.count)}</span>
          <b>+{p.stars}</b>
        </li>
      ))}
    </RewardLines>
  );
}

export function Difficulty({ level }: { level: number }) {
  const label = `Schwierigkeit ${level} von ${MAX_DIFFICULTY}`;
  return (
    <DifficultyDots role="img" aria-label={label} title={label}>
      {Array.from({ length: MAX_DIFFICULTY }, (_, i) => (
        <i key={i} data-on={i < level} />
      ))}
    </DifficultyDots>
  );
}
