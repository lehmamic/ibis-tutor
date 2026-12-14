import { styled } from 'next-yak';

export const ReviewList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-sm);
  > li {
    padding-left: var(--space-3);
    border-left: 2px solid var(--line);
    overflow-wrap: anywhere;
  }
  > li[data-unsure='true'] {
    border-left-color: var(--orange);
  }
  small {
    display: block;
    color: var(--muted);
    font-size: var(--text-xs);
  }
`;
