import { pretty, toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import { Award, Flame, Hand, Icon, Inbox, Star } from '../components/Icon.tsx';
import { Ibis } from '../components/Pictures.tsx';
import { useReadiness } from '../components/Readiness.tsx';
import { StepCard } from '../components/StepCard.tsx';
import { topicLine } from '../components/TopicState.tsx';
import { Bar, Button, Eyebrow, Grid, Muted, Notice, Sheet, Spread, Stack } from '../components/ui.styled.tsx';
import { goTo, useKid, useRewards } from '../store.tsx';
import { useTopicStats } from '../topicStats.ts';
import { Hello, LoadChart, LoadColumn, LoadStack, Stat, Stats, TodayColumns, TopicLines } from './pages.styled.tsx';
import { GoalCard, WorksheetRow } from './Plan.tsx';

export function Today() {
  const { profile, subjects, topics, words, tasks, inbox, goals, worksheets, planView } = useKid();
  const stats = useTopicStats();
  const current = topics.filter((t) => stats.isCurrent(t) && stats.state(t).total > 0);
  const readiness = useReadiness();
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || 'var(--muted)';
  const { today, week, level, rest, levelStars } = planView;
  const rewards = useRewards();
  const now = today.date;
  const { steps: todays, late, next, openMinutes: minutes } = today;
  const active = goals.filter((g) => g.status === 'active');
  const openSheets = worksheets.filter((w) => w.open);
  const waiting = inbox.filter((j) => j.actions.waitsForParents).length;
  const isEmpty = !words.length && !tasks.length;

  return (
    <Stack>
      <Sheet>
        <Hello>
          <Ibis size={70} />
          <div>
            <Eyebrow>{now && pretty(now)}</Eyebrow>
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
            {rewards && (
              <>
                <Stat>
                  <b>
                    <Icon of={Star} size={20} /> Stufe {level}
                  </b>
                  <span>
                    {rest}/{levelStars} Sterne
                  </span>
                </Stat>
                <Stat>
                  <b>
                    <Icon of={Award} size={20} /> {profile.badges.length}
                  </b>
                  <span>Abzeichen</span>
                </Stat>
              </>
            )}
          </Stats>
        </Hello>
        {rewards && <Bar percent={(100 * rest) / levelStars} color="var(--orange)" />}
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
                  : 'Noch kein Ziel. Hast du bald eine Prüfung? Sag es Ibis oder trag sie im Lernplan ein.'}
              </Muted>
              {!active.length && (
                <div>
                  <Button onClick={() => goTo('plan')}>Ziel eintragen</Button>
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
                Fertig ausgefüllt? Fotografiere jede Seite und gib alle Fotos zusammen zurück. Ibis prüft sie, und das
                Blatt zählt wie eine Übung.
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
              <h2>Meine Ziele</h2>
              <Grid $min="280px">
                {active.map((g) => (
                  <GoalCard key={g.id} goal={g} readiness={readiness[g.id]} />
                ))}
              </Grid>
            </Stack>
          )}

          {current.length > 0 && (
            <Sheet>
              <h2>Meine Themen</h2>
              <TopicLines>
                {current.map((t) => (
                  <li key={t.id}>
                    <a href={`#subjects/${t.subject}/${t.id}`}>
                      <b>{t.name}</b>: {topicLine(stats.state(t))}
                    </a>
                  </li>
                ))}
              </TopicLines>
            </Sheet>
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
