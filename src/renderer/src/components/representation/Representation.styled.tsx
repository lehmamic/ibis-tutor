import { styled } from 'next-yak';

export const Figure = styled.figure`
  margin: 0;
  width: 100%;
  max-width: var(--graphic-max);
`;

export const Stage = styled.div`
  position: relative;
  container-type: inline-size;
`;

export const Layer = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
`;

export const Placed = styled.div`
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--figure-ink);
  pointer-events: auto;
`;

export const Drawing = styled.svg`
  display: block;
  width: 100%;
  height: auto;
  background: var(--figure-paper);
  border-radius: var(--figure-radius);
  touch-action: none;
  user-select: none;

  .ink {
    stroke: var(--figure-ink);
  }
  .muted {
    stroke: var(--figure-muted);
  }
  .accent {
    stroke: var(--figure-accent);
  }
  .mark {
    stroke: var(--figure-mark);
  }
  .paper {
    stroke: var(--figure-paper);
  }
  .soft {
    stroke: var(--figure-soft);
  }
  .none {
    stroke: none;
  }
  .fill-ink {
    fill: var(--figure-ink);
  }
  .fill-muted {
    fill: var(--figure-muted);
  }
  .fill-accent {
    fill: var(--figure-accent);
  }
  .fill-mark {
    fill: var(--figure-mark);
  }
  .fill-paper {
    fill: var(--figure-paper);
  }
  .fill-soft {
    fill: var(--figure-soft);
  }
  .fill-none {
    fill: none;
  }
  text {
    font-family: inherit;
    dominant-baseline: auto;
  }

  [tabindex]:focus {
    outline: none;
  }
  [tabindex]:focus-visible .focus-ring {
    stroke: var(--figure-focus);
    stroke-width: 0.8;
    stroke-dasharray: none;
  }

  .field-hit {
    fill: transparent;
    stroke: none;
    cursor: pointer;
  }
  .field-marker {
    fill: var(--figure-answer);
    stroke: var(--figure-answer);
  }
  .field-line {
    stroke: var(--figure-answer);
    fill: none;
  }
  .field-wrong .field-marker,
  .field-wrong .field-line {
    fill: var(--figure-wrong);
    stroke: var(--figure-wrong);
  }
  .field-solution {
    stroke: var(--figure-solution);
    fill: var(--figure-solution);
    stroke-dasharray: 1 0.8;
  }
  .region {
    stroke: var(--figure-ink);
    stroke-width: 0.35;
    fill: var(--figure-paper);
    cursor: pointer;
  }
  .region[aria-checked='true'] {
    fill: var(--figure-answer-soft);
  }
  .region.region-solution {
    fill: var(--figure-solution-soft);
  }
  .focus-ring {
    fill: none;
    stroke: transparent;
  }
  .grid-dot {
    fill: var(--figure-muted);
  }
`;

export const FieldInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0 0.15em;
  border: 1.5px solid var(--figure-answer);
  border-radius: var(--radius-sm);
  background: var(--figure-input-bg);
  color: var(--figure-ink);
  font: inherit;
  font-size: 1em;
  text-align: center;

  &:focus-visible {
    outline: 2px solid var(--figure-focus);
    outline-offset: 1px;
  }
  &[aria-invalid='true'] {
    border: 2px dashed var(--figure-wrong);
  }
  &[data-solution='true'] {
    border-color: var(--figure-solution);
    color: var(--figure-solution);
    font-weight: 700;
  }
`;

export const Caption = styled.figcaption`
  font-size: var(--text-sm);
  color: var(--muted);
  margin-top: var(--space-1);
`;
