// ui.styled.tsx – Small building blocks that are used everywhere.
//
// We style with next-yak: you write normal CSS inside `styled.div\`...\``, and the result is a React component.
// Props that start with $ (like $variant) only change the style, they do not end up in the HTML.
// All values come from the tokens in theme/tokens.css (var(--blue), var(--btn-bg) and so on).
import { css, styled } from 'next-yak';

export const Sheet = styled.section`
  background: var(--sheet);
  border: var(--card-border);
  border-radius: var(--card-radius);
  box-shadow: var(--card-shadow);
  padding: var(--card-pad);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

export const Stack = styled.div<{ $gap?: string }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $gap }) => $gap || 'var(--space-4)'};
`;

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2-5);
  align-items: center;
`;

export const Spread = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2-5);
  flex-wrap: wrap;
`;

export const Grid = styled.div<{ $min?: string }>`
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fit, minmax(min(${({ $min }) => $min || '300px'}, 100%), 1fr));
`;

// The look of a button, shared by <Button> and <ButtonLabel>.
//   (default)  the main action: gradient, lifts a little when you point at it
//   ghost      a second action: outline
//   quiet      small things: no frame until you point at it
const buttonLook = css<{ $variant?: 'ghost' | 'quiet'; $small?: boolean }>`
  font: 600 0.95rem var(--font-body);
  cursor: pointer;
  border-radius: var(--btn-radius);
  padding: var(--btn-pad);
  min-height: var(--control-h);
  border: 1px solid transparent;
  background: var(--btn-bg);
  color: var(--on-blue);
  box-shadow: var(--btn-shadow);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
  transition:
    transform var(--dur-fast) var(--ease-out),
    box-shadow var(--dur) var(--ease-out),
    background-color var(--dur) var(--ease-out),
    border-color var(--dur) var(--ease-out);
  &:hover:not(:disabled) {
    transform: translateY(-1px);
  }
  &:active:not(:disabled) {
    transform: translateY(0) scale(0.98);
  }
  ${({ $variant }) =>
    $variant === 'ghost' &&
    css`
      background: var(--sheet);
      color: var(--blue);
      border-color: color-mix(in srgb, var(--blue) 45%, transparent);
      box-shadow: var(--shadow-1);
      &:hover:not(:disabled) {
        border-color: var(--blue);
        background: var(--blue-soft);
      }
    `}
  ${({ $variant }) =>
    $variant === 'quiet' &&
    css`
      background: transparent;
      color: var(--muted);
      box-shadow: none;
      &:hover:not(:disabled) {
        background: var(--blue-soft);
        color: var(--ink);
        transform: none;
      }
    `}
  ${({ $small }) =>
    $small &&
    css`
      padding: var(--btn-pad-small);
      min-height: var(--control-h-small);
      font-size: var(--text-sm);
    `}
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export const Button = styled.button<{ $variant?: 'ghost' | 'quiet'; $small?: boolean }>`
  ${buttonLook}
`;

// Looks like a button but is only text, e.g. inside a <label> that opens the file picker.
export const ButtonLabel = styled.span<{ $variant?: 'ghost' | 'quiet'; $small?: boolean }>`
  ${buttonLook}
`;

export const Pill = styled.span<{ $tone?: 'warn' | 'good' | 'bad' | 'past' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--text-xs);
  font-weight: 600;
  padding: 3px var(--space-2-5);
  border-radius: var(--radius-full);
  white-space: nowrap;
  background: var(--blue-soft);
  color: var(--blue);
  ${({ $tone }) =>
    $tone === 'warn' &&
    css`
      background: var(--orange-soft);
      color: var(--orange);
    `}
  ${({ $tone }) =>
    $tone === 'good' &&
    css`
      background: var(--good-soft);
      color: var(--good);
    `}
  ${({ $tone }) =>
    $tone === 'bad' &&
    css`
      background: var(--bad-soft);
      color: var(--bad);
    `}
  ${({ $tone }) =>
    $tone === 'past' &&
    css`
      background: var(--line);
      color: var(--muted);
    `}
`;

const BarTrack = styled.div`
  height: var(--bar-h);
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--line) 70%, transparent);
  overflow: hidden;
`;
const BarFill = styled.i<{ $color?: string }>`
  display: block;
  height: 100%;
  border-radius: var(--radius-full);
  background: ${({ $color }) => $color || 'var(--gradient)'};
  transition: width var(--dur) var(--ease-out);
`;
// A progress bar from 0 to 100 percent
export function Bar({ percent, color }: { percent: number; color?: string }) {
  return (
    <BarTrack aria-hidden="true">
      <BarFill $color={color} style={{ width: percent + '%' }} />
    </BarTrack>
  );
}

export const Eyebrow = styled.p`
  font-size: var(--text-xs);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--orange);
`;

// An error message under a form (always with role="alert", so screen readers say it at once)
export const ErrorText = styled.p`
  color: var(--bad);
`;

export const Muted = styled.p<{ $small?: boolean }>`
  color: var(--muted);
  font-size: ${({ $small }) => ($small ? 'var(--text-sm)' : '1rem')};
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 500;
  font-size: var(--text-sm);
`;

// Like Field, but for a group of several inputs (a label may only contain one).
export const FieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 500;
  font-size: var(--text-sm);
  border: 0;
  padding: 0;
  margin: 0;
`;

export const Notice = styled.div<{ $tone?: 'warm' }>`
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  border: 1px solid
    ${({ $tone }) => ($tone === 'warm' ? 'color-mix(in srgb, var(--orange) 30%, transparent)' : 'color-mix(in srgb, var(--blue) 25%, transparent)')};
  background: ${({ $tone }) => ($tone === 'warm' ? 'var(--orange-soft)' : 'var(--blue-soft)')};
  font-size: var(--text-sm);
  > svg {
    color: ${({ $tone }) => ($tone === 'warm' ? 'var(--orange)' : 'var(--blue)')};
    margin-top: 1px;
  }
`;

export const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: var(--dot-size);
  height: var(--dot-size);
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: middle;
  background: ${({ $color }) => $color};
`;
