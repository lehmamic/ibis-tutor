// Popover.styled.tsx – The parts our own form fields share: the field you click (FieldButton) and the
// little window that opens below it (PopoverPanel). Used by Select (a dropdown) and DatePicker (a calendar).
// We do not use the browser's own <select> or date field: they look different on every system and
// cannot be styled with our tokens.
//
// The panel uses the browser's popover feature: it lies above everything (also above a <dialog>),
// closes with Escape or a click outside, and sits next to its field with CSS anchor positioning.
// If there is no room below the field, it opens above it (position-try-fallbacks: flip-block).
import { css, styled } from 'next-yak';
import {
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

export const FieldButton = styled.button<{ $small?: boolean; $auto?: boolean; $empty?: boolean }>`
  font: 400 var(--text-md) var(--font-body);
  color: ${({ $empty }) => ($empty ? 'var(--muted)' : 'var(--ink)')};
  background: var(--input-bg);
  border: var(--input-border);
  border-radius: var(--radius-md);
  padding: var(--input-pad);
  min-height: var(--control-h);
  width: ${({ $auto }) => ($auto ? 'auto' : '100%')};
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  gap: var(--input-chevron-gap);
  text-align: left;
  transition:
    border-color var(--dur-fast) var(--ease-out),
    box-shadow var(--dur-fast) var(--ease-out);
  > span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  > svg {
    color: var(--muted);
    transition: transform var(--dur-fast) var(--ease-out);
  }
  &[aria-expanded='true'] > svg:last-child {
    transform: rotate(180deg);
  }
  &:hover:not(:disabled),
  &[aria-expanded='true'] {
    border-color: var(--blue);
  }
  &:focus-visible {
    border-color: var(--blue);
    border-radius: var(--radius-md);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  ${({ $small }) =>
    $small &&
    css`
      font-size: var(--text-sm);
      padding: var(--input-pad-small);
      min-height: var(--control-h-small);
    `}
`;

export const PopoverPanel = styled.div`
  inset: auto;
  margin: 0;
  margin-top: var(--popover-offset);
  top: anchor(bottom);
  left: anchor(left);
  min-width: anchor-size(width);
  position-try-fallbacks: flip-block, flip-inline;
  padding: var(--popover-pad);
  background: var(--popover-bg);
  color: var(--ink);
  border: var(--popover-border);
  border-radius: var(--popover-radius);
  box-shadow: var(--popover-shadow);
  font: 400 var(--text-md) var(--font-body);
  overflow: auto;
  max-height: var(--popover-max-h);
`;

// The name of a field inside a <label>: only the label's own text («Fach»), not the open list or calendar,
// which also lies inside the label. Set as aria-label when the caller gave none.
export function useFieldName(field: RefObject<HTMLElement | null>, given: string | undefined) {
  useEffect(() => {
    const el = field.current;
    const label = el?.closest('label');
    if (!el || given || !label) return;
    const own = [...label.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join(' ')
      .trim();
    if (own) el.setAttribute('aria-label', own);
  });
}

// Wires a field and its popover together. Put {...field} on the button and {...panel} on the PopoverPanel.
// `field` is the button: focus goes back to it when the popover closes while the focus was inside,
// and the popover closes when the focus leaves it (Tab).
export function usePopover(field: RefObject<HTMLElement | null>) {
  const id = useId();
  const anchor = '--pop-' + id.replace(/[^a-zA-Z0-9]/g, '');
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let focusInside = false;
    // Just before it closes, the focus is still where it was
    const onBeforeToggle = (e: Event) => {
      if ((e as ToggleEvent).newState === 'closed') focusInside = el.contains(document.activeElement);
    };
    const onToggle = (e: Event) => {
      const isOpen = (e as ToggleEvent).newState === 'open';
      setOpen(isOpen);
      // Closed with Escape while a day had the focus: that day is gone, so focus goes back to the field.
      // A click somewhere else keeps the focus there.
      if (!isOpen && focusInside && (document.activeElement === document.body || el.contains(document.activeElement)))
        field.current?.focus();
    };
    el.addEventListener('beforetoggle', onBeforeToggle);
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('beforetoggle', onBeforeToggle);
      el.removeEventListener('toggle', onToggle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- listeners are set up once; field is a ref
  }, []);
  const isOpen = () => !!ref.current?.matches(':popover-open');
  return {
    open,
    show: () => {
      if (!isOpen()) ref.current?.showPopover();
    },
    hide: () => {
      if (isOpen()) ref.current?.hidePopover();
    },
    field: { popoverTarget: id, style: { anchorName: anchor } as CSSProperties },
    panel: {
      id,
      ref,
      popover: 'auto' as const,
      style: { positionAnchor: anchor } as CSSProperties,
      // Our fields often sit inside a <label>. A click inside the panel would otherwise "click the label"
      // again, and that would toggle the popover.
      onClick: (e: MouseEvent) => e.preventDefault(),
      onBlur: (e: FocusEvent) => {
        const next = e.relatedTarget as Node | null;
        if (next && !ref.current?.contains(next) && next !== field.current && isOpen()) ref.current?.hidePopover();
      },
    },
  };
}
