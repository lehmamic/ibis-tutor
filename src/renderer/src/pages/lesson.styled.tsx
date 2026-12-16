import { styled } from 'next-yak';

export const Course = styled.article`
  max-width: 68ch;
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
`;

export const Head = styled.header`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  h1 {
    font: 800 var(--text-xl) var(--font-display);
  }
`;

export const Goal = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-1-5) var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--blue-soft);
  dt {
    font-weight: 700;
  }
`;

export const Block = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  line-height: 1.6;
  scroll-margin-top: var(--space-6);
`;

export const RuleBox = styled(Block)`
  padding: var(--space-4);
  border-left: 4px solid var(--orange);
  border-radius: var(--radius-sm);
  background: var(--orange-soft);
  font-weight: 600;
`;

export const Example = styled(Block)`
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  ol {
    margin: 0;
    padding-left: var(--space-5);
  }
`;

export const QuestionBox = styled(Block)`
  padding: var(--space-4);
  border: 2px solid var(--blue);
  border-radius: var(--radius-lg);
  background: var(--paper);
  &[data-solved='true'] {
    border-color: var(--good);
  }
`;

export const Source = styled.p`
  font-size: var(--text-xs);
  color: var(--muted);
`;

export const Locked = styled.p`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--muted);
`;
