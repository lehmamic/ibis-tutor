// Why: this list may only shrink. Never add an entry for new code; build it in the right layer instead.
import type { Exceptions } from './imports.ts';

export const EXCEPTIONS: Exceptions = {
  'one-job-writer': ['src/main/infrastructure/content/FileTopicContent.ts'],
  'views-no-logic': [
    'src/shared/views/avatars.ts',
    'src/shared/views/newSubject.ts',
    'src/shared/views/plan.ts',
    'src/shared/views/progress.ts',
  ],
};
