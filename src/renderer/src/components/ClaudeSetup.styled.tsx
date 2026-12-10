// ClaudeSetup.styled.tsx – Styles of ClaudeSetup.tsx: the program's output and the command to copy.
import { styled } from 'next-yak';

import { Field } from './ui.styled.tsx';

// What the installer or the login command wrote (the end of it)
export const Output = styled.pre`
  margin: 0;
  max-height: 160px;
  overflow: auto;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--input-bg);
  border: 1px solid var(--line);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

// The command for the Terminal, with a copy button next to it
export const Command = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  code {
    flex: 1;
    min-width: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    border: 1px solid var(--line);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
`;

// «Bereit» with a green tick
export const Ready = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-weight: 500;
  overflow-wrap: anywhere;
  .icon {
    color: var(--good);
    flex: none;
  }
`;

// The field for the login code takes the room next to its button
export const CodeField = styled(Field)`
  flex: 1;
`;

// The parents' password form fills the notice
export const UnlockForm = styled.form`
  flex: 1;
`;
