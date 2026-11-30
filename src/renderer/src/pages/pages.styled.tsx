// pages.styled.tsx – How the pages look (lists, the week, stats …). The pages themselves are in the other files here.
import { styled } from "next-yak";

export const Hello = styled.div`
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 18px;
  align-items: center;
`;

export const Stats = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
`;

export const Stat = styled.div`
  background: var(--sheet-raised);
  border: var(--card-border);
  border-radius: var(--radius-lg);
  padding: 10px 14px;
  text-align: center;
  min-width: 96px;
  b { font: 800 1.35rem var(--font-display); display: inline-flex; align-items: center; gap: 6px; line-height: 1.1; }
  b svg { color: var(--orange); }
  span { display: block; font-size: var(--text-xs); color: var(--muted); }
`;

// One line in a list (a to-do, an appointment …), with a dashed line between lines
export const ListRow = styled.div<{ $columns?: string }>`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns || "26px 1fr auto"};
  gap: 10px;
  align-items: center;
  padding: 10px 0;
  & + & { border-top: 1px solid var(--line); }
  input[type="checkbox"] { width: 20px; height: 20px; accent-color: var(--good); }
  &[data-done="true"] h3 { text-decoration: line-through; color: var(--muted); }
`;

export const DateBadge = styled.div`
  text-align: center;
  border-right: 1.5px dashed var(--line);
  padding-right: 8px;
  line-height: 1.05;
  b { font: 800 1.35rem var(--font-display); display: block; }
  span { font-size: 0.7rem; color: var(--muted); }
`;

export const Week = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
`;

export const WeekHead = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  text-align: center;
  font: 700 0.8rem var(--font-body);
  color: var(--muted);
`;

export const Day = styled.div<{ $today?: boolean; $free?: boolean; $past?: boolean }>`
  opacity: ${({ $past }) => ($past ? 0.5 : 1)};
  background: ${({ $free }) => ($free ? "repeating-linear-gradient(135deg, var(--sheet-raised), var(--sheet-raised) 8px, var(--paper) 8px, var(--paper) 16px)" : "var(--sheet-raised)")};
  border: 1px solid ${({ $today }) => ($today ? "var(--blue)" : "var(--line)")};
  box-shadow: ${({ $today }) => ($today ? "0 0 0 3px var(--blue-soft)" : "none")};
  border-radius: var(--radius-lg);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 118px;
  min-width: 0;
  h3 { font-size: 0.9rem; }
`;

export const Slot = styled.button<{ $color: string; $exam?: boolean }>`
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  border-radius: var(--radius-sm);
  padding: 6px 8px;
  font-size: 0.78rem;
  line-height: 1.3;
  border-left: 3px solid ${({ $color }) => $color};
  background: ${({ $exam, $color }) => ($exam ? "var(--orange-soft)" : `color-mix(in srgb, ${$color} 10%, var(--sheet))`)};
  transition: transform var(--dur-fast) var(--ease-out);
  &:hover { transform: translateY(-1px); }
  svg { vertical-align: -2px; }
  b {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-weight: 600;
    hyphens: auto;          /* German words are split at syllables, not anywhere */
    overflow-wrap: break-word;
  }
  &[data-done="true"] b { text-decoration: line-through; }
  &:focus-visible { outline: 3px solid var(--orange); outline-offset: 2px; }
`;

// The little bars "minutes per day" on the overview
export const LoadChart = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 8px;
  align-items: end;
  height: 130px;
`;

export const LoadColumn = styled.div<{ $today?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  height: 100%;
  small { font-size: 0.72rem; color: ${({ $today }) => ($today ? "var(--orange)" : "var(--muted)")}; font-weight: ${({ $today }) => ($today ? 700 : 400)}; }
`;

export const LoadStack = styled.div`
  width: 100%;
  max-width: 38px;
  display: flex;
  flex-direction: column-reverse;
  border-radius: 6px;
  overflow: hidden;
  i { display: block; }
`;

export const SubjectCard = styled.button`
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
  background: var(--sheet);
  border: var(--card-border);
  border-radius: var(--card-radius);
  box-shadow: var(--card-shadow);
  padding: var(--space-5);
  transition: transform var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  h3 { display: flex; align-items: center; gap: 8px; }
  h3 svg { color: var(--blue); }
  &:hover:not(:disabled) { border-color: var(--blue); transform: translateY(-2px); }
  &:disabled { opacity: 0.5; cursor: default; }
`;

export const LevelBoxes = styled.span`
  display: inline-flex;
  gap: 3px;
  i { width: 9px; height: 9px; border-radius: 2px; background: var(--line); }
  i[data-on="true"] { background: var(--orange); }
`;

export const DropZone = styled.label<{ $over?: boolean }>`
  border: 2px dashed ${({ $over }) => ($over ? "var(--blue)" : "var(--slate-300)")};
  background: ${({ $over }) => ($over ? "var(--blue-soft)" : "var(--sheet-raised)")};
  border-radius: var(--card-radius);
  color: var(--muted);
  > svg { color: var(--blue); }
  padding: 26px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  cursor: pointer;
`;

// A learning goal: title, date and how far you are.
export const GoalCardBox = styled.article<{ $color: string }>`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-6);
  border-radius: var(--card-radius);
  background:
    radial-gradient(120% 80% at 100% 0%, color-mix(in srgb, ${({ $color }) => $color} 12%, transparent), transparent 60%),
    var(--sheet);
  border: var(--card-border);
  box-shadow: var(--card-shadow);
  h2 svg { color: ${({ $color }) => $color}; }
  min-width: 0;
`;

// Steps one under the other, with a line like a path between them.
export const Timeline = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0 0 0 var(--space-4);
  border-left: 2px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
`;

export const Columns = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: var(--space-5);
  align-items: start;
  @media (max-width: 1250px) { grid-template-columns: 1fr; }
`;

// What comes in an exam: a short list in the goal card.
export const TopicList = styled.ul`
  margin: 0;
  padding-left: var(--space-5);
  color: var(--muted);
  font-size: 0.9rem;
  li + li { margin-top: 2px; }
`;

// «Heute» on a wide window: steps on the left, goals and the week on the right.
export const TodayColumns = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
  align-items: start;
  @media (min-width: 1500px) { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
`;
