import { styled } from 'next-yak';

export const Card = styled.section`
  /* Why: pushes itself and the profile area below it to the bottom (see ProfileArea) */
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  border: 1px solid color-mix(in srgb, var(--blue) 30%, transparent);
  background: var(--blue-soft);
  font-size: var(--text-sm);
  b {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--blue);
  }
  small {
    color: var(--muted);
  }
`;
