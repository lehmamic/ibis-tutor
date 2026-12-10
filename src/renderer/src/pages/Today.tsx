// Today.tsx – «Heute»: what is due today (and what to catch up), how far you are with each goal, your week.
// Every step has its start button. Ibis sits on the right and says what comes next.
import { useMemo } from 'react';

import { pretty, toDate, today, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import { daySummary } from '../../../shared/views/plan.ts';
import { levelFromStars } from '../../../shared/views/progress.ts';
import { Award, Flame, Hand, Icon, Inbox } from '../components/Icon.tsx';
import { Ibis } from '../components/Pictures.tsx';
import { StepCard } from '../components/StepCard.tsx';
import { Bar, Button, Eyebrow, Grid, Muted, Notice, Sheet, Spread, Stack } from '../components/ui.styled.tsx';
import { goTo, useKid } from '../store.tsx';
import { Hello, LoadChart, LoadColumn, LoadStack, Stat, Stats, TodayColumns } from './pages.styled.tsx';
import { GoalCard, WorksheetRow } from './Plan.tsx';

export function Today() {
  const { profile, subjects, words, tasks, inbox, plan, goals, worksheets } = useKid();
  const now = today();
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || 'var(--muted)';
  const week = useMemo(() => daySummary(plan, now, 7), [plan, now]);
  const todays = plan.filter((s) => s.date === now && s.status !== 'skipped');
  const late = plan.filter((s) => s.status === 'open' && s.date < now);
  const next = plan
    .filter((s) => s.status === 'open' && s.date > now)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 2);
  const active = goals.filter((g) => g.status === 'active');
  const openSheets = worksheets.filter((w) => w.status !== 'checked'); // printed, not given back (or being checked)
  const { level, rest } = levelFromStars(profile.stars);
  const waiting = inbox.filter((j) => j.status === 'waiting').length;
  const minutes = todays.filter((s) => s.status === 'open').reduce((n, s) => n + s.minutes, 0);
  const isEmpty = !words.length && !tasks.length;

  return (
    <Stack>
      <Sheet>
        <Hello>
          <Ibis size={70} />
          <div>
            <Eyebrow>{pretty(now)}</Eyebrow>
            <h1>Salut{profile.nickname ? ' ' + profile.nickname : ''}!</h1>
            <Muted>
              {minutes
                ? `Heute stehen ${minutes} Minuten an. Du schaffst das!`
                : todays.length
                  ? 'Für heute ist alles erledigt. Stark!'
                  : 'Heute ist nichts geplant.'}
            </Muted>
          </div>
          <Stats>
            <Stat>
              <b>
                <Icon of={Flame} size={20} /> {profile.streak}
              </b>
              <span>Tage am Stück</span>
            </Stat>
            <Stat>
              <b>Stufe {level}</b>
              <span>{rest}/400 Sterne</span>
            </Stat>
            <Stat>
              <b>
                <Icon of={Award} size={20} /> {profile.badges.length}
              </b>
              <span>Abzeichen</span>
            </Stat>
          </Stats>
        </Hello>
        <Bar percent={rest / 4} color="var(--orange)" />
      </Sheet>

      {isEmpty && (
        <Notice $tone="warm">
          <Icon of={Hand} />
          <span>
            Noch keine Übungen da. Lade ein Foto aus deinem Heft hoch oder schreib auf, was du lernen musst. Ibis macht
            daraus Übungen. <a href="#material">Zum Material</a>
          </span>
        </Notice>
      )}
      {waiting > 0 && (
        <Notice>
          <Icon of={Inbox} />
          <span>
            Ibis hat {waiting} Ergebnis(se) vorbereitet. Papa oder Mama muss sie noch freigeben.{' '}
            <a href="#material">Ansehen</a>
          </span>
        </Notice>
      )}

      <TodayColumns>
        <Stack $gap="12px">
          <Spread>
            <h2>Heute dran</h2>
            <a href="#plan">Ganzer Lernplan →</a>
          </Spread>
          {late.map((s) => (
            <StepCard key={s.id} step={s} />
          ))}
          {todays.map((s) => (
            <StepCard key={s.id} step={s} />
          ))}
          {!todays.length && !late.length && (
            <Sheet>
              <Muted>
                {active.length
                  ? 'Heute ist frei. Wenn du magst, kannst du schon vorarbeiten:'
                  : 'Noch kein Lernziel. Hast du bald eine Prüfung? Sag es Ibis oder trag sie im Lernplan ein.'}
              </Muted>
              {!active.length && (
                <div>
                  <Button onClick={() => goTo('plan')}>Lernziel eintragen</Button>
                </div>
              )}
            </Sheet>
          )}
          {!todays.some((s) => s.status === 'open') &&
            !late.length &&
            next.map((s) => <StepCard key={s.id} step={s} showDate />)}
          {openSheets.length > 0 && (
            <Sheet>
              <h2>Offene Arbeitsblätter</h2>
              <Muted $small>
                Fertig ausgefüllt? Gib das Blatt mit einem Foto zurück. Ibis prüft es, und es zählt wie eine Übung.
              </Muted>
              {openSheets.map((w) => (
                <WorksheetRow key={w.id} id={w.id} />
              ))}
            </Sheet>
          )}
        </Stack>

        <Stack>
          {active.length > 0 && (
            <Stack $gap="12px">
              <h2>Meine Lernziele</h2>
              <Grid $min="280px">
                {active.map((g) => (
                  <GoalCard key={g.id} goal={g} />
                ))}
              </Grid>
            </Stack>
          )}

          <Sheet>
            <h2>Meine Woche</h2>
            <Muted $small>Höchstens {profile.maxMinutes} Minuten pro Tag. So wird es nicht zu viel.</Muted>
            <LoadChart role="img" aria-label="Lernminuten pro Tag diese Woche">
              {week.map((d, i) => (
                <LoadColumn key={d.date} $today={i === 0}>
                  <small>{d.minutes ? d.minutes + '′' : ''}</small>
                  <LoadStack style={{ height: Math.round((100 * d.minutes) / Math.max(profile.maxMinutes, 1)) + '%' }}>
                    {d.steps.map((s) => (
                      <i
                        key={s.id}
                        style={{
                          background: color(s.subject),
                          opacity: s.status === 'done' ? 0.45 : 1,
                          height: Math.round((100 * s.minutes) / Math.max(d.minutes, 1)) + '%',
                        }}
                      />
                    ))}
                  </LoadStack>
                  <small>{WEEKDAYS[toDate(d.date).getDay()]}</small>
                </LoadColumn>
              ))}
            </LoadChart>
          </Sheet>
        </Stack>
      </TodayColumns>
    </Stack>
  );
}
