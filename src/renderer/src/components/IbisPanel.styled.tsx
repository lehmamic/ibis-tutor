// IbisPanel.styled.tsx – How the Ibis panel looks: a column on the right of every page.
import { keyframes, styled } from 'next-yak';

import { NARROW } from '../theme/breakpoints.ts';
import { ErrorText } from './ui.styled.tsx';

// The three dots while Ibis thinks. (@keyframes must not be inside a styled block: CSS ignores them there.)
const hop = keyframes`
  0%, 60%, 100% { transform: translateY(0); opacity: 0.45; }
  30% { transform: translateY(-5px); opacity: 1; }
`;
const pulse = keyframes`
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
`;

export const PanelColumn = styled.aside<{ $open: boolean }>`
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--line);
  background: var(--panel-bg);
  backdrop-filter: var(--panel-blur);
  min-width: 0;
  @media (max-width: ${NARROW}px) {
    position: fixed;
    right: 0;
    top: 0;
    z-index: 40;
    width: min(360px, 92vw);
    box-shadow: var(--shadow-pop);
    transform: translateX(${({ $open }) => ($open ? '0' : '105%')});
    transition: transform 0.2s ease;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

export const PanelHead = styled.header`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  border-bottom: 1px solid var(--line);
  h2 {
    font-size: var(--text-lg);
    margin: 0;
  }
  small {
    color: var(--muted);
  }
`;

export const Talk = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

export const Bubble = styled.div<{ $from: 'ibis' | 'kid' | 'app' }>`
  max-width: 92%;
  padding: var(--space-2-5) var(--space-3-5);
  border-radius: ${({ $from }) => ($from === 'kid' ? 'var(--radius-lg) var(--radius-lg) 4px var(--radius-lg)' : 'var(--radius-lg) var(--radius-lg) var(--radius-lg) 4px')};
  box-shadow: ${({ $from }) => ($from === 'app' ? 'none' : 'var(--shadow-1)')};
  white-space: pre-wrap;
  line-height: 1.45;
  align-self: ${({ $from }) => ($from === 'kid' ? 'flex-end' : 'flex-start')};
  background: ${({ $from }) => ($from === 'kid' ? 'var(--gradient)' : $from === 'app' ? 'transparent' : 'var(--sheet)')};
  color: ${({ $from }) => ($from === 'app' ? 'var(--muted)' : $from === 'kid' ? 'var(--on-blue)' : 'var(--ink)')};
  font-size: ${({ $from }) => ($from === 'app' ? '0.85rem' : '0.95rem')};
  border: ${({ $from }) => ($from === 'app' ? '1px dashed var(--line)' : $from === 'ibis' ? '1px solid var(--line)' : '0')};
`;

export const Options = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-self: flex-start;
`;

export const Typing = styled.div`
  align-self: flex-start;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-lg) var(--radius-lg) var(--radius-lg) 4px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  display: flex;
  gap: 5px;
  span {
    display: block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--blue);
    animation: ${hop} 1.1s ease-in-out infinite;
  }
  span:nth-child(2) {
    animation-delay: 0.15s;
  }
  span:nth-child(3) {
    animation-delay: 0.3s;
  }
  /* less motion wanted: the dots only glow, they do not jump */
  @media (prefers-reduced-motion: reduce) {
    span {
      animation: ${pulse} 1.4s ease-in-out infinite !important;
      animation-duration: 1.4s !important;
    }
  }
`;

export const Composer = styled.form`
  display: flex;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4) var(--space-4);
  border-top: 1px solid var(--line);
  input {
    flex: 1;
    min-width: 0;
    border-radius: var(--radius-full);
    padding-left: var(--space-4);
  }
  button {
    border-radius: var(--radius-full);
    min-width: var(--control-h);
  }
`;

export const PanelToggle = styled.button`
  position: fixed;
  right: var(--space-5);
  bottom: var(--space-5);
  z-index: 39;
  display: none;
  align-items: center;
  gap: var(--space-2);
  border-radius: var(--radius-full);
  padding: var(--space-2-5) var(--space-4) var(--space-2-5) var(--space-2-5);
  border: 0;
  background: var(--gradient);
  color: var(--on-blue);
  font: 600 1rem var(--font-body);
  box-shadow: var(--btn-shadow);
  cursor: pointer;
  @media (max-width: ${NARROW}px) {
    display: flex;
  }
`;

// A problem with files dropped on Ibis (shown also during a practice, until the kid writes again).
export const DropError = styled(ErrorText)`
  padding: 0 var(--space-4);
`;
