import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { ibis, useKid } from '../store.tsx';
import { Camera, Icon, TriangleAlert } from './Icon.tsx';
import { ButtonLabel, Muted } from './ui.styled.tsx';

export function ReturnButton({
  sheetId,
  onDone,
  label = 'Blatt zurückgeben',
  small = true,
}: {
  sheetId: string;
  onDone?: () => void;
  label?: string;
  small?: boolean;
}) {
  const { profile, reload } = useKid();
  const [error, setError] = useState('');
  return (
    <>
      <label>
        <ButtonLabel $small={small}>
          <Icon of={Camera} size={small ? 16 : 18} /> {label}
        </ButtonLabel>
        <input
          type="file"
          accept="image/*,.pdf,.heic"
          multiple
          hidden
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            if (!files.length) return;
            const r = await ibis.returnWorksheet(
              profile.id,
              sheetId,
              await Promise.all(files.map(async (file) => ({ name: file.name, bytes: await file.arrayBuffer() }))),
            );
            setError(failed(r) ? r.error : '');
            onDone?.();
            void reload();
          }}
        />
      </label>
      {error && (
        <Muted $small>
          <Icon of={TriangleAlert} size={14} /> {error}
        </Muted>
      )}
    </>
  );
}
