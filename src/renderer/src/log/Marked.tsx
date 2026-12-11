import { markedParts } from '../lib/jsonTokens.ts';
import { Mark } from './logViewer.styled.tsx';

export function Marked({ text, search }: { text: string; search: string }) {
  return <>{markedParts(text, search).map((part, i) => (part.hit ? <Mark key={i}>{part.text}</Mark> : part.text))}</>;
}
