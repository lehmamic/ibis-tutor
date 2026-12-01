// StepCard.styled.tsx – How a step of the plan looks: one compact row.
//
//   [tile]  title                                  [start buttons] [✓] [⋯]
//           Mathe · Üben · 15 Min. · Di, 1. Dez
//           Schritte · Zahlen ordnen · …  ⌄        (opens the full list)
//
// The card measures its own width (container query): when it is narrow, the buttons move into
// a second row below the text instead of squeezing it.
import { styled } from "next-yak";

export const Card = styled.article<{ $color: string; $done: boolean; $focus?: boolean }>`
  container-type: inline-size;
  position: relative;
  border-radius: var(--step-radius);
  background: var(--sheet);
  border: 1px solid ${({ $focus }) => ($focus ? "var(--orange)" : "var(--line)")};
  box-shadow: ${({ $focus }) => ($focus ? "0 0 0 3px var(--orange-soft), var(--shadow-1)" : "var(--shadow-1)")};
  opacity: ${({ $done }) => ($done ? 0.72 : 1)};
  overflow: hidden;
  transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  &:hover { border-color: color-mix(in srgb, ${({ $color }) => $color} 45%, var(--line)); box-shadow: var(--card-shadow); }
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

export const Layout = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas: "tile main" "side side";
  gap: var(--space-2-5) var(--space-3);
  align-items: start;
  padding: var(--step-pad);
  @container (min-width: 600px) {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: "tile main side";
  }
`;

// The kind of step as an icon on a tile in the subject's colour.
export const Tile = styled.span<{ $color: string }>`
  grid-area: tile;
  display: grid;
  place-items: center;
  width: var(--tile-size);
  height: var(--tile-size);
  border-radius: var(--radius-md);
  color: ${({ $color }) => $color};
  background: color-mix(in srgb, ${({ $color }) => $color} 14%, var(--sheet));
  border: 1px solid color-mix(in srgb, ${({ $color }) => $color} 28%, transparent);
`;

export const Main = styled.div`
  grid-area: main;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  h3 { font-size: var(--text-md); font-weight: 700; line-height: 1.3; }
`;

// One line of facts, each with its own little icon. It wraps between the facts, never inside one.
export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  color: var(--muted);
  font-size: var(--text-sm);
  > span { display: inline-flex; align-items: center; gap: var(--space-1); white-space: nowrap; }
  > span[data-late="true"] { color: var(--orange); font-weight: 600; }
`;

// What the step practises, folded into one line. A click opens the full list.
export const FocusToggle = styled.button`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  max-width: 100%;
  width: fit-content;
  margin-top: var(--space-0-5);
  padding: var(--space-0-5) var(--space-2);
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--sheet-raised);
  color: var(--ink);
  font: 400 var(--text-sm) var(--font-body);
  text-align: left;
  > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  > svg { color: var(--muted); transition: transform var(--dur-fast) var(--ease-out); }
  &[aria-expanded="true"] { color: var(--muted); font-weight: 600; }
  &[aria-expanded="true"] > svg { transform: rotate(180deg); }
  &:hover { background: var(--blue-soft); }
`;

export const FocusList = styled.ul<{ $color: string }>`
  list-style: none;
  margin: 0;
  padding: 0 var(--space-2);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  font-size: var(--text-sm);
  line-height: 1.4;
  li { display: grid; grid-template-columns: var(--dot-size) 1fr; gap: var(--space-1-5); align-items: baseline; }
  li::before {
    content: "";
    width: var(--step-bullet);
    height: var(--step-bullet);
    border-radius: var(--radius-full);
    background: ${({ $color }) => $color};
    transform: translateY(-2px);
  }
`;

// The buttons on the right (or in a row below the text when the card is narrow).
export const Side = styled.div`
  grid-area: side;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  align-self: center;
  > label { display: inline-flex; }
  @container (max-width: 599.98px) {
    justify-content: flex-start;
    padding-left: calc(var(--tile-size) + var(--space-3));
    > div:last-child { margin-left: auto; }
  }
`;

// The round tick and the … menu always stay together.
export const Round = styled.div`
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-2);
  &:empty { display: none; }
`;

// The round tick: «erledigt».
export const Done = styled.button`
  display: grid;
  place-items: center;
  flex: none;
  width: var(--control-h);
  height: var(--control-h);
  border-radius: var(--radius-full);
  border: 2px solid var(--line-strong);
  background: var(--sheet);
  color: var(--line-strong);
  transition: border-color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
  &:hover { border-color: var(--good); color: var(--good); background: var(--good-soft); }
  &:active { transform: scale(0.92); }
  &[aria-pressed="true"] { border-color: var(--good); background: var(--good); color: var(--on-blue); }
`;

export const Move = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-1);
`;
