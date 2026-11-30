// Modal.tsx – A window that lies on top of the page (for example "Mein Profil").
// It uses the browser's own <dialog> element, which already handles the Escape key and focus.
import { useEffect, useRef, type ReactNode } from "react";
import { Button, Spread, Stack } from "./ui.styled.tsx";
import { Icon, X } from "./Icon.tsx";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={title}>
      <Stack>
        <Spread>
          <h2>{title}</h2>
          <Button type="button" $variant="quiet" $small aria-label="Schliessen" onClick={onClose}><Icon of={X} size={18} /></Button>
        </Spread>
        {children}
      </Stack>
    </dialog>
  );
}
