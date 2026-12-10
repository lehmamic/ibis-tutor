import { css, styled } from 'next-yak';
import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from 'react';

import {
  addDays,
  addMonths,
  MONTH_NAMES,
  monthGrid,
  monthStart,
  pretty,
  prettyLong,
  toDate,
  today,
  WEEKDAYS,
  weekOrder,
  weekStartOf,
} from '../../../shared/contracts/dates.ts';
import { useWeekStart } from '../store.tsx';
import { CalendarDays, ChevronLeft, ChevronRight, Icon, TriangleAlert } from './Icon.tsx';
import { FieldButton, PopoverPanel, useFieldName, usePopover } from './Popover.styled.tsx';
import { Button } from './ui.styled.tsx';

const Wrap = styled.span<{ $auto?: boolean }>`
  position: relative;
  display: ${({ $auto }) => ($auto ? 'inline-flex' : 'flex')};
  max-width: 100%;
`;

// Why: it lies under the field, so the browser's validation hint points at the field.
const Check = styled.input`
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  padding: 0;
  border: 0;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-bottom: var(--space-1-5);
  > strong {
    font-family: var(--font-display);
    font-size: var(--text-md);
  }
`;

const Days = styled.div`
  display: grid;
  grid-template-columns: repeat(7, var(--calendar-cell));
  gap: calc(var(--space-1) / 2);
  > abbr {
    text-align: center;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    padding-bottom: var(--space-1);
  }
`;

const Day = styled.button<{ $outside: boolean; $today: boolean; $selected: boolean }>`
  width: var(--calendar-cell);
  height: var(--calendar-cell);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  font: 400 var(--text-sm) var(--font-body);
  color: ${({ $outside }) => ($outside ? 'var(--muted)' : 'var(--ink)')};
  transition: background-color var(--dur-fast) var(--ease-out);
  &:hover:not(:disabled) {
    background: var(--blue-soft);
  }
  &:disabled {
    opacity: 0.35;
    cursor: default;
  }
  ${({ $today }) =>
    $today &&
    css`
      border-color: var(--orange);
      font-weight: 600;
    `}
  ${({ $selected }) =>
    $selected &&
    css`
      background: var(--btn-bg);
      color: var(--on-blue);
      font-weight: 600;
      &:hover:not(:disabled) {
        background: var(--btn-bg);
      }
    `}
`;

const Problem = styled.p`
  display: flex;
  align-items: center;
  gap: var(--space-1-5);
  margin-bottom: var(--space-2);
  padding: var(--space-1-5) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: var(--text-sm);
  font-weight: 500;
`;

const Foot = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: var(--space-1);
  padding-top: var(--space-1-5);
