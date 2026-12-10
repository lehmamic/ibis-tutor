// MaterialOverview.tsx – For the parents: all material, by subject → topic, with what became of it
// and how well the kid solves its tasks. Parents can move material to another subject or take it back.
import { styled } from 'next-yak';
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type MaterialTree } from '../../../shared/views/material.ts';
import { Camera, Icon, PencilLine, TriangleAlert } from '../components/Icon.tsx';
import { Select } from '../components/Select.tsx';
import { Button, Muted, Pill, Row, Stack } from '../components/ui.styled.tsx';
import { ibis, useKid } from '../store.tsx';

const Topic = styled.section`
  border: 1.5px solid var(--line);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
  h4 {
    margin: 0 0 var(--space-1);
  }
  > div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    align-items: center;
    padding: var(--space-1) 0;
    border-top: 1px dashed var(--line);
  }
`;

const STATUS: Record<string, string> = {
  running: 'wird gelesen',
  waiting: 'wartet auf Freigabe',
  approved: 'freigegeben',
  rejected: 'zurückgezogen',
  failed: 'fehlgeschlagen',
};
const percent = (r: number | null) => (r === null ? 'noch nicht geübt' : Math.round(r * 100) + '% richtig');

export function MaterialOverview() {
  const { profile, subjects, reload } = useKid();
  const [tree, setTree] = useState<MaterialTree | null>(null);
  const [error, setError] = useState('');
  const load = async () => {
    const t = await ibis.materialOverview(profile.id);
    if (failed(t)) setError(t.error);
    else setTree(t);
  };
  useEffect(() => {
    void load();
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(work: Promise<unknown>) {
    const r = await work;
    if (failed(r)) setError((r as { error: string }).error);
    await load();
    void reload();
  }

  if (error)
    return (
      <Muted>
        <Icon of={TriangleAlert} size={16} /> {error}
      </Muted>
    );
  if (!tree) return null;
  if (!tree.length) return <Muted>Noch kein Material.</Muted>;
  return (
    <Stack $gap="12px">
      {tree.map((s) => (
        <Stack key={s.subject} $gap="8px">
          <h3>{s.subject}</h3>
          {s.topics.map((t) => (
            <Topic key={t.topic}>
              <h4>{t.topic}</h4>
              {t.entries.map((e) => (
                <div key={e.id}>
                  <span>
                    <Icon of={e.source === 'text' ? PencilLine : Camera} size={16} /> <b>{e.title}</b>
                    <Muted $small>
                      {new Date(e.created).toLocaleDateString('de-CH')} · {e.tasks} Übungen · {e.words} Wörter
                      {e.goal ? ' · für ' + e.goal : ''} · {percent(e.solveRate)}
                    </Muted>
                  </span>
                  <Row>
                    <Pill $tone={e.status === 'approved' ? 'good' : e.status === 'rejected' ? 'past' : undefined}>
                      {STATUS[e.status] ?? e.status}
                    </Pill>
                    {e.status === 'approved' && (
                      <>
                        <Select
                          aria-label="Anderes Fach"
                          value=""
                          onChange={(subject) => act(ibis.correctMaterial(profile.id, e.id, { subject }))}
                          placeholder="Fach ändern …"
                          small
                          auto
                          options={subjects.map((x) => ({ value: x.id, label: x.name }))}
                        />
                        <Button $small $variant="quiet" onClick={() => act(ibis.withdrawMaterial(profile.id, e.id))}>
                          Zurückziehen
                        </Button>
                      </>
                    )}
                    {e.status === 'failed' && (
                      <Button $small $variant="quiet" onClick={() => act(ibis.withdrawMaterial(profile.id, e.id))}>
                        Wegräumen
                      </Button>
                    )}
                  </Row>
                </div>
              ))}
            </Topic>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}
