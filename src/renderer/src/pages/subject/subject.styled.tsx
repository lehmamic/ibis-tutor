import { styled } from 'next-yak';

export const Terms = styled.dl`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
`;

export const Term = styled.div`
  dt {
    font: 700 var(--text-md) var(--font-display);
  }
  dd {
    margin: var(--space-0-5) 0 0;
    color: var(--muted);
  }
`;
