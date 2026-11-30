// StepCard.styled.tsx – How a step of the plan looks: a big friendly card with what to do and a start button.
import { styled } from "next-yak";

export const Card = styled.article<{ $color: string; $done: boolean; $focus?: boolean }>`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-5);
  border-radius: var(--card-radius);
  background: var(--sheet);
  border: 1px solid ${({ $focus }) => ($focus ? "var(--orange)" : "var(--line)")};
  box-shadow: ${({ $focus }) => ($focus ? "0 0 0 3px var(--orange-soft), var(--card-shadow)" : "var(--card-shadow)")};
  opacity: ${({ $done }) => ($done ? 0.7 : 1)};
  transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out);
  &:hover { transform: translateY(-1px); }
  h3 { font-size: var(--text-lg); }
  &[data-done="true"] h3 { text-decoration: line-through; text-decoration-thickness: 2px; }
`;

// The kind of step as an icon on a tile in the subject's colour.
export const Tile = styled.span<{ $color: string }>`
  display: grid;
  place-items: center;
  width: var(--tile-size);
  height: var(--tile-size);
  border-radius: var(--radius-md);
  color: ${({ $color }) => $color};
  background: color-mix(in srgb, ${({ $color }) => $color} 14%, var(--sheet));
  border: 1px solid color-mix(in srgb, ${({ $color }) => $color} 28%, transparent);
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
  font-size: var(--text-sm);
  span { display: inline-flex; align-items: center; gap: 4px; }
`;

export const Chip = styled.span`
  padding: 3px var(--space-2-5);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet-raised);
  color: var(--ink);
  font-size: var(--text-sm);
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
  font-size: var(--text-sm);
  input { width: var(--check-size); height: var(--check-size); accent-color: var(--good); }
`;
