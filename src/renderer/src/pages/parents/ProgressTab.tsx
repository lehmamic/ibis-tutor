import type { AdultNote, Session, SessionView } from '../../../../shared/views/kids.ts';
import { Award, Flame, Icon, Star } from '../../components/Icon.tsx';
import { Bar, Muted, Pill, Sheet, Spread, Stack } from '../../components/ui.styled.tsx';
import { useKid, useRewards } from '../../store.tsx';
import { ListRow, Stat, Stats } from '../pages.styled.tsx';

const MODES: Record<Session['mode'], string> = {
  mixed: 'Übung',
  flashcards: 'Karteikasten',
  practiceTest: 'Probeprüfung',
  tutor: 'mit Ibis',
  worksheet: 'Arbeitsblatt',
};
const NOTE_PARTS: [keyof AdultNote, string][] = [
  ['misconception', 'Vermutung'],
  ['picture', 'Bild'],
  ['question', 'Frage für zu Hause'],
];
const TONE: Record<NonNullable<SessionView['band']>, 'good' | 'warn' | undefined> = {
  good: 'good',
  ok: undefined,
  weak: 'warn',
};
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });

export function ProgressTab() {
  const { profile, subjects, goals, sessions: last, recentRate, words, tasks, planView } = useKid();
  const rewards = useRewards();
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;
  const active = goals.filter((g) => g.status === 'active');

  return (
    <Stack>
      <h1>Fortschritt von {profile.nickname}</h1>
      <Stats>
        {rewards && (
          <Stat>
            <b>
              <Icon of={Star} size={20} /> Stufe {planView.level}
            </b>
            <span>
              {profile.stars} Sterne · {planView.rest}/{planView.levelStars} zur nächsten Stufe
            </span>
          </Stat>
        )}
        <Stat>
          <b>
            <Icon of={Flame} size={20} /> {profile.streak}
          </b>
          <span>Tage am Stück</span>
        </Stat>
        <Stat>
          <b>{recentRate === null ? '–' : Math.round(recentRate * 100) + '%'}</b>
          <span>richtig (letzte Übungen)</span>
        </Stat>
        <Stat>
          <b>{tasks.length}</b>
          <span>Übungen · {words.length} Wörter</span>
        </Stat>
      </Stats>
      {rewards && profile.badges.length > 0 && (
        <Muted $small>
          <Icon of={Award} size={16} /> {profile.badges.join(' · ')}
        </Muted>
      )}

      <Sheet>
        <h2>Ziele</h2>
        {!active.length && <Muted>Keine offenen Ziele.</Muted>}
        {active.map((g) => {
          const { done, total } = g.progress;
          return (
            <Stack key={g.id} $gap="var(--space-1-5)">
              <Spread>
                <b>{g.title}</b>
                <Muted $small>
                  {subjectName(g.subject)}
                  {g.targetDate ? ' · bis ' + day(g.targetDate) : ''} · {done} von {total} Schritten
                </Muted>
              </Spread>
              <Bar percent={total ? (done / total) * 100 : 0} />
            </Stack>
          );
        })}
      </Sheet>

      <Sheet>
        <h2>Letzte Übungen</h2>
        {!last.length && <Muted>Noch nichts geübt.</Muted>}
        {last.map((s, i) => (
          <ListRow key={s.date + i} $columns="1fr auto">
            <Stack $gap="var(--space-1)">
              <b>
                {subjectName(s.subject)} · {MODES[s.mode] ?? s.mode}
              </b>
              <Muted $small>
                {day(s.date)}
                {s.summary ? ' · ' + s.summary : ''}
              </Muted>
              {NOTE_PARTS.map(([part, label]) => {
                const text = s.adultNote?.[part];
                return (
                  text && (
                    <Muted key={part} $small>
                      <b>{label}:</b> {text}
                    </Muted>
                  )
                );
              })}
            </Stack>
            <Pill $tone={s.band ? TONE[s.band] : undefined}>
              {s.correct} von {s.total}
            </Pill>
          </ListRow>
        ))}
      </Sheet>
    </Stack>
  );
}
