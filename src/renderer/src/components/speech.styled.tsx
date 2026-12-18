import { styled } from 'next-yak';

export const SpeakSpot = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  vertical-align: middle;
  margin-inline: var(--space-1-5);
`;

export const RoundButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: var(--hit);
  height: var(--hit);
  padding: 0;
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--blue);
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease-out);
  &:hover {
    background: var(--blue-soft);
  }
  &[data-speaking='true'] {
    background: var(--blue);
    color: var(--on-blue);
  }
  &[data-missing='true'] {
    color: var(--muted);
  }
`;

export const SpeakNote = styled.small`
  color: var(--muted);
  font: 400 var(--text-sm) var(--font-body);
`;

export const ChoiceCell = styled.span`
  display: flex;
  align-items: stretch;
  gap: var(--space-1-5);
  > button:first-child {
    flex: 1;
    min-width: 0;
  }
`;

export const ListenBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: var(--blue-soft);
  h3 {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
`;

export const Transcript = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
  }
  b {
    margin-right: var(--space-1-5);
  }
`;

export const KeyBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
`;

export const KeyBoard = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: var(--sheet-raised);
`;

export const KeyRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-1-5);
`;

export const Key = styled.button<{ $wide?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: ${({ $wide }) => ($wide ? '1 1 auto' : 'none')};
  max-width: ${({ $wide }) => ($wide ? 'var(--key-space-max)' : 'none')};
  min-width: var(--hit);
  height: var(--hit);
  padding: 0 var(--space-2);
  font-size: var(--text-lg);
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
  &:hover {
    border-color: var(--line-strong);
    background: var(--sheet);
  }
  &[aria-pressed='true'] {
    background: var(--blue);
    color: var(--on-blue);
  }
`;

export const FieldLine = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  > input {
    flex: 1;
    min-width: var(--answer-min);
    width: auto;
  }
`;

export const Facts = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--space-1) var(--space-3);
  margin: 0;
  font-size: var(--text-sm);
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
`;
