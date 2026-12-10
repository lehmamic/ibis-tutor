import { useCallback, useEffect, useId, useRef, useState } from 'react';

export function useDropdown() {
  const [open, setOpen] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const close = useCallback(() => {
    const hadFocus = areaRef.current?.contains(document.activeElement) ?? false;
    setOpen(false);
    if (hadFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!areaRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onFocusOut = (e: FocusEvent) => {
      const area = areaRef.current;
      const to = e.relatedTarget as Node | null;
      if (area?.contains(e.target as Node) && to && !area.contains(to)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
      // Why: only an Escape pressed in the area is used up; elsewhere (a search field, a dialog) it keeps its meaning.
      if (areaRef.current?.contains(e.target as Node)) e.preventDefault();
      close();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return {
    open,
    close,
    areaRef,
    buttonRef,
    buttonProps: { 'aria-expanded': open, 'aria-controls': open ? menuId : undefined, onClick: () => setOpen(!open) },
    menuId,
  };
}
