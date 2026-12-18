import type { TechDetail } from '../../domain/feedback/types.ts';
import type { FeedbackDeps } from './FeedbackDeps.ts';

export const UNKNOWN = 'unknown';

function agentVersion(deps: FeedbackDeps): string {
  try {
    const { agents, active } = deps.setup.view();
    const agent = agents.find((a) => a.id === active);
    return agent?.version ? `${agent.program} ${agent.version}` : UNKNOWN;
  } catch (e) {
    deps.logger.warn('feedback', 'feedback.agentVersion.unknown', {}, e);
    return UNKNOWN;
  }
}

export function techDetails(deps: FeedbackDeps, page: string): TechDetail[] {
  return [
    { key: 'app', value: deps.app.version() },
    { key: 'os', value: deps.desk.osVersion() || UNKNOWN },
    { key: 'claude', value: agentVersion(deps) },
    { key: 'page', value: page },
    { key: 'channel', value: deps.updates.current()?.view().channel ?? UNKNOWN },
  ];
}
