import { styled } from 'next-yak';

export const Kinds = styled.div`
  align-self: flex-start;
`;

export const Attachments = styled.fieldset`
  display: flex;
  flex-direction: column;
  gap: var(--space-2-5);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: var(--card-border);
  border-radius: var(--radius-lg);
  background: var(--paper);
  > legend {
    padding: 0 var(--space-1);
    font-weight: 600;
    font-size: var(--text-sm);
  }
`;

export const Check = styled.label`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-h-small);
  font-size: var(--text-sm);
  font-weight: 500;
  cursor: pointer;
  > input {
    flex: none;
    width: 18px;
    height: 18px;
    accent-color: var(--blue);
  }
  > small {
    color: var(--muted);
    font-weight: 400;
  }
`;

export const Shot = styled.img<{ $off: boolean }>`
  display: block;
  width: 100%;
  max-height: 200px;
  object-fit: contain;
  border: var(--card-border);
  border-radius: var(--radius-md);
  background: var(--sheet);
  opacity: ${({ $off }) => ($off ? 0.4 : 1)};
  transition: opacity var(--dur-fast) var(--ease-out);
`;

export const LogText = styled.pre`
  max-height: 180px;
  overflow: auto;
  margin: 0;
  padding: var(--space-2) var(--space-2-5);
  border: var(--card-border);
  border-radius: var(--radius-md);
  background: var(--sheet);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  word-break: break-all;
`;

export const Details = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0 var(--space-3);
`;
