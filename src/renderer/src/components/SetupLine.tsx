import { type ReactNode, useId } from 'react';

import { RowControl, RowDetail, RowLabel, SettingRow } from '../pages/parents/parents.styled.tsx';

export function SetupLine({
  name,
  hint,
  value,
  control,
  detail,
}: {
  name: string;
  hint?: ReactNode;
  value?: ReactNode;
  control?: ReactNode;
  detail?: ReactNode;
}) {
  const id = useId();
  return (
    <SettingRow aria-labelledby={id}>
      <RowLabel>
        <b id={id}>{name}</b>
        {hint && <small>{hint}</small>}
      </RowLabel>
      <RowControl>
        {value}
        {control}
      </RowControl>
      {detail && <RowDetail>{detail}</RowDetail>}
    </SettingRow>
  );
}
