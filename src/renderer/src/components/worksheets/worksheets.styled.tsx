import { css, styled } from 'next-yak';

import { SHEET_STEP_LABELS } from '../../theme/breakpoints.ts';

export const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
`;

export const Chip = styled.button`
  font: 600 var(--text-sm) var(--font-body);
  min-height: var(--control-h-small);
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out);
  &[aria-pressed='true'] {
    background: var(--blue-soft);
    border-color: var(--blue);
    color: var(--blue);
  }
`;

export const GroupTitle = styled.h3`
  font-size: var(--text-sm);
  color: var(--muted);
  font-weight: 600;
  margin-top: var(--space-2);
`;

export const Cards = styled.div`
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(min(var(--sheet-card-min), 100%), 1fr));
`;

export const Card = styled.article`
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--sheet-raised);
  min-width: 0;
  &:target,
  &[data-focused='true'] {
    border-color: var(--blue);
    box-shadow: 0 0 0 var(--sheet-step-line) var(--blue-soft);
  }
`;

export const CardHead = styled.div`
  display: flex;
  gap: var(--space-2-5);
  align-items: flex-start;
  > svg {
    flex: none;
    color: var(--muted);
    margin-top: var(--space-0-5);
  }
  > div {
    flex: 1;
    min-width: 0;
  }
  b {
    display: block;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
`;

export const Code = styled.span`
  font: 700 var(--text-xs) var(--font-mono);
  letter-spacing: 0.12em;
  padding: var(--space-0-5) var(--space-1-5);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  color: var(--ink);
`;

export const Stepper = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-xs);
    color: var(--muted);
    text-align: center;
    position: relative;
  }
  li::before {
    content: '';
    position: absolute;
    top: calc(var(--sheet-step-dot) / 2 - var(--sheet-step-line) / 2);
    right: 50%;
    width: 100%;
    height: var(--sheet-step-line);
    background: var(--line);
    z-index: 0;
  }
  li:first-child::before {
    display: none;
  }
  li > i {
    width: var(--sheet-step-dot);
    height: var(--sheet-step-dot);
    border-radius: 50%;
    background: var(--line);
    position: relative;
    z-index: 1;
  }
  li[data-state='done'] > i {
    background: var(--good);
  }
  li[data-state='done']::before,
  li[data-state='current']::before {
    background: var(--good);
  }
  li[data-state='current'] {
    color: var(--ink);
    font-weight: 600;
  }
  li[data-state='current'] > i {
    background: var(--blue);
    box-shadow: 0 0 0 var(--sheet-step-line) var(--blue-soft);
  }
  li:last-child[data-state='current'] > i {
    background: var(--good);
    box-shadow: 0 0 0 var(--sheet-step-line) var(--good-soft);
  }
  li > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  @container (width < ${SHEET_STEP_LABELS}px) {
    li:not([data-state='current']) > span {
      position: absolute;
      width: 0;
      height: 0;
      overflow: hidden;
    }
    li[data-state='current'] > span {
      white-space: nowrap;
    }
    li:first-child[data-state='current'] {
      align-items: flex-start;
    }
    li:last-child[data-state='current'] {
      align-items: flex-end;
    }
  }
`;

export const Actions = styled.div`
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
`;

export const Drop = styled.label<{ $over: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-5) var(--space-4);
  border: var(--sheet-drop-border) dashed var(--line-strong);
  border-radius: var(--radius-lg);
  color: var(--muted);
  text-align: center;
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease-out);
  ${({ $over }) =>
    $over &&
    css`
      background: var(--blue-soft);
      border-color: var(--blue);
      color: var(--blue);
    `}
  &:focus-within {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }
`;

export const Pages = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
  }
  li > span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Summary = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--blue-soft);
  strong {
    font: 700 var(--text-xl) var(--font-display);
  }
`;

export const Items = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  max-width: var(--sheet-result-max);
  li {
    display: flex;
    gap: var(--space-3);
    padding: var(--space-3) 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  li > div {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
`;

const TONES = {
  right: 'var(--good)',
  wrong: 'var(--bad)',
  unsure: 'var(--orange)',
  missing: 'var(--orange)',
} as const;

export const Badge = styled.span<{ $state: keyof typeof TONES }>`
  flex: none;
  display: grid;
  place-items: center;
  width: var(--sheet-badge);
  height: var(--sheet-badge);
  border-radius: 50%;
  font: 700 var(--text-sm) var(--font-body);
  color: var(--on-blue);
  background: ${({ $state }) => TONES[$state]};
`;

export const Verdict = styled.span<{ $state: keyof typeof TONES }>`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-sm);
  font-weight: 600;
  color: ${({ $state }) => TONES[$state]};
`;

export const Photos = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  button {
    width: var(--sheet-photo-w);
    aspect-ratio: var(--sheet-photo-ratio);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--sheet-raised);
    color: var(--muted);
    padding: 0;
    overflow: hidden;
    cursor: pointer;
    display: grid;
    place-items: center;
    font: 500 var(--text-xs) var(--font-body);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export const DangerButton = styled.button`
  font: 600 0.95rem var(--font-body);
  min-height: var(--control-h);
  padding: var(--btn-pad);
  border-radius: var(--btn-radius);
  border: 1px solid var(--bad);
  background: var(--bad);
  color: var(--on-blue);
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export const PickerInput = styled.input`
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
`;

export const PickerLabel = styled.label`
  position: relative;
  align-self: flex-start;
  border-radius: var(--btn-radius);
  &:focus-within {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }
`;

export const SummaryLines = styled.dl`
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0;
  }
`;

export const Reasons = styled.fieldset`
  border: 0;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  legend {
    padding: 0;
    margin-bottom: var(--space-2);
    font-weight: 600;
  }
`;

export const Reason = styled.label`
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
  min-height: var(--control-h);
  padding: 0 var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--sheet-raised);
  cursor: pointer;
  &:has(input:checked) {
    border-color: var(--blue);
    background: var(--blue-soft);
  }
  input {
    flex: none;
    width: auto;
    margin: 0;
    accent-color: var(--blue);
  }
`;

export const FeedbackEntries = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    gap: var(--space-3);
    justify-content: space-between;
    padding: var(--space-3) 0;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  li > div:first-child {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;
