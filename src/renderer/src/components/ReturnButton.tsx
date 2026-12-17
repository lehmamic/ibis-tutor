import { useState } from 'react';

import { useKid } from '../store.tsx';
import { Camera, Icon } from './Icon.tsx';
import { Button } from './ui.styled.tsx';
import { ReturnDialog } from './worksheets/ReturnDialog.tsx';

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
  const { worksheets } = useKid();
  const [open, setOpen] = useState(false);
  const sheet = worksheets.find((w) => w.id === sheetId);
  if (!sheet) return null;
  return (
    <>
      <Button type="button" $small={small} onClick={() => setOpen(true)}>
        <Icon of={Camera} size={small ? 16 : 18} /> {label}
      </Button>
      {open && (
        <ReturnDialog
          sheet={sheet}
          onClose={(sent) => {
            setOpen(false);
            if (sent) onDone?.();
          }}
        />
      )}
    </>
  );
}
