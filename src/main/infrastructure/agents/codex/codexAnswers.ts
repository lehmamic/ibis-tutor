import type { AgentUsage } from '../../../../shared/views/setup.ts';
import type { AgentModelChoice } from '../../../application/abstractions/IAgentSetup.ts';
import { API_KEY_ACCOUNT } from '../../../application/setup/messages.ts';
import { validModelName } from '../../../domain/agents/agents.ts';
import { type Fields, listOf, objectOf, textOf } from '../shared/jsonFields.ts';
import { bucketsOf } from './codexLimits.ts';

const ACCOUNT_CHARS = 80;

// Why the default first: the setup offers the first model when the settings name none that is still there.
export const readModels = (answer: Fields): AgentModelChoice[] =>
  listOf(answer.data)
    .filter((model) => model.hidden !== true && validModelName(model.model))
    .sort((a, b) => Number(b.isDefault === true) - Number(a.isDefault === true))
    .map((model) => ({ id: textOf(model.model), label: textOf(model.displayName) || textOf(model.model), hint: '' }));

export function readAccount(answer: Fields): string | undefined {
  const account = objectOf(answer.account);
  if (account.type === 'apiKey') return API_KEY_ACCOUNT;
  return textOf(account.email).slice(0, ACCOUNT_CHARS) || undefined;
}

export function readUsage(answer: Fields): AgentUsage {
  const quotas = Object.values(objectOf(answer.rateLimitsByLimitId)).map(objectOf);
  const buckets = (quotas.length ? quotas : [objectOf(answer.rateLimits)]).flatMap(bucketsOf);
  return { known: buckets.length > 0, buckets };
}
