// practice.styled.tsx – Looks of a practice round, used by Practice.tsx and Tutor.tsx.
import { keyframes, styled } from "next-yak";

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

// ---------- Ibis right next to the task ----------
// One speech bubble above the task: Ibis' latest message. A new message replaces the old one.
const popIn = keyframes`
  from { opacity: 0; transform: translateY(4px) scale(0.98); }
  to { opacity: 1; transform: none; }
`;
const hop = keyframes`
  0%, 60%, 100% { transform: translateY(0); opacity: 0.45; }
  30% { transform: translateY(-4px); opacity: 1; }
`;

export const CoachRow = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-3);
  align-items: end;
  min-height: var(--coach-min); /* keeps its place while Ibis thinks, so the task does not jump */
`;

export const CoachBubble = styled.div`
  position: relative;
  justify-self: start;
  max-width: 62ch;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg) var(--radius-lg) var(--radius-lg) 4px;
  background: var(--sheet);
  border: 1px solid color-mix(in srgb, var(--blue) 35%, var(--line));
  box-shadow: var(--shadow-2);
  font-size: var(--text-md);
  line-height: 1.5;
  animation: ${popIn} var(--dur) var(--ease-out);
  small { display: block; color: var(--muted); font-size: var(--text-xs); margin-bottom: var(--space-1); }
`;

export const CoachDots = styled.span`
  display: inline-flex;
  gap: 5px;
  padding: var(--space-1) 0;
  i { width: 8px; height: 8px; border-radius: 50%; background: var(--blue); animation: ${hop} 1.1s ease-in-out infinite; }
  i:nth-child(2) { animation-delay: 0.15s; }
  i:nth-child(3) { animation-delay: 0.3s; }
`;

// Ask Ibis something about the task, right under it.
export const AskRow = styled.form`
  display: flex;
  gap: var(--space-2);
  input { flex: 1; min-width: 0; border-radius: var(--radius-full); padding-left: var(--space-4); }
  button { border-radius: var(--radius-full); }
`;
