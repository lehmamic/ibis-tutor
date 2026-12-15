import { styled } from 'next-yak';

export const RewardLines = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
  li {
    display: flex;
    justify-content: space-between;
    gap: 16px;
  }
  b {
    color: var(--orange);
    white-space: nowrap;
  }
`;

export const DifficultyDots = styled.span`
  display: inline-flex;
  gap: 3px;
  i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--line);
  }
  i[data-on='true'] {
    background: var(--orange);
  }
`;
