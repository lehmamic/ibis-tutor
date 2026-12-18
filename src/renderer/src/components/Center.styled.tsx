import { styled } from 'next-yak';

export const Center = styled.div<{ $wide?: boolean }>`
  max-width: ${({ $wide }) => ($wide ? 'var(--settings-max)' : 'var(--dialog-narrow)')};
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;
