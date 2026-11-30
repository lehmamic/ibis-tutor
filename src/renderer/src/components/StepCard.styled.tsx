// StepCard.styled.tsx – How a step of the plan looks: a big friendly card with what to do and a start button.
import { styled } from "next-yak";

export const Card = styled.article<{ $color: string; $done: boolean; $focus?: boolean }>`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-xl);
  background: var(--sheet);
  border: 2px solid ${({ $focus }) => ($focus ? "var(--orange)" : "var(--line)")};
  border-left: 6px solid ${({ $color }) => $color};
  box-shadow: var(--shadow-card);
  opacity: ${({ $done }) => ($done ? 0.7 : 1)};
  transition: border-color 0.2s ease, opacity 0.2s ease;
  h3 { font-size: 1.1rem; }
  &[data-done="true"] h3 { text-decoration: line-through; text-decoration-thickness: 2px; }
`;

export const Icon = styled.span`
  display: grid;
  place-items: center;
  width: var(--hit);
  height: var(--hit);
  border-radius: var(--radius-md);
  background: var(--paper);
  border: 1.5px solid var(--line);
  font-size: 1.35rem;
`;

export const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
`;

export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  color: var(--muted);
  font-size: 0.85rem;
`;

export const Chip = styled.span`
  padding: 2px 10px;
  border-radius: var(--radius-full);
  background: var(--blue-soft);
  color: var(--ink);
  font-size: 0.8rem;
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  button, label > span { min-height: var(--hit); }
`;

export const Tick = styled.label`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--hit);
  padding: 0 var(--space-2);
  color: var(--muted);
  font-size: 0.9rem;
  input { width: 22px; height: 22px; accent-color: var(--good); }
`;
