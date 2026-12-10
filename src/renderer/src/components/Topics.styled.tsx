// Topics.styled.tsx – Topic chips: on goal cards (links to the topic page) and in the goal form (to choose).
import { css, styled } from 'next-yak';

export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
`;

const chip = css`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-sm);
  font-weight: 600;
  padding: var(--space-1) var(--space-2-5);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  color: var(--ink);
  background: transparent;
  text-decoration: none;
  white-space: nowrap;
`;

export const ChipLink = styled.a`
  ${chip}
  &:hover {
    border-color: var(--blue);
  }
`;

// «Mathe › Dezimalzahlen» in a step's meta line; the topic links to its page.
export const TopicPath = styled.span`
  > a {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: var(--line);
    text-underline-offset: 2px;
  }
  > a:hover {
    color: var(--blue);
  }
`;

export const PickerLabel = styled.p`
  margin: 0 0 var(--space-1-5);
  color: var(--muted);
  font-size: var(--text-sm);
`;

// The goal form's topic field: the chosen topics as chips inside a field, and the place to type after them.
export const TopicField = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1-5);
  min-height: var(--topic-field-min-h);
  padding: var(--space-1-5) var(--space-2);
  background: var(--input-bg);
  border: var(--input-border);
  border-radius: var(--radius-md);
  cursor: text;
  transition:
    border-color var(--dur-fast) var(--ease-out),
    box-shadow var(--dur-fast) var(--ease-out);
  &:hover {
    border-color: var(--blue);
  }
  &:focus-within {
    border-color: var(--blue);
  }
  &:has(input:focus-visible) {
    box-shadow: var(--ring);
  }
`;

// A chosen topic: filled, with a button to take it out again. A new one (made on saving) has a dashed edge.
export const PickedChip = styled.span<{ $new?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  height: var(--topic-chip-h);
  padding-left: var(--space-2-5);
  border-radius: var(--radius-full);
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
  color: var(--blue);
  background: var(--blue-soft);
  border: 1px ${({ $new }) => ($new ? 'dashed' : 'solid')} var(--blue);
  > small {
    font-size: var(--text-xs);
    font-weight: 600;
    opacity: 0.8;
  }
  > button {
    display: inline-grid;
    place-items: center;
    width: var(--topic-chip-h);
    height: 100%;
    margin-left: calc(-1 * var(--space-0-5));
    padding: 0;
    border: none;
    border-radius: var(--radius-full);
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease-out);
  }
  > button:hover {
    background: color-mix(in srgb, var(--blue) 14%, transparent);
  }
`;

// A topic of the subject that is not chosen yet: one click adds it.
export const SuggestChip = styled.button`
  ${chip}
  cursor: pointer;
  font-family: inherit;
  color: var(--muted);
  border-style: dashed;
  transition:
    color var(--dur-fast) var(--ease-out),
    border-color var(--dur-fast) var(--ease-out),
    background var(--dur-fast) var(--ease-out);
  &:hover {
    color: var(--blue);
    border-color: var(--blue);
    border-style: solid;
    background: var(--blue-soft);
  }
  &:disabled {
    cursor: default;
    opacity: 0.5;
  }
  &:disabled:hover {
    color: var(--muted);
    border-color: var(--line);
    border-style: dashed;
    background: transparent;
  }
`;

export const PickerHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-1-5);
  > p {
    margin: 0;
  }
`;
