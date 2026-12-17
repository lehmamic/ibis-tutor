import { useState } from 'react';

import type { WorksheetListItem } from '../../../../shared/views/worksheets.ts';
import type { SheetGroup } from '../../lib/sheetState.ts';
import { Muted, Stack } from '../ui.styled.tsx';
import { SheetCard } from './SheetCard.tsx';
import { Cards, Chip, Filters, GroupTitle } from './worksheets.styled.tsx';

type Filter = 'all' | 'open' | 'checked';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Alle' },
  { value: 'open', label: 'Offen' },
  { value: 'checked', label: 'Geprüft' },
];

const SHOW_ALL_UP_TO = 6;

const shows = (filter: Filter, sheet: WorksheetListItem) =>
  filter === 'all' || (filter === 'open' ? sheet.open || sheet.reading : !sheet.open && !sheet.reading);

export function SheetFolder({ groups, empty }: { groups: SheetGroup[]; empty: string }) {
  const count = groups.reduce((n, g) => n + g.sheets.length, 0);
  const [filter, setFilter] = useState<Filter>(count > SHOW_ALL_UP_TO ? 'open' : 'all');
  if (!count) return <Muted $small>{empty}</Muted>;
  const shown = groups
    .map((g) => ({ ...g, sheets: g.sheets.filter((s) => shows(filter, s)) }))
    .filter((g) => g.sheets.length);
  return (
    <Stack $gap="var(--space-3)">
      {count > 1 && (
        <Filters role="group" aria-label="Blätter zeigen">
          {FILTERS.map((f) => (
            <Chip key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </Chip>
          ))}
        </Filters>
      )}
      {!shown.length && <Muted $small>Hier ist gerade kein Blatt.</Muted>}
      {shown.map((g) => (
        <Stack key={g.key} $gap="var(--space-2)">
          {g.title && <GroupTitle>{g.title}</GroupTitle>}
          <Cards>
            {g.sheets.map((s) => (
              <SheetCard key={s.id} sheet={s} />
            ))}
          </Cards>
        </Stack>
      ))}
    </Stack>
  );
}
