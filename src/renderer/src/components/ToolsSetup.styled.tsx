import { styled } from 'next-yak';

import { Field } from './ui.styled.tsx';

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

export const CodeField = styled(Field)`
  flex: 1;
`;

export const UnlockForm = styled.form`
  flex: 1;
`;

export const Choices = styled.fieldset`
  display: flex;
  flex-direction: column;
  gap: var(--space-2-5);
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
  legend {
    padding: 0;
    margin-bottom: var(--space-2-5);
    font: 700 1rem var(--font-display);
  }
`;
