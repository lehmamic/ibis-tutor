// Topics.styled.tsx – Topic chips: on goal cards (links to the topic page) and in the goal form (to choose).
import { css, styled } from "next-yak";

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
  &:hover { border-color: var(--blue); }
`;

export const ChipToggle = styled.button`
  ${chip}
  cursor: pointer;
  font-family: inherit;
  &[aria-pressed="true"] { border-color: var(--blue); background: var(--blue-soft); color: var(--blue); }
  &:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
  &:disabled { cursor: default; color: var(--muted); }
`;

// «Mathe › Dezimalzahlen» in a step's meta line; the topic links to its page.
export const TopicPath = styled.span`
  > a { color: inherit; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 2px; }
  > a:hover { color: var(--blue); }
`;

export const PickerLabel = styled.p`
  margin: 0 0 var(--space-1-5);
  color: var(--muted);
  font-size: var(--text-sm);
`;
