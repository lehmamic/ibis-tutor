import { styled } from 'next-yak';

export const Terms = styled.dl`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  line-height: 1.6;
  div {
    display: grid;
    grid-template-columns: minmax(8rem, 12rem) 1fr;
    gap: var(--space-4);
    scroll-margin-top: var(--space-6);
  }
  dt {
    font-weight: 700;
  }
  dd {
    margin: 0;
  }
`;

export const Letter = styled.h2`
  font: 800 var(--text-lg) var(--font-display);
  border-bottom: 1px solid var(--line);
  padding-bottom: var(--space-1);
  margin-top: var(--space-3);
`;
