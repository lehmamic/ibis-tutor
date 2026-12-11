import type { TechDetail } from '../../domain/feedback/types.ts';
import type { FeedbackDeps } from './FeedbackDeps.ts';

export const UNKNOWN = 'unknown';

function claudeVersion(deps: FeedbackDeps): string {
  try {
    const claude = deps.setup.view().claude;
    return ('version' in claude && claude.version) || UNKNOWN;
  } catch (e) {
    deps.logger.warn('feedback', 'feedback.claudeVersion.unknown', {}, e);
    return UNKNOWN;
  }
}

export function techDetails(deps: FeedbackDeps, page: string): TechDetail[] {
  return [
    { key: 'app', value: deps.app.version() },
    { key: 'os', value: deps.desk.osVersion() || UNKNOWN },
    { key: 'claude', value: claudeVersion(deps) },
    { key: 'page', value: page },
    { key: 'channel', value: deps.updates.current()?.view().channel ?? UNKNOWN },
  ];
}
