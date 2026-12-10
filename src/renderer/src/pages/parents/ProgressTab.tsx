// ProgressTab.tsx – Tab «Fortschritt»: how one kid is doing. Stars and days in a row, the learning goals
// with their plan, and the last practice sessions (with Ibis' summary for the parents).
import type { Session } from '../../../../shared/views/kids.ts';
import { Award, Flame, Icon, Star } from '../../components/Icon.tsx';
import { Bar, Muted, Pill, Sheet, Spread, Stack } from '../../components/ui.styled.tsx';
import { useKid } from '../../store.tsx';
import { ListRow, Stat, Stats } from '../pages.styled.tsx';

const MODES: Record<Session['mode'], string> = {
  mixed: 'Übung',
  flashcards: 'Lernkartei',
  practiceTest: 'Probeprüfung',
  tutor: 'mit Ibis',
  worksheet: 'Arbeitsblatt',
};
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });

export function ProgressTab() {
  const { profile, subjects, goals, plan, sessions, words, tasks } = useKid();
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;
  const active = goals.filter((g) => g.status === 'active');
  const last = sessions.slice(0, 12);
  const right = last.reduce((n, s) => n + s.correct, 0);
  const total = last.reduce((n, s) => n + s.total, 0);

  return (
    <Stack>
      <h1>Fortschritt von {profile.nickname}</h1>
      <Stats>
        <Stat>
          <b>
            <Icon of={Star} size={20} /> {profile.stars}
          </b>
          <span>Sterne</span>
        </Stat>
        <Stat>
          <b>
            <Icon of={Flame} size={20} /> {profile.streak}
          </b>
          <span>Tage am Stück</span>
        </Stat>
        <Stat>
          <b>{total ? Math.round((right / total) * 100) + '%' : '–'}</b>
          <span>richtig (letzte Übungen)</span>
        </Stat>
        <Stat>
          <b>{tasks.length}</b>
          <span>Übungen · {words.length} Wörter</span>
        </Stat>
      </Stats>
      {profile.badges.length > 0 && (
        <Muted $small>
          <Icon of={Award} size={16} /> {profile.badges.join(' · ')}
        </Muted>
      )}

      <Sheet>
        <h2>Lernziele</h2>
        {!active.length && <Muted>Keine offenen Lernziele.</Muted>}
        {active.map((g) => {
          const steps = plan.filter((p) => p.goalId === g.id && p.status !== 'skipped');
          const done = steps.filter((p) => p.status === 'done').length;
          return (
            <Stack key={g.id} $gap="var(--space-1-5)">
              <Spread>
                <b>{g.title}</b>
                <Muted $small>
                  {subjectName(g.subject)}
                  {g.targetDate ? ' · bis ' + day(g.targetDate) : ''} · {done} von {steps.length} Schritten
                </Muted>
              </Spread>
              <Bar percent={steps.length ? (done / steps.length) * 100 : 0} />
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
            </Stack>
            <Pill
              $tone={
                s.total && s.correct / s.total >= 0.8
                  ? 'good'
                  : s.total && s.correct / s.total < 0.5
                    ? 'warn'
                    : undefined
              }
            >
              {s.correct} von {s.total}
            </Pill>
          </ListRow>
        ))}
      </Sheet>
    </Stack>
  );
}
