// ReturnButton.tsx – «Blatt zurückgeben»: give a filled-in worksheet back as a photo.
import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { ibis, useKid } from '../store.tsx';
import { Camera, Icon, TriangleAlert } from './Icon.tsx';
import { ButtonLabel, Muted } from './ui.styled.tsx';

// «Blatt zurückgeben»: choose the photo of the filled-in sheet. Ibis checks it and tells you in the panel.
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
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const r = await ibis.returnWorksheet(profile.id, sheetId, {
              name: file.name,
              bytes: await file.arrayBuffer(),
            });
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
