import { styled } from 'next-yak';

export const Crop = styled.figure`
  margin: 0;
  width: 100%;
  max-width: var(--graphic-max);
  display: grid;
  gap: var(--space-1);

  img {
    display: block;
    max-width: 100%;
    height: auto;
    border: 1px solid var(--line);
    border-radius: var(--figure-radius);
  }

  figcaption {
    color: var(--muted);
    font-size: var(--text-sm);
  }
`;

export const Pair = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--space-3);
  align-items: start;
`;

export const Report = styled.div`
  display: grid;
  gap: var(--space-2);
`;
