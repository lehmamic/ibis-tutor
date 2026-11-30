// tutor.styled.tsx – Looks of the page "Mit Ibis üben": Ibis talks on the left, the task is on the right.
import { styled } from "next-yak";

export const TutorLayout = styled.div`
  display: grid;
  grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
  gap: var(--space-5);
  align-items: start;
  @media (max-width: 980px) { grid-template-columns: 1fr; }
`;

export const Coach = styled.section`
  position: sticky;
  top: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  background: var(--sheet);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  max-height: calc(100vh - 120px);
  form { display: flex; gap: var(--space-2); }
  form input { flex: 1; min-width: 0; }
`;

export const Talk = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-height: 120px;
`;

export const Say = styled.p<{ $kid?: boolean }>`
  margin: 0;
  max-width: 92%;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  white-space: pre-wrap;
  align-self: ${({ $kid }) => ($kid ? "flex-end" : "flex-start")};
  background: ${({ $kid }) => ($kid ? "var(--orange-soft)" : "var(--blue-soft)")};
  &:last-child { font-weight: 500; }
`;

export const Typing = styled.p`
  margin: 0;
  align-self: flex-start;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--blue-soft);
  color: var(--muted);
  span { display: inline-block; animation: hop 1.2s infinite; }
  span:nth-child(2) { animation-delay: 0.15s; }
  span:nth-child(3) { animation-delay: 0.3s; }
  @keyframes hop { 0%, 60%, 100% { transform: none; } 30% { transform: translateY(-4px); } }
`;