`;

const shortDate = (s: string) => (s.slice(0, 4) === today().slice(0, 4) ? pretty(s) : prettyLong(s));
const monthTitle = (s: string) => MONTH_NAMES[toDate(s).getMonth()] + ' ' + toDate(s).getFullYear();
const shiftMonth = (s: string, n: number) => {
  const target = addMonths(s, n);
  const last = addDays(addMonths(target, 1), -1);
  const day = Math.min(toDate(s).getDate(), toDate(last).getDate());
  return target.slice(0, 8) + String(day).padStart(2, '0');
};

type Props = {
  value: string;
  onChange: (date: string) => void;
  min?: string;
  keep?: string;
  required?: boolean;
  clearable?: boolean;
  small?: boolean;
  auto?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  style?: CSSProperties;
};

export function DatePicker({
  value,
  onChange,
  min,
  keep,
  required,
  clearable,
  small,
  auto,
  placeholder = 'Datum wählen',
  style,
  ...rest
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = usePopover(button);
  useFieldName(button, rest['aria-label']);
  const [problem, setProblem] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const check = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(value || today());
  const allowed = (d: string) => !min || d >= min;
  const month = monthStart(focus);
  const first = useWeekStart();

  useEffect(() => {
    if (!pop.open) return;
    const start = value && allowed(value) ? value : min && min > today() ? min : today();
    setFocus(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the calendar opens
  }, [pop.open]);
  useEffect(() => {
    if (pop.open) grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus, pop.open]);
  const invalid =
    required && !value
      ? 'Wähle ein Datum.'
      : value && min && value < min && value !== keep
        ? 'Wähle ein Datum ab ' + prettyLong(min) + '.'
        : '';
  useEffect(() => {
    check.current?.setCustomValidity(invalid);
    if (!invalid) setProblem('');
  }, [invalid]);

  const pick = (d: string) => {
    if (!allowed(d)) return;
    if (d !== value) onChange(d);
    pop.hide();
    button.current?.focus();
  };

  const clear = () => {
    onChange('');
    pop.hide();
    button.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const go: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      Home: () => weekStartOf(focus, first),
      End: () => addDays(weekStartOf(focus, first), 6),
      PageUp: () => shiftMonth(focus, -1),
      PageDown: () => shiftMonth(focus, 1),
    };
    if (!go[e.key]) return;
    e.preventDefault();
    const next = go[e.key]();
    setFocus(min && next < min ? min : next);
  };

  return (
    <Wrap $auto={auto} style={style}>
      <FieldButton
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={pop.open}
        aria-controls={pop.panel.id}
        aria-label={rest['aria-label']}
        $small={small}
        $auto={auto}
        $empty={!value}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !pop.open) {
            e.preventDefault();
            pop.show();
          }
        }}
        {...pop.field}
      >
        <Icon of={CalendarDays} size={small ? 16 : 18} />
        <span>{value ? shortDate(value) : placeholder}</span>
      </FieldButton>
      {/* Why: after the button, so a wrapping <label> belongs to the button */}
      <Check
        ref={check}
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value}
        onChange={() => {}}
        onInvalid={(e) => {
          e.preventDefault();
          setProblem(invalid);
          // Why: only the form's first invalid field takes the focus; otherwise the browser shows its own hint there
          const input = e.currentTarget;
          if (input.form?.querySelector(':invalid') === input) {
            button.current?.focus();
            pop.show();
          }
        }}
      />
      <PopoverPanel
        {...pop.panel}
        style={{ ...pop.panel.style, maxHeight: 'none' }}
        role="dialog"
        aria-label={rest['aria-label'] ?? 'Datum wählen'}
      >
        {problem && (
          <Problem role="alert">
            <Icon of={TriangleAlert} size={16} /> {problem}
          </Problem>
        )}
        <Head>
          <Button
            type="button"
            $small
            $variant="quiet"
            aria-label="Voriger Monat"
            disabled={!!min && month <= monthStart(min)}
            onClick={() => setFocus(shiftMonth(focus, -1) < (min ?? '') ? min! : shiftMonth(focus, -1))}
          >
            <Icon of={ChevronLeft} size={18} />
          </Button>
          <strong aria-live="polite">{monthTitle(month)}</strong>
          <Button
            type="button"
            $small
            $variant="quiet"
            aria-label="Nächster Monat"
            onClick={() => setFocus(shiftMonth(focus, 1))}
          >
            <Icon of={ChevronRight} size={18} />
          </Button>
        </Head>
        <Days ref={grid} onKeyDown={onKeyDown}>
          {weekOrder(first).map((d) => (
            <abbr key={d} aria-hidden="true">
              {WEEKDAYS[d]}
            </abbr>
          ))}
          {monthGrid(month, first).map((d) => (
            <Day
              key={d}
              type="button"
              data-date={d}
              tabIndex={d === focus ? 0 : -1}
              disabled={!allowed(d)}
              aria-label={prettyLong(d)}
              aria-pressed={d === value}
              aria-current={d === today() ? 'date' : undefined}
              $outside={monthStart(d) !== month}
              $today={d === today()}
              $selected={d === value}
              onClick={() => pick(d)}
            >
              {toDate(d).getDate()}
            </Day>
          ))}
        </Days>
        {(allowed(today()) || (clearable && value)) && (
          <Foot>
            {clearable && value && (
              <Button type="button" $small $variant="quiet" onClick={clear}>
                Kein Datum
              </Button>
            )}
            {allowed(today()) && (
              <Button type="button" $small $variant="quiet" onClick={() => pick(today())}>
                Heute
              </Button>
            )}
          </Foot>
        )}
      </PopoverPanel>
    </Wrap>
  );
}
