import { styled } from 'next-yak';

export const Lines = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-1) var(--space-2-5);
  margin: var(--space-1-5) 0 0;
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-weight: 600;
    white-space: pre-wrap;
  }
  mark {
    background: var(--diff-mark-bg);
    color: var(--diff-mark-ink);
    padding: 0 var(--space-0-5);
    border-radius: var(--radius-sm);
    text-decoration: underline wavy var(--diff-mark-line);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }
`;
