import { WHY_LENGTH } from '../../domain/workspace/MissionBook.ts';
import { LINE_LENGTH, MAX_LINES } from '../../domain/workspace/text.ts';
import { list, text } from '../schemas.ts';

export const missionParts = {
  why: text(WHY_LENGTH),
  success: list(MAX_LINES, LINE_LENGTH),
  notNow: list(MAX_LINES, LINE_LENGTH),
  frame: list(MAX_LINES, LINE_LENGTH),
};
