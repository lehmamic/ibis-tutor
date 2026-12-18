import { type ReactNode, useId } from 'react';

import { Icon, TriangleAlert } from '../../components/Icon.tsx';
import { Notice } from '../../components/ui.styled.tsx';
import {
  GroupHead,
  RowControl,
  RowDetail,
  RowLabel,
  SettingRow,
  SettingsCard,
  SettingsGroup,
} from './parents.styled.tsx';

type GroupProps = { title: string; about: string; children: ReactNode };

export const Group = ({ children, ...head }: GroupProps) => (
  <CardsGroup {...head}>
    <SettingsCard>{children}</SettingsCard>
  </CardsGroup>
);

export function CardsGroup({ title, about, children }: GroupProps) {
  const id = useId();
  return (
    <SettingsGroup aria-labelledby={id}>
      <GroupHead>
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </GroupHead>
      {children}
    </SettingsGroup>
  );
}

export function Setting({
  name,
  hint,
  control,
  detail,
}: {
  name: string;
  hint?: ReactNode;
  control: (ids: { name: string; hint?: string }) => ReactNode;
  detail?: ReactNode;
}) {
  const id = useId();
  const ids = { name: id + '-name', hint: hint ? id + '-hint' : undefined };
  return (
    <SettingRow>
      <RowLabel>
        <b id={ids.name}>{name}</b>
        {hint && <small id={ids.hint}>{hint}</small>}
      </RowLabel>
      <RowControl>{control(ids)}</RowControl>
      {detail && <RowDetail>{detail}</RowDetail>}
    </SettingRow>
  );
}

export const Fixed = ({ children }: { children: ReactNode }) => (
  <Notice>
    <Icon of={TriangleAlert} size={18} /> {children}
  </Notice>
);
