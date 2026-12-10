// Combobox.tsx – A field to type in, with a list to choose from: an existing entry, or a new name.
//
//   <Combobox value={subjectId} text={name} options={subjects} onChange={({ id, name }) => …} newLabel="neues Fach" />
//
// Typing filters the list. The last entry («Musik» neues Fach) takes what was typed as a new name.
// Keyboard like Select: arrow keys move, Enter chooses, Escape closes and puts the old text back.
// In a tag field nothing is marked until the arrow keys move: Enter then takes what was typed, never another entry.
// Leaving the field changes nothing: half a name typed to filter must not become a new subject or topic.
// In a tag field (onTyped) the text stays when the field is left, but is not taken either: the field reports it,
// and the form asks the kid to press Enter or clear it before saving. Nothing is decided for the kid.
import { css, styled } from 'next-yak';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

import { sameName } from '../../../shared/views/topics.ts';
import { Check, ChevronDown, Icon, Plus } from './Icon.tsx';
import { PopoverPanel, useFieldName, usePopover } from './Popover.styled.tsx';
import type { SelectOption } from './Select.tsx';

export type ComboChoice = { id?: string; name: string }; // id: an existing entry; without: a new name

const Wrap = styled.span<{ $small?: boolean; $bare?: boolean }>`
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: var(--combo-min-w);
  > input {
    width: 100%;
    padding-right: var(--space-6);
    ${({ $small }) => ($small ? 'font-size: var(--text-sm); min-height: var(--control-h-small); padding-block: 0;' : '')}
  }
  > svg {
    position: absolute;
    right: var(--space-2);
    color: var(--muted);
    pointer-events: none;
  }
  /* bare: it sits inside another field (the topic field of a goal), which draws the border and the focus */
  ${({ $bare }) =>
    $bare &&
    css`
      flex: 1;
      min-width: var(--topic-type-min-w);
      > input,
      > input:hover,
      > input:focus-visible {
        border: none;
        background: transparent;
        box-shadow: none;
        padding: var(--space-1) var(--space-1);
        min-height: var(--topic-chip-h);
      }
      > svg {
        display: none;
      }
    `}
`;

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: calc(var(--space-1) / 2);
`;

const Item = styled.li<{ $active: boolean; $selected: boolean; $new?: boolean }>`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--option-pad);
  border-radius: var(--radius-sm);
  cursor: pointer;
  white-space: nowrap;
  font-weight: ${({ $selected }) => ($selected ? 600 : 400)};
  color: ${({ $selected, $new }) => ($selected || $new ? 'var(--blue)' : 'var(--ink)')};
  background: ${({ $active }) => ($active ? 'var(--blue-soft)' : 'transparent')};
  > span {
    flex: 1;
  }
  > em {
    font-style: normal;
    color: var(--muted);
    font-size: var(--text-sm);
  }
