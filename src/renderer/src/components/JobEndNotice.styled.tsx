import { styled } from 'next-yak';

export const Toast = styled.div`
  position: fixed;
  right: var(--space-5);
  bottom: var(--space-5);
  z-index: 60;
  max-width: 360px;
  display: flex;
  gap: var(--space-3);
  align-items: flex-start;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  border: 1px solid var(--popover-border);
  background: var(--popover-bg);
  box-shadow: var(--popover-shadow);
  font-size: var(--text-sm);
  > .icon {
    flex: none;
    margin-top: var(--space-0-5);
  }
  &[data-outcome='done'] > .icon {
    color: var(--good);
  }
  &[data-outcome='failed'] > .icon {
    color: var(--bad);
  }
  b {
    display: block;
  }
  small {
    color: var(--muted);
  }
`;
