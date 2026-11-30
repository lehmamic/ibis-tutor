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
  font-size: 1.15rem;
  font-weight: 500;
  .big { font: 800 1.35rem var(--font-display); color: var(--blue); }
`;
export const Choices = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  button { font: 800 1.15rem var(--font-display); padding: 16px; background: var(--paper); color: var(--ink); border: 1.5px solid var(--line); border-radius: var(--radius-md); cursor: pointer; }
`;
export const Feedback = styled.div<{ $ok: boolean }>`
  padding: 12px 14px;
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: ${({ $ok }) => ($ok ? "var(--good-soft)" : "var(--bad-soft)")};
`;
export const Accents = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  button { min-width: 40px; padding: 6px 8px; font-size: 1.05rem; border-radius: var(--radius-sm); border: 1.5px solid var(--line); background: var(--paper); color: var(--ink); cursor: pointer; }
`;

export const ACCENTS = ["é", "è", "ê", "à", "ç", "œ", "ë", "ï", "ô", "ü", "ä", "ö", "'"];
