import { styled } from 'next-yak';

import { Dot } from '../components/ui.styled.tsx';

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

export const CardGrid = styled.div`
  display: grid;
  gap: var(--space-5);
  align-items: start;
  grid-template-columns: repeat(auto-fill, minmax(min(var(--subject-card-min), 100%), 1fr));
`;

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

export const TitleDot = styled(Dot)`
  width: var(--dot-lg);
  height: var(--dot-lg);
`;

export const Parts = styled.dl`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  dt {
    font: 700 var(--text-sm) var(--font-display);
    color: var(--muted);
  }
  dd {
    margin: var(--space-1) 0 0;
  }
  ul {
    margin: 0;
    padding-left: var(--space-5);
  }
`;

export const BulletList = styled.ul`
  margin: 0;
  padding-left: var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;
