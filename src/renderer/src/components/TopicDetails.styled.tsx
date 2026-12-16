import { styled } from 'next-yak';

export const ItemRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-2) 0;
  & + & {
    border-top: var(--card-border);
  }
  > span {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
`;

export const AnswerList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-sm);
  color: var(--muted);
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1-5);
  }
`;
