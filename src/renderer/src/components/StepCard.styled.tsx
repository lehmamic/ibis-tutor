// StepCard.styled.tsx – How a step of the plan looks: a friendly card with what to do and a start button.
//
// The card has three parts:
//   head     the icon tile, the title and one line of facts (subject · kind · minutes · date)
//   focus    what this step practises, as a short list
//   actions  the start buttons in an even grid, then a thin footer with «erledigt», «Überspringen», «Verschieben»
// The buttons fill the width evenly, so the card looks tidy in a narrow column and in a wide one.
import { styled } from "next-yak";

export const Card = styled.article<{ $color: string; $done: boolean; $focus?: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--step-pad);
  border-radius: var(--card-radius);
  background:
    radial-gradient(90% 60% at 100% 0%, color-mix(in srgb, ${({ $color }) => $color} 7%, transparent), transparent 70%),
    var(--sheet);
  border: 1px solid ${({ $focus }) => ($focus ? "var(--orange)" : "var(--line)")};
  box-shadow: ${({ $focus }) => ($focus ? "0 0 0 3px var(--orange-soft), var(--card-shadow)" : "var(--card-shadow)")};
  opacity: ${({ $done }) => ($done ? 0.72 : 1)};
  overflow: hidden;
  transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), transform var(--dur) var(--ease-out);
  &:hover { transform: translateY(-1px); }
  /* a thin bar in the subject's colour on the left */
  &::before {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--step-accent);
    background: ${({ $color }) => $color};
  }
  &[data-done="true"] h3 { text-decoration: line-through; text-decoration-thickness: 2px; }
`;

export const Head = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-3);
  align-items: start;
  h3 { font-size: var(--text-lg); line-height: 1.25; }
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

export const Title = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
`;

// One line of facts, each with its own little icon. It wraps between the facts, never inside one.
export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: var(--space-3);
  row-gap: var(--space-1);
  color: var(--muted);
  font-size: var(--text-sm);
  > span { display: inline-flex; align-items: center; gap: var(--space-1); white-space: nowrap; }
  > span[data-late="true"] { color: var(--orange); font-weight: 600; }
`;

// What the step practises: a calm list, not pills (long sentences look messy in pills).
export const FocusList = styled.ul<{ $color: string }>`
  list-style: none;
  margin: 0;
  padding: var(--space-2-5) var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  border-radius: var(--radius-md);
  background: var(--sheet-raised);
  border: 1px solid var(--line);
  font-size: var(--text-sm);
  line-height: 1.4;
  li { display: grid; grid-template-columns: var(--dot-size) 1fr; gap: var(--space-2); align-items: baseline; }
  li::before {
    content: "";
    width: var(--step-bullet);
    height: var(--step-bullet);
    border-radius: var(--radius-full);
    background: ${({ $color }) => $color};
    transform: translateY(-2px);
  }
`;

// The start buttons: an even grid, so two or three buttons have the same width.
export const Actions = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(var(--step-action-min), 1fr));
  gap: var(--space-2);
  > button, > label > span { width: 100%; min-height: var(--hit); }
  > label > span { font-size: 0.95rem; padding: var(--btn-pad); }
  > p { grid-column: 1 / -1; }
`;

// The thin footer: tick it off on the left, skip or move it on the right.
export const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-top: var(--space-2-5);
  border-top: 1px dashed var(--line);
`;

export const Tools = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
  label { display: inline-flex; align-items: center; gap: var(--space-1-5); }
`;

// «erledigt»: a checkbox in a soft pill that turns green when you point at it.
export const Tick = styled.label`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-h-small);
  padding: 0 var(--space-3) 0 var(--space-2);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
  &:hover { border-color: var(--good); background: var(--good-soft); color: var(--good); }
  input { width: var(--check-size); height: var(--check-size); margin: 0; accent-color: var(--good); cursor: pointer; }
`;
