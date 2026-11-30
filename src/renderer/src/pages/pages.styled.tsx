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
  background: var(--paper);
  border: 1.5px solid var(--line);
  border-radius: 12px;
  padding: 8px 12px;
  text-align: center;
  min-width: 84px;
  b { font: 800 1.35rem var(--font-display); display: block; line-height: 1.1; }
  span { font-size: 0.72rem; color: var(--muted); }
`;

// One line in a list (a to-do, an appointment …), with a dashed line between lines
export const ListRow = styled.div<{ $columns?: string }>`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns || "26px 1fr auto"};
  gap: 10px;
  align-items: center;
  padding: 10px 0;
  & + & { border-top: 1px dashed var(--line); }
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
  background: ${({ $free }) => ($free ? "repeating-linear-gradient(135deg, var(--sheet), var(--sheet) 8px, var(--paper) 8px, var(--paper) 16px)" : "var(--sheet)")};
  border: 1.5px solid ${({ $today }) => ($today ? "var(--orange)" : "var(--line)")};
  border-radius: 12px;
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
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 0.78rem;
  line-height: 1.3;
  border-left: 4px solid ${({ $color }) => $color};
  background: ${({ $exam }) => ($exam ? "var(--orange-soft)" : "var(--paper)")};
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
  border: 1.5px solid var(--line);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  &:hover { border-color: var(--blue); }
`;

export const LevelBoxes = styled.span`
  display: inline-flex;
  gap: 3px;
  i { width: 9px; height: 9px; border-radius: 2px; background: var(--line); }
  i[data-on="true"] { background: var(--orange); }
`;

export const DropZone = styled.label<{ $over?: boolean }>`
  border: 2px dashed ${({ $over }) => ($over ? "var(--blue)" : "var(--line)")};
  background: ${({ $over }) => ($over ? "var(--blue-soft)" : "transparent")};
  border-radius: var(--radius-lg);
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
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-xl);
  background: var(--sheet);
  border: 2px solid var(--line);
  border-top: 6px solid ${({ $color }) => $color};
  box-shadow: var(--shadow-card);
  min-width: 0;
`;

// Steps one under the other, with a line like a path between them.
export const Timeline = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0 0 0 var(--space-4);
  border-left: 3px dotted var(--line);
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
