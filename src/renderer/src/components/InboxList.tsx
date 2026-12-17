import { useState } from 'react';

import { failed, type Maybe } from '../../../shared/contracts/api.ts';
import { type MaterialChange } from '../../../shared/contracts/inputs.ts';
import { type InboxJob } from '../../../shared/views/material.ts';
import { SUBJECT_COLORS } from '../../../shared/views/subjectColors.ts';
import { splitInbox } from '../lib/inboxCard.ts';
import { needsReview } from '../lib/taskReview.ts';
import { ibis, useAdults, useKid } from '../store.tsx';
import { Fold } from './Fold.tsx';
import { Icon, Lock } from './Icon.tsx';
import { Cards } from './InboxCard.styled.tsx';
import { InboxCard, type InboxCardActions } from './InboxCard.tsx';
import { Button, ErrorText, Field, Grid, Muted, Notice, Row, Stack } from './ui.styled.tsx';

export function InboxList({ jobs, empty, review }: { jobs: InboxJob[]; empty: string; review?: boolean }) {
  const { profile, reload } = useKid();
  const adults = useAdults();
  const [error, setError] = useState('');
  const [needPassword, setNeedPassword] = useState<null | { retry: () => Promise<void> }>(null);
  const [reviewedJob, setReviewedJob] = useState('');
  const [kidMayOpen, setKidMayOpen] = useState<Record<string, boolean>>({});

  async function act(run: () => Promise<Maybe<unknown>>): Promise<void> {
    const r = await run();
    if (failed(r)) return /Passwort/.test(r.error) ? setNeedPassword({ retry: () => act(run) }) : setError(r.error);
    setError('');
    void reload();
  }

  async function decide(job: InboxJob, approve: boolean): Promise<void> {
    const name = adults ? job.newSubject : job.suggestedSubject;
    const r = await ibis.decide(
      profile.id,
      job.id,
      approve,
      approve && !job.subjectId && name ? { name, color: adults ? '' : SUBJECT_COLORS.teal } : undefined,
      job.kind === 'source' ? (kidMayOpen[job.id] ?? false) : undefined,
    );
    if (failed(r))
      return /Passwort/.test(r.error) ? setNeedPassword({ retry: () => decide(job, approve) }) : setError(r.error);
    setError('');
    setReviewedJob('');
    void reload();
  }

  // Why the password even when the parents are logged in: the review shows the solutions, and the child may sit here.
  function approve(job: InboxJob): void {
    const findHidden = job.kind === 'source' && !job.find;
    if (!findHidden && (review || job.id === reviewedJob || !needsReview(job))) return void decide(job, true);
    setError('');
    setNeedPassword({
      retry: async () => {
        if (findHidden) await reload();
        setReviewedJob(job.id);
      },
    });
  }

  async function withdraw(materialId: string) {
    const r = await ibis.withdrawMaterial(profile.id, materialId);
    if (failed(r)) return setError(r.error);
    setError('');
    void reload();
  }

  async function correct(job: InboxJob, change: MaterialChange) {
    if (!job.materialId) return;
    const r = await ibis.correctMaterial(profile.id, job.materialId, change);
    if (failed(r)) setError(r.error);
    void reload();
  }

  const cardActions: InboxCardActions = {
    act,
    decide,
    approve,
    withdraw,
    correct,
    retry: async (job) => {
      await ibis.retryJob(profile.id, job.id);
      void reload();
    },
    kidMayOpen: (job) => kidMayOpen[job.id] ?? false,
    setKidMayOpen: (job, on) => setKidMayOpen({ ...kidMayOpen, [job.id]: on }),
    onError: setError,
  };
  const card = (job: InboxJob) => (
    <InboxCard key={job.id} job={job} review={review} reviewed={job.id === reviewedJob} actions={cardActions} />
  );
  const { open, settled } = review ? { open: jobs, settled: [] } : splitInbox(jobs);

  return (
    <Stack $gap="var(--space-3)">
      {!jobs.length && <Muted>{empty}</Muted>}
      {open.length > 0 && <Cards>{open.map(card)}</Cards>}
      {settled.length > 0 && (
        <Fold label="Erledigt" count={settled.length}>
          <Cards>{settled.map(card)}</Cards>
        </Fold>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {needPassword && (
        <Notice $tone="warm">
          <ParentUnlock
            onUnlocked={async () => {
              const n = needPassword;
              setNeedPassword(null);
              await n.retry();
            }}
          />
        </Notice>
      )}
    </Stack>
  );
}

function ParentUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [pw, setPw] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await ibis.parentLogin(pw)) onUnlocked();
        else setWrong(true);
      }}
    >
      <Grid $min="200px">
        <Field>
          <span>
            <Icon of={Lock} size={16} /> Freigeben dürfen nur Eltern. Passwort:
          </span>
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Row>
          <Button type="submit">OK</Button>
          {wrong && <ErrorText role="alert">Falsches Passwort.</ErrorText>}
        </Row>
      </Grid>
    </form>
  );
}
