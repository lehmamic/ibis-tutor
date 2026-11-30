// useDropdown.ts – Open and close a dropdown menu, like the profile menu in the sidebar.
//
// While the menu is open, it closes on a click somewhere else, when the keyboard focus leaves it, or on Escape.
// Put `areaRef` on the element around the button and the menu, and `buttonRef` on the button.
import { useCallback, useEffect, useId, useRef, useState } from "react";

export function useDropdown() {
  const [open, setOpen] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Close the menu. If the keyboard focus was in it, give the focus back to the button so it is not lost.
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
    // Only focus that leaves the area (the button or the menu) counts. Focus that moves elsewhere without starting here does not.
    const onFocusOut = (e: FocusEvent) => {
      const area = areaRef.current;
      const to = e.relatedTarget as Node | null;
      if (area?.contains(e.target as Node) && to && !area.contains(to)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      // Only an Escape pressed in the area is used up. Elsewhere (a search field, a dialog) it keeps its own meaning too.
      if (areaRef.current?.contains(e.target as Node)) e.preventDefault();
      close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return {
    open,
    close,
    areaRef,
    buttonRef,
    // Spread on the button that opens the menu.
    buttonProps: { "aria-expanded": open, "aria-controls": open ? menuId : undefined, onClick: () => setOpen(!open) },
    menuId,
  };
}
