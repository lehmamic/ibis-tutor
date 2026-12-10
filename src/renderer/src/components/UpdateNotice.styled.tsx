// UpdateNotice.styled.tsx – How the update notice in the sidebar looks. (What it does is in UpdateNotice.tsx.)
import { styled } from 'next-yak';

// Sits at the bottom of the sidebar, right above the profile button.
export const Card = styled.section`
  margin-top: auto; /* the profile area right below it then needs no push (see ProfileArea) */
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
