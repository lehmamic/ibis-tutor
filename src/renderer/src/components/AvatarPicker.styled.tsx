import { keyframes, styled } from 'next-yak';

const pulse = keyframes`
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
`;
const pop = keyframes`
  from { transform: scale(0.85); opacity: 0; }
  to { transform: none; opacity: 1; }
`;

export const ProfileHead = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-4);
  align-items: center;
  padding: var(--space-4);
  border-radius: var(--radius-xl);
  background: color-mix(in srgb, var(--blue-soft) 60%, var(--sheet));
`;

export const HeroRing = styled.div`
  padding: var(--avatar-ring);
  border-radius: var(--radius-full);
  background: var(--gradient);
  box-shadow: var(--shadow-1);
  line-height: 0;
  > span {
    border: 0;
  }
`;

export const Tabs = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: var(--radius-full);
  background: var(--paper);
  border: 1px solid var(--line);
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1-5);
    min-height: var(--control-h);
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--muted);
    font: 600 var(--text-sm) var(--font-body);
    cursor: pointer;
    transition:
      background-color var(--dur) var(--ease-out),
      color var(--dur) var(--ease-out);
  }
  button:hover:not(:disabled) {
    color: var(--ink);
  }
  button[aria-selected='true'] {
    background: var(--sheet);
    color: var(--blue);
    box-shadow: var(--shadow-1);
  }
  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;

export const GroupTitle = styled.h3`
  font: 600 var(--text-xs) var(--font-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
`;

export const Gallery = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--avatar-tile), 1fr));
  gap: var(--space-2-5);
`;

export const Tile = styled.button`
  position: relative;
  aspect-ratio: 1;
  width: 100%;
  padding: 0;
  border-radius: var(--radius-full);
  border: var(--avatar-ring) solid transparent;
  background: transparent;
  cursor: pointer;
  line-height: 0;
  transition:
    transform var(--dur-fast) var(--ease-out),
    border-color var(--dur-fast) var(--ease-out);
  img {
    width: 100%;
    height: 100%;
    border-radius: var(--radius-full);
    object-fit: cover;
  }
  &:hover:not(:disabled) {
    transform: translateY(-2px) scale(1.04);
  }
  &[aria-pressed='true'] {
    border-color: var(--orange);
  }
  .tick {
    position: absolute;
    right: -2px;
    bottom: -2px;
    display: grid;
    place-items: center;
    width: var(--check-size);
    height: var(--check-size);
    border-radius: var(--radius-full);
    background: var(--orange);
    color: var(--sheet);
    animation: ${pop} var(--dur) var(--ease-out) both;
  }
`;

export const Ideas = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
  button {
    font: 500 var(--text-sm) var(--font-body);
    padding: var(--space-1) var(--space-2-5);
    border-radius: var(--radius-full);
    border: 1px solid var(--line);
    background: var(--sheet);
    color: var(--ink);
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: var(--blue);
    color: var(--blue);
  }
`;

export const DrawingStage = styled.div`
  display: grid;
  grid-template-columns: var(--drawing-stage) 1fr;
  gap: var(--space-4);
  align-items: center;
  padding: var(--space-4);
  border-radius: var(--radius-xl);
  border: 2px dashed color-mix(in srgb, var(--blue) 35%, transparent);
  background: var(--blue-soft);
  svg {
    width: var(--drawing-stage);
    height: var(--drawing-stage);
    display: block;
  }
  .paper {
    fill: var(--sheet);
  }
  .line {
    fill: none;
    stroke: var(--blue);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .pen-body {
    fill: var(--orange);
  }
  .pen-tip {
    fill: var(--ink);
  }
  .pen-wood {
    fill: var(--orange-soft);
  }
  .still {
    animation: ${pulse} 1.6s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .still {
      animation-duration: 1.6s !important;
    }
  }
`;

export const StageText = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  strong {
    font: 800 var(--text-lg) var(--font-display);
  }
  small {
    color: var(--muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
`;

export const Result = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-4);
  align-items: center;
  animation: ${pop} var(--dur) var(--ease-out) both;
`;

export const OwnTile = styled.div`
  position: relative;
`;

export const RemoveButton = styled.button`
  position: absolute;
  top: calc(-1 * var(--space-1));
  right: calc(-1 * var(--space-1));
  display: grid;
  place-items: center;
  width: var(--check-size);
  height: var(--check-size);
  padding: 0;
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  box-shadow: var(--shadow-1);
  cursor: pointer;
  transition:
    color var(--dur-fast) var(--ease-out),
    border-color var(--dur-fast) var(--ease-out);
  &::before {
    content: '';
    position: absolute;
    inset: calc(-1 * var(--space-2));
  }
  &:hover:not(:disabled) {
    color: var(--bad);
    border-color: var(--bad);
  }
`;

export const ConfirmRemove = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-lg);
  background: var(--bad-soft);
  color: var(--ink);
  font-size: var(--text-sm);
`;
