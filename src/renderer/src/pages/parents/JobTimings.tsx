import { useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { JobTimingReport } from '../../../../shared/views/material.ts';
import { Gauge, Icon, Lightbulb } from '../../components/Icon.tsx';
import { Bar, Muted, Sheet, Stack } from '../../components/ui.styled.tsx';
import { KIND_NAME, minutesText, STEP_NAME, SUGGESTION_TEXT } from '../../lib/jobTexts.ts';
import { ibis } from '../../store.tsx';

export function JobTimings() {
  const [report, setReport] = useState<JobTimingReport | null>(null);
  useEffect(() => {
    void ibis.jobTimings().then((r) => setReport(failed(r) ? null : r));
  }, []);
  if (!report) return null;
  return (
    <Sheet aria-labelledby="job-timings">
      <Stack>
        <h2 id="job-timings">
          <Icon of={Gauge} size={20} /> Wie lange Aufträge dauern
        </h2>
        <Muted $small>
          {report.count} Aufträge gemessen
          {report.noData ? `, ${report.noData} ältere ohne Messung` : ''}.
        </Muted>
        {report.perKind.map((k) => (
          <Muted key={k.kind} $small>
            {KIND_NAME[k.kind]}: meist {minutesText(k.medianMs)}
            {k.kind === 'material' ? `, pro Seite ${minutesText(k.medianPerPageMs)}` : ''} ({k.count}×)
          </Muted>
        ))}
        {report.stepShares.map((s) => (
          <Stack key={s.step} $gap="var(--space-1)">
            <Muted $small>
              {STEP_NAME[s.step]}: {Math.round(s.share * 100)} % der Zeit
            </Muted>
            <Bar percent={s.share * 100} />
          </Stack>
        ))}
        {report.suggestions.map((id) => (
          <Muted key={id} $small>
            <Icon of={Lightbulb} size={14} /> {SUGGESTION_TEXT[id]}
          </Muted>
        ))}
      </Stack>
    </Sheet>
  );
}
