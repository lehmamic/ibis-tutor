import { useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { RepresentationStats as Stats } from '../../../../shared/views/representations.ts';
import { Icon, Images } from '../../components/Icon.tsx';
import { Muted, Sheet, Stack } from '../../components/ui.styled.tsx';
import { ibis } from '../../store.tsx';
import { StatsTable } from './RepresentationStats.styled.tsx';

export function RepresentationStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    void ibis.representationStats().then((r) => setStats(failed(r) ? null : r));
  }, []);
  if (!stats || (!stats.templates.length && !stats.fallbacks && !stats.traced)) return null;
  return (
    <Sheet aria-labelledby="representation-stats">
      <Stack>
        <h2 id="representation-stats">
          <Icon of={Images} size={20} /> Darstellungen
        </h2>
        <Muted $small>
          {stats.fallbacks} Aufgaben zeigen nur den Ausschnitt aus dem Heft, {stats.traced} sind nachgezeichnet,{' '}
          {stats.unlinked} haben eine Darstellung ohne Vorlage.
        </Muted>
        {stats.templates.length > 0 && (
          <StatsTable>
            <thead>
              <tr>
                <th scope="col">Vorlage</th>
                <th scope="col">Aufgaben</th>
                <th scope="col">Versionen</th>
                <th scope="col">Rückmeldungen</th>
              </tr>
            </thead>
            <tbody>
              {stats.templates.map((t) => (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td>{t.tasks}</td>
                  <td>
                    {t.versions}
                    {t.pending ? ` (${t.pending} wartet)` : ''}
                  </td>
                  <td>{t.reports}</td>
                </tr>
              ))}
            </tbody>
          </StatsTable>
        )}
      </Stack>
    </Sheet>
  );
}
