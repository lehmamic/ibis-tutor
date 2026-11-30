// practice.styled.tsx – Looks of a practice round, used by Practice.tsx and Tutor.tsx.
import { styled } from "next-yak";

export const Progress = styled.div`
  display: flex;
  gap: 4px;
  i { flex: 1; height: 6px; border-radius: 3px; background: var(--line); }
  i[data-state="ok"] { background: var(--good); }
  i[data-state="no"] { background: var(--bad); }
  i[data-state="now"] { background: var(--blue); }
`;
export const QuestionText = styled.p`
  font-size: var(--text-lg);
  font-weight: 500;
  .big { font: 800 var(--text-xl) var(--font-display); color: var(--blue); }
`;
export const Choices = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(var(--choice-min), 1fr));
  gap: var(--space-2-5);
  button { font: 800 var(--text-lg) var(--font-display); padding: var(--space-4); background: var(--paper); color: var(--ink); border: 1.5px solid var(--line); border-radius: var(--radius-md); cursor: pointer; }
`;
export const Feedback = styled.div<{ $ok: boolean }>`
  padding: var(--space-3) var(--space-3-5);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: ${({ $ok }) => ($ok ? "var(--good-soft)" : "var(--bad-soft)")};
`;
export const Accents = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
  button { min-width: var(--control-h); padding: var(--space-1-5) 8px; font-size: var(--text-lg); border-radius: var(--radius-sm); border: 1.5px solid var(--line); background: var(--paper); color: var(--ink); cursor: pointer; }
`;

export const ACCENTS = ["é", "è", "ê", "à", "ç", "œ", "ë", "ï", "ô", "ü", "ä", "ö", "'"];
