import type { IAgentWording } from '../abstractions/IAgentWording.ts';
import { answerInSkillFormat, KID_READS_GERMAN, LEARNER, NO_PRIVATE_DETAILS } from '../content/orderRules.ts';

export const HOMEWORK_SECTION = 'Homework photo';

// Why no maths rule: that rule asks for solutions with a check, and homework must reach the app without any.
export const homeworkRules = (w: IAgentWording): string =>
  `You transcribe a photo of a maths homework in a learning app for ${LEARNER}. ` +
  `Use the skill «${w.skill('material')}», section "${HOMEWORK_SECTION}", and nothing else of that skill. ` +
  'Only transcribe: never solve, complete or correct an exercise, and write no result, check, hint or explanation anywhere. ' +
  'What the kid wrote on the sheet goes word for word into «work», right or wrong, without a comment. ' +
  "Find the subject (one of the kid's subjects) and the topic (one of the subject's topics, or a name for a new one). " +
  `${NO_PRIVATE_DETAILS} Leave out the name, the class and the school on the sheet. ` +
  `${KID_READS_GERMAN} ${answerInSkillFormat(w)}`;
