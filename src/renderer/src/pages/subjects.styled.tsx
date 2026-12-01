// subjects.styled.tsx – How the subject pages look: subject cards, the subject's topics, one topic.
//
//   Fächer          [M] Mathe          (ring: level)     a card per subject, its colour glows in the corner
//                   Dezimalzahlen · Brüche
//                   3 Themen · 64 Übungen        [Prüfung in 3 Tagen]
//
//   Fach / Thema    a hero band in the subject's colour, then cards in a bento grid
//
// The subject colour is data (subject.color): it comes in as --c and is mixed with the surfaces.
import { css, styled } from "next-yak";
import { NARROW, SETTING_ROW } from "../theme/breakpoints.ts";

// The subject colour shines softly in the top right corner.
const glow = css`
  position: relative;
  isolation: isolate;
  overflow: hidden;
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--c) var(--glow-mix), transparent), transparent var(--glow-size));
  }
`;

export const PageHead = styled.header`
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: var(--space-3);
  flex-wrap: wrap;
`;

export const Back = styled.a`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-weight: 600;
  font-size: var(--text-sm);
  text-decoration: none;
  align-self: flex-start;
  &:hover { text-decoration: underline; }
`;

export const Crumbs = styled.nav`
  display: flex;
  align-items: center;
  gap: var(--space-1-5);
  font-size: var(--text-sm);
  color: var(--muted);
  a { font-weight: 600; text-decoration: none; }
  a:hover { text-decoration: underline; }
`;

// ---------- Subject cards ----------
export const TileGrid = styled.div`
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(min(var(--tile-min), 100%), 1fr));
`;

export const Tile = styled.a`
  ${glow}
  display: flex;
  flex-direction: column;
  gap: var(--space-3-5);
  padding: var(--space-5);
  border-radius: var(--card-radius);
  border: var(--card-border);
  background: var(--sheet);
  box-shadow: var(--card-shadow);
  color: var(--ink);
  text-decoration: none;
  transition: transform var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  &:hover { transform: translateY(var(--lift)); border-color: color-mix(in srgb, var(--c) 45%, var(--line)); box-shadow: var(--shadow-pop); }
  &:active { transform: translateY(0); }
  h3 { font-family: var(--font-display); font-size: var(--text-xl); font-weight: 800; letter-spacing: -0.01em; }
  @media (prefers-reduced-motion: reduce) { &:hover { transform: none; } }
`;

export const AddTile = styled.button`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: calc(var(--tile-min) * 0.6);
  border-radius: var(--card-radius);
  border: 2px dashed var(--line-strong);
  background: transparent;
  color: var(--muted);
  font: inherit;
  transition: border-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
  b { color: var(--ink); font-family: var(--font-display); font-size: var(--text-lg); }
  &:hover { border-color: var(--blue); color: var(--blue); background: var(--blue-soft); }
`;

export const TileHead = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-3);
  align-items: center;
`;

export const Medallion = styled.span<{ $large?: boolean }>`
  display: grid;
  place-items: center;
  flex: none;
  width: ${({ $large }) => ($large ? "var(--medallion-lg)" : "var(--medallion)")};
  height: ${({ $large }) => ($large ? "var(--medallion-lg)" : "var(--medallion)")};
  border-radius: var(--radius-lg);
  font: 800 ${({ $large }) => ($large ? "var(--text-2xl)" : "var(--text-xl)")} var(--font-display);
  color: var(--c);
  background: color-mix(in srgb, var(--c) 14%, var(--sheet));
  border: 1px solid color-mix(in srgb, var(--c) 30%, transparent);
  box-shadow: inset 0 -3px 0 color-mix(in srgb, var(--c) 18%, transparent);
`;

export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
`;

export const Chip = styled.span<{ $tone?: "warm" | "subject" }>`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-0-5) var(--space-2-5);
  border-radius: var(--radius-full);
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
  color: ${({ $tone }) => ($tone === "warm" ? "var(--orange)" : "var(--ink)")};
  background: ${({ $tone }) => ($tone === "warm" ? "var(--orange-soft)" : $tone === "subject" ? "color-mix(in srgb, var(--c) 10%, var(--sheet))" : "var(--sheet-raised)")};
  border: 1px solid ${({ $tone }) => ($tone === "warm" ? "transparent" : $tone === "subject" ? "color-mix(in srgb, var(--c) 24%, transparent)" : "var(--line)")};
`;

export const Facts = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3-5);
  color: var(--muted);
  font-size: var(--text-sm);
  > span { display: inline-flex; align-items: center; gap: var(--space-1); white-space: nowrap; }
`;

export const TileFoot = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
`;

// ---------- The hero band of a subject or a topic ----------
export const Hero = styled.section`
  ${glow}
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-5);
  align-items: center;
  padding: var(--hero-pad);
  border-radius: var(--card-radius);
  border: 1px solid color-mix(in srgb, var(--c) 22%, var(--line));
  background: linear-gradient(135deg, color-mix(in srgb, var(--c) 7%, var(--sheet)), var(--sheet) 60%);
  box-shadow: var(--card-shadow);
  h1 { line-height: 1.05; }
  @media (max-width: ${NARROW}px) {
    grid-template-columns: auto minmax(0, 1fr);
    > :last-child { grid-column: 1 / -1; }
  }
`;

