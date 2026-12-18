import { dataFolderIbisTutor } from './001-data-folder-ibis-tutor.ts';
import { settingsModeKids } from './002-settings-mode-kids.ts';
import { adultProfile } from './003-adult-profile.ts';
import { dropIbisChat } from './004-drop-ibis-chat.ts';
import { topics } from './005-topics.ts';
import { sheetTopics } from './006-sheet-topics.ts';
import { materialFiles } from './007-material-files.ts';
import { profileAbout } from './008-profile-about.ts';
import { goalScope } from './009-goal-scope.ts';
import { learningStates } from './010-learning-states.ts';
import { mathChecks } from './011-math-checks.ts';
import { webSources } from './012-web-sources.ts';
import { selfRatings } from './013-self-ratings.ts';
import { representationLibrary } from './014-representation-library.ts';
import { sheetPages } from './015-sheet-pages.ts';
import { rewardLevels } from './016-reward-levels.ts';
import { topicStumblingBlocks } from './017-topic-stumbling-blocks.ts';
import { finalPassSteps } from './018-final-pass-steps.ts';
import { lessons } from './019-lessons.ts';
import { references } from './020-references.ts';
import { agents } from './021-agents.ts';
import { ownAvatars } from './022-own-avatars.ts';
import { skillStore } from './023-skill-store.ts';
import { worksheetFolder } from './024-worksheet-folder.ts';
import { sheetFeedback } from './025-sheet-feedback.ts';
import { antigravityAgent } from './026-antigravity-agent.ts';
import { jobAgent } from './027-job-agent.ts';
import { homeworkPhotos } from './028-homework-photos.ts';
import { codexAgent } from './029-codex-agent.ts';
import { languages } from './030-languages.ts';
import type { Migration } from './runner.ts';

export const MIGRATIONS: Migration[] = [
  dataFolderIbisTutor,
  settingsModeKids,
  adultProfile,
  dropIbisChat,
  topics,
  sheetTopics,
  materialFiles,
  profileAbout,
  goalScope,
  learningStates,
  mathChecks,
  webSources,
  selfRatings,
  representationLibrary,
  sheetPages,
  rewardLevels,
  topicStumblingBlocks,
  finalPassSteps,
  lessons,
  references,
  agents,
  ownAvatars,
  skillStore,
  worksheetFolder,
  sheetFeedback,
  antigravityAgent,
  jobAgent,
  homeworkPhotos,
  codexAgent,
  languages,
];

export type { Migration, MigrationReport } from './runner.ts';
export { migrate, readVersion } from './runner.ts';
