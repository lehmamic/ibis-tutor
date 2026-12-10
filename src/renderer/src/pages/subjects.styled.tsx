// subjects.styled.tsx – How the subject pages look. They use the same pieces as «Heute» and «Lernplan»:
// the page head of the plan (PlanHead), cards like a learning goal (GoalCardBox), rows like a worksheet
// (SheetRow) and the fact line of a step (Meta). Only what those do not have is here.
//
//   [Library] Mathe                 ■■■□□       a subject or a topic: a card like a goal, clickable
//   Mathbuch 5
//   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//   Dezimalzahlen  Brüche
//   ✎ 51 Übungen · 2 Material      [Prüfung morgen]
import { styled } from 'next-yak';

import { Dot } from '../components/ui.styled.tsx';

// A goal card you can click: it opens the subject or the topic.
export const CardLink = styled.a<{ $color: string; $done?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-5) var(--space-6);
  border-radius: var(--card-radius);
  background:
    radial-gradient(
      120% 80% at 100% 0%,
      color-mix(in srgb, ${({ $color }) => $color} 12%, transparent),
      transparent 60%
    ),
    var(--sheet);
  border: var(--card-border);
  box-shadow: var(--card-shadow);
  color: var(--ink);
  text-decoration: none;
  opacity: ${({ $done }) => ($done ? 'var(--step-done-opacity)' : 1)};
  transition:
    transform var(--dur) var(--ease-out),
    border-color var(--dur) var(--ease-out);
  h2 {
    display: flex;
    align-items: center;
    gap: var(--space-2-5);
  }
  h2 svg {
    color: ${({ $color }) => $color};
    flex: none;
  }
  &:hover {
    border-color: color-mix(in srgb, ${({ $color }) => $color} 50%, var(--line));
    transform: translateY(-2px);
  }
  @media (prefers-reduced-motion: reduce) {
    &:hover {
      transform: none;
    }
  }
`;

// The cards of subjects and topics: as many columns as fit.
export const CardGrid = styled.div`
  display: grid;
  gap: var(--space-5);
  align-items: start;
  grid-template-columns: repeat(auto-fill, minmax(min(var(--subject-card-min), 100%), 1fr));
`;

// One line of «Was drin ist»: tag, bar, how often right on the first try.
export const PartRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) auto;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-2-5) 0;
  & + & {
    border-top: 1px solid var(--line);
  }
  > small {
    color: var(--muted);
    white-space: nowrap;
    text-align: right;
    min-width: 7ch;
  }
`;

// An earlier topic in the list: like a worksheet row (SheetRow), but the whole line is a link.
export const TopicRow = styled.a`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-2-5);
  align-items: center;
  padding: var(--space-3) var(--space-2);
  margin: 0 calc(-1 * var(--space-2));
  border-radius: var(--radius-md);
  color: var(--ink);
  text-decoration: none;
  transition: background-color var(--dur-fast) var(--ease-out);
  & + & {
    border-top: 1px solid var(--line);
  }
  > svg {
    color: var(--muted);
  }
  b {
    display: block;
    line-height: 1.3;
  }
  &:hover {
    background: var(--blue-soft);
  }
`;

// The subject dot in a page title, bigger than in a line of text.
export const TitleDot = styled(Dot)`
  width: var(--dot-lg);
  height: var(--dot-lg);
`;
