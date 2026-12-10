// Select.tsx – Our dropdown, instead of the browser's <select>.
//
//   <Select value={subject} onChange={setSubject} options={[{ value: "m", label: "Mathe" }]} />
//
// Keyboard (like a normal select): arrow keys open the list and move, Enter or Space choose,
// Escape closes, typing a letter jumps to the next entry that starts with it.
// The focus stays on the field; the list shows the active entry (aria-activedescendant).
import { styled } from 'next-yak';
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

import { Check, ChevronDown, Icon } from './Icon.tsx';
import { FieldButton, PopoverPanel, useFieldName, usePopover } from './Popover.styled.tsx';

export type SelectOption = { value: string; label: string };

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: calc(var(--space-1) / 2);
`;

const Item = styled.li<{ $active: boolean; $selected: boolean }>`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--option-pad);
  border-radius: var(--radius-sm);
  cursor: pointer;
  white-space: nowrap;
  font-weight: ${({ $selected }) => ($selected ? 600 : 400)};
  color: ${({ $selected }) => ($selected ? 'var(--blue)' : 'var(--ink)')};
  background: ${({ $active }) => ($active ? 'var(--blue-soft)' : 'transparent')};
  > span {
    flex: 1;
  }
`;

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string; // shown while no entry is chosen
  disabled?: boolean;
  small?: boolean;
  auto?: boolean; // as wide as its text instead of the full width
  'aria-label'?: string;
  style?: CSSProperties;
};

export function Select({
  value,
  options,
  onChange,
  placeholder = 'Wählen …',
  disabled,
  small,
  auto,
  style,
  ...rest
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = usePopover(button);
  useFieldName(button, rest['aria-label']);
  const listId = useId();
  const selected = options.findIndex((o) => o.value === value);
  const [active, setActive] = useState(0);
  const optionId = (i: number) => listId + '-' + i;

  const [typed, setTyped] = useState(-1); // an entry found by typing while the list was closed
  useEffect(() => {
    if (pop.open) setActive(typed >= 0 ? typed : Math.max(selected, 0));
    else setTyped(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the list opens or closes
  }, [pop.open]);
  useEffect(() => {
    if (pop.open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the active entry or the open state changes
  }, [active, pop.open]);

  const choose = (i: number) => {
    const option = options[i];
    if (option && option.value !== value) onChange(option.value);
    pop.hide();
    button.current?.focus();
  };

  // The next entry after `from` that starts with this letter, or -1
  const byLetter = (key: string, from: number) => {
    const letter = key.toLowerCase();
    for (let step = 1; step <= options.length; step++) {
      const i = (from + step) % options.length;
      if (options[i].label.toLowerCase().startsWith(letter)) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (!pop.open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        pop.show();
      } else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Typing a letter opens the list at the next matching entry; Enter then chooses it.
        // (Choosing right away would be risky: some selects act at once, e.g. «Fach ändern».)
        const i = byLetter(e.key, selected);
        if (i >= 0) {
          pop.show();
          setTyped(i);
        }
      }
      return;
    }
    const move = (i: number) => {
      e.preventDefault();
      setActive(Math.min(Math.max(i, 0), last));
    };
    if (e.key === 'ArrowDown') move(active + 1);
    else if (e.key === 'ArrowUp') move(active - 1);
    else if (e.key === 'Home' || e.key === 'PageUp') move(0);
    else if (e.key === 'End' || e.key === 'PageDown') move(last);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Tab') pop.hide();
    else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = byLetter(e.key, active);
      if (i >= 0) move(i);
    }
  };

  const shown = options[selected];
  return (
    <>
      <FieldButton
        ref={button}
        id={listId + '-field'}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={pop.open}
        aria-controls={pop.panel.id}
        aria-activedescendant={pop.open ? optionId(active) : undefined}
        aria-label={rest['aria-label']}
        disabled={disabled}
        $small={small}
        $auto={auto}
        $empty={!shown}
        onKeyDown={onKeyDown}
        {...pop.field}
        style={{ ...style, ...pop.field.style }}
      >
        <span>{shown ? shown.label : placeholder}</span>
        <Icon of={ChevronDown} size={small ? 16 : 18} />
      </FieldButton>
      <PopoverPanel {...pop.panel}>
        <List role="listbox" aria-labelledby={listId + '-field'}>
          {options.map((o, i) => (
            <Item
              key={o.value}
              id={optionId(i)}
              role="option"
              aria-selected={i === selected}
              $active={i === active}
              $selected={i === selected}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              <span>{o.label}</span>
              {i === selected && <Icon of={Check} size={16} />}
            </Item>
          ))}
        </List>
      </PopoverPanel>
    </>
  );
}