`;

type Props = {
  value: string; // the id of the chosen entry ("" when none, or a new name that is not made yet)
  text: string; // what the field shows: the chosen entry's name, or the new name
  options: SelectOption[];
  onChange: (choice: ComboChoice) => void;
  newLabel: string; // e.g. "neues Fach"
  placeholder?: string;
  small?: boolean;
  bare?: boolean; // no border and no arrow: it sits inside another field
  onTyped?: (name: string) => void; // a tag field: what is typed and not chosen yet; it stays when the field is left
  known?: string[]; // names that are there already but not in the list (a tag field's chips): never offered as new
  'aria-label'?: string;
};

const same = sameName;

export function Combobox({
  value,
  text,
  options,
  onChange,
  newLabel,
  placeholder,
  small,
  bare,
  onTyped,
  known = [],
  ...rest
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const pop = usePopover(input);
  useFieldName(input, rest['aria-label']);
  const listId = useId();
  const [typed, setTyped] = useState(text);
  const [chosen, setChosen] = useState(text); // what the field last held as a choice: the list is not filtered by it

  // In a tag field no entry is marked until the kid moves with the arrow keys (-1): Enter takes the marked entry,
  // and without one what was typed (the entry with exactly that name, else the new name), as the hint below says.
  const none = onTyped ? -1 : 0;
  const [active, setActive] = useState(none);
  useEffect(() => {
    setTyped(text);
    setChosen(text);
  }, [text]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tell the parent only when the text changes, not when it passes a new callback
  useEffect(() => onTyped?.(typed.trim()), [typed]);

  const name = typed.trim();
  // The list is filtered by what was typed, as long as it differs from the chosen entry (so opening shows all).
  // Derived, never kept apart: the field and the list always agree (also in a tag field, where text stays).
  const filter = name === chosen.trim() ? '' : name;
  const shown = filter ? options.filter((o) => o.label.toLowerCase().includes(filter.toLowerCase())) : options;
  const offerNew = !!name && !options.some((o) => same(o.label, name)) && !known.some((k) => same(k, name));
  const count = shown.length + (offerNew ? 1 : 0);
  const optionId = (i: number) => listId + '-' + i;
  useEffect(() => {
    if (pop.open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the active entry or the open state changes
  }, [active, pop.open]);

  const choose = (choice: ComboChoice) => {
    pop.hide();
    setTyped(choice.name);
    setChosen(choice.name);
    if (choice.id ? choice.id !== value : !same(choice.name, text) || !!value) onChange(choice);
  };
  const chooseAt = (i: number) =>
    i < shown.length ? choose({ id: shown[i].value, name: shown[i].label }) : offerNew && choose({ name });
  const undo = () => {
    setTyped(text);
    pop.hide();
  };
  // Enter without a marked entry: the entry with exactly that name, else the new name. Empty: nothing.
  const commit = () => {
    if (!name) return undo();
    const exact = options.find((o) => same(o.label, name));
    choose(exact ? { id: exact.value, name: exact.label } : { name });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const move = (i: number) => {
      e.preventDefault();
      if (!pop.open) pop.show();
      setActive(Math.min(Math.max(i, none), count - 1));
    };
    if (e.key === 'ArrowDown') move(pop.open ? active + 1 : 0);
    else if (e.key === 'ArrowUp') move(active - 1);
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (pop.open && count && active >= 0) chooseAt(active);
      else commit();
    } else if (e.key === 'Escape') undo();
  };

  return (
    <>
      <Wrap $small={small} $bare={bare}>
        <input
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={pop.open}
          aria-controls={pop.panel.id}
          aria-activedescendant={pop.open && count && active >= 0 ? optionId(active) : undefined}
          aria-label={rest['aria-label']}
          value={typed}
          placeholder={placeholder}
          style={pop.field.style}
          onFocus={() => {
            setActive(none);
            pop.show();
          }}
          onChange={(e) => {
            setTyped(e.target.value);
            setActive(none);
            pop.show();
          }}
          onBlur={(e) => {
            if (document.getElementById(pop.panel.id)?.contains(e.relatedTarget as Node | null)) return;
            if (onTyped) pop.hide();
            else undo();
          }}
          onKeyDown={onKeyDown}
        />
        <Icon of={ChevronDown} size={small ? 16 : 18} />
      </Wrap>
      <PopoverPanel {...pop.panel} popover="manual" onBlur={undefined}>
        <List role="listbox" aria-label={rest['aria-label']}>
          {shown.map((o, i) => (
            <Item
              key={o.value}
              id={optionId(i)}
              role="option"
              aria-selected={o.value === value}
              $active={i === active}
              $selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => chooseAt(i)}
            >
              <span>{o.label}</span>
              {o.value === value && <Icon of={Check} size={16} />}
            </Item>
          ))}
          {offerNew && (
            <Item
              id={optionId(shown.length)}
              role="option"
              aria-selected={false}
              $active={active === shown.length}
              $selected={false}
              $new
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(shown.length)}
              onClick={() => chooseAt(shown.length)}
            >
              <Icon of={Plus} size={16} />
              <span>«{name}»</span>
              <em>{newLabel}</em>
            </Item>
          )}
        </List>
      </PopoverPanel>
    </>
  );
}