export const HeroText = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
`;

export const HeroActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2-5);
  align-items: center;
  justify-content: flex-end;
  @media (max-width: ${NARROW}px) { justify-content: flex-start; }
`;

export const StatRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
`;

export const StatTile = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-0-5);
  min-width: var(--stat-min);
  padding: var(--space-2) var(--space-3-5);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--sheet) 70%, transparent);
  border: 1px solid var(--line);
  b { font: 800 var(--text-lg) var(--font-display); display: flex; align-items: center; gap: var(--space-1-5); }
  span { font-size: var(--text-xs); color: var(--muted); }
`;

export const SectionHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-2-5);
  flex-wrap: wrap;
`;

// ---------- Topic cards ----------
export const TopicGrid = styled.div`
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(min(var(--topic-min), 100%), 1fr));
`;

export const TopicTile = styled.a<{ $done?: boolean }>`
  ${glow}
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5) var(--space-4) calc(var(--space-5) + var(--step-accent));
  border-radius: var(--radius-xl);
  border: var(--card-border);
  background: var(--sheet);
  box-shadow: var(--shadow-1);
  color: var(--ink);
  text-decoration: none;
  opacity: ${({ $done }) => ($done ? "var(--step-done-opacity)" : 1)};
  transition: transform var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  &::after {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--step-accent);
    background: var(--c);
  }
  &:hover { transform: translateY(var(--lift)); border-color: color-mix(in srgb, var(--c) 45%, var(--line)); box-shadow: var(--card-shadow); }
  h3 { font-family: var(--font-display); font-size: var(--text-lg); font-weight: 800; line-height: 1.2; }
  @media (prefers-reduced-motion: reduce) { &:hover { transform: none; } }
`;

export const TopicHead = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-3);
  align-items: start;
`;

// ---------- The mastery ring ----------
export const RingBox = styled.div<{ $large?: boolean }>`
  position: relative;
  flex: none;
  width: ${({ $large }) => ($large ? "var(--ring-lg)" : "var(--ring-sm)")};
  height: ${({ $large }) => ($large ? "var(--ring-lg)" : "var(--ring-sm)")};
  svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  circle { fill: none; stroke-width: ${({ $large }) => ($large ? "var(--ring-stroke-lg)" : "var(--ring-stroke)")}; }
  circle:first-child { stroke: var(--line); }
  circle:last-child { stroke: var(--c); stroke-linecap: round; transition: stroke-dashoffset 600ms var(--ease-out); }
  @media (prefers-reduced-motion: reduce) { circle:last-child { transition: none; } }
`;

export const RingLabel = styled.div<{ $large?: boolean }>`
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  text-align: center;
  line-height: 1.05;
  b { font: 800 ${({ $large }) => ($large ? "var(--text-2xl)" : "var(--text-md)")} var(--font-display); }
  small { font-size: var(--text-xs); color: var(--muted); }
`;

// ---------- A topic page: cards in a bento grid ----------
export const Bento = styled.div`
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(12, minmax(0, 1fr));
  align-items: start;
  > * { grid-column: span 12; }
  @media (min-width: ${NARROW}px) {
    > [data-span="7"] { grid-column: span 7; }
    > [data-span="5"] { grid-column: span 5; }
  }
`;

export const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
`;

export const CardTitle = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  h2 { display: flex; align-items: center; gap: var(--space-2); }
  h2 svg { color: var(--c); }
`;

// One line of «Was drin ist»: tag, number of tasks, how often right on the first try.
export const PartRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) auto;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--line);
  &:first-of-type { border-top: 0; }
  > span:first-child { font-weight: 600; overflow-wrap: anywhere; }
  > small { color: var(--muted); white-space: nowrap; text-align: right; min-width: 7ch; }
`;

export const ItemRow = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3) 0;
  border-top: 1px solid var(--line);
  &:first-of-type { border-top: 0; padding-top: 0; }
  > div { display: flex; flex-direction: column; gap: var(--space-0-5); min-width: 0; }
  b { overflow-wrap: anywhere; }
  @container (width < ${SETTING_ROW}px) {
    grid-template-columns: auto minmax(0, 1fr);
    > :last-child { grid-column: 2; }
  }
`;

export const ItemIcon = styled.span`
  display: grid;
  place-items: center;
  width: var(--tile-size);
  height: var(--tile-size);
  border-radius: var(--radius-md);
  color: var(--c);
  background: color-mix(in srgb, var(--c) 12%, var(--sheet));
`;

export const CardBody = styled.div`
  container-type: inline-size;
  display: flex;
  flex-direction: column;
`;

export const BlockRow = styled.div`
  display: flex;
  gap: var(--space-2-5);
  align-items: flex-start;
  > span:last-child { padding-top: 1px; }
`;
