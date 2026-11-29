// ui.styled.tsx – Small building blocks that are used everywhere.
//
// We style with next-yak: you write normal CSS inside `styled.div\`...\``, and the result is a React component.
// Props that start with $ (like $variant) only change the style, they do not end up in the HTML.
// All colours come from the tokens in theme/tokens.css (var(--blue) and so on).
import { styled, css } from "next-yak";

export const Sheet = styled.section`
  background: var(--sheet);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

export const Stack = styled.div<{ $gap?: string }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $gap }) => $gap || "16px"};
`;

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
`;

export const Spread = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
`;

export const Grid = styled.div<{ $min?: string }>`
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fit, minmax(min(${({ $min }) => $min || "300px"}, 100%), 1fr));
`;

// The look of a button, shared by <Button> and <ButtonLabel>.
const buttonLook = css<{ $variant?: "ghost" | "quiet"; $small?: boolean }>`
  font: 500 0.95rem var(--font-body);
  cursor: pointer;
  border-radius: var(--radius-md);
  padding: 9px 15px;
  border: 1.5px solid var(--blue);
  background: var(--blue);
  color: var(--sheet);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  ${({ $variant }) => $variant === "ghost" && css`
    background: transparent;
    color: var(--blue);
  `}
  ${({ $variant }) => $variant === "quiet" && css`
    background: transparent;
    color: var(--muted);
    border-color: var(--line);
  `}
  ${({ $small }) => $small && css`
    padding: 5px 10px;
    font-size: 0.85rem;
  `}
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

export const Button = styled.button<{ $variant?: "ghost" | "quiet"; $small?: boolean }>`
  ${buttonLook}
`;

// Looks like a button but is only text, e.g. inside a <label> that opens the file picker.
export const ButtonLabel = styled.span<{ $variant?: "ghost" | "quiet"; $small?: boolean }>`
  ${buttonLook}
`;

export const Pill = styled.span<{ $tone?: "warn" | "good" | "bad" | "past" }>`
  font-size: 0.75rem;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  white-space: nowrap;
  background: var(--blue-soft);
  color: var(--blue);
  ${({ $tone }) => $tone === "warn" && css`background: var(--orange-soft); color: var(--orange);`}
  ${({ $tone }) => $tone === "good" && css`background: var(--good-soft); color: var(--good);`}
  ${({ $tone }) => $tone === "bad" && css`background: var(--bad-soft); color: var(--bad);`}
  ${({ $tone }) => $tone === "past" && css`background: var(--line); color: var(--muted);`}
`;

const BarTrack = styled.div`
  height: 8px;
  border-radius: 4px;
  background: var(--line);
  overflow: hidden;
`;
const BarFill = styled.i<{ $color?: string }>`
  display: block;
  height: 100%;
  border-radius: 4px;
  background: ${({ $color }) => $color || "var(--blue)"};
`;
// A progress bar from 0 to 100 percent
export function Bar({ percent, color }: { percent: number; color?: string }) {
  return (
    <BarTrack aria-hidden="true">
      <BarFill $color={color} style={{ width: percent + "%" }} />
    </BarTrack>
  );
}

export const Eyebrow = styled.p`
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--orange);
`;

export const Muted = styled.p<{ $small?: boolean }>`
  color: var(--muted);
  font-size: ${({ $small }) => ($small ? "0.86rem" : "1rem")};
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 500;
  font-size: 0.9rem;
`;

// Like Field, but for a group of several inputs (a label may only contain one).
export const FieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 500;
  font-size: 0.9rem;
  border: 0;
  padding: 0;
  margin: 0;
`;

export const Notice = styled.div<{ $tone?: "warm" }>`
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: ${({ $tone }) => ($tone === "warm" ? "var(--orange-soft)" : "var(--blue-soft)")};
  font-size: 0.9rem;
`;

export const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: middle;
  background: ${({ $color }) => $color};
`;
