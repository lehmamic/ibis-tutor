// Modal.tsx – A window that lies on top of the page (for example "Mein Profil").
// It uses the browser's own <dialog> element, which already handles the Escape key and focus.
// While `locked` (for example while Ibis draws a picture) neither Escape nor the X closes it.
import { type ReactNode, useEffect, useRef } from 'react';

import { Icon, X } from './Icon.tsx';
import { Button, Spread, Stack } from './ui.styled.tsx';

export function Modal({
  title,
  onClose,
  locked = false,
  children,
}: {
  title: string;
  onClose: () => void;
  locked?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
      aria-label={title}
    >
      <Stack>
        <Spread>
          <h2>{title}</h2>
          <Button
            type="button"
            $variant="quiet"
            $small
            aria-label="Schliessen"
            disabled={locked}
            title={locked ? 'Warte, bis Ibis fertig gezeichnet hat' : undefined}
            onClick={onClose}
          >
            <Icon of={X} size={18} />
          </Button>
        </Spread>
        {children}
      </Stack>
    </dialog>
  );
}
