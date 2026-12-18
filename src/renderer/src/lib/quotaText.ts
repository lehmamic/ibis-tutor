import { resetText } from '../../../shared/contracts/dates.ts';
import { type AgentLimit, type AgentUsage, type QuotaBucket } from '../../../shared/views/setup.ts';

const until = (resetsAt: string | undefined): string => (resetsAt ? `, neu ab ${resetText(resetsAt)}` : '');

const bucketText = ({ name, remaining, resetsAt }: QuotaBucket): string =>
  `${name ? name + ': ' : ''}noch ${Math.round(remaining * 100)} %${until(resetsAt)}`;

export const usageText = (usage: AgentUsage): string =>
  usage.known ? usage.buckets.map(bucketText).join(' · ') : 'Das Programm meldet gerade kein Kontingent.';

export function limitText(limit: AgentLimit | undefined): string {
  if (!limit) return 'Kontingent: kein Engpass gemeldet.';
  return (
    (limit.level === 'exhausted' ? 'Kontingent: aufgebraucht' : 'Kontingent: fast aufgebraucht') +
    until(limit.resetsAt) +
    '.'
  );
}
