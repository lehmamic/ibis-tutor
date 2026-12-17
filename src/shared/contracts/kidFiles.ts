import type { Task, Word } from '../views/content.ts';
import type { Appointment, DayTimes, Goal, PlanStep } from '../views/goals.ts';
import type { ItemStates, OwnAvatar, Profile, Subject } from '../views/kids.ts';
import type { Lesson, Reference } from '../views/lessons.ts';
import type { MaterialFile } from '../views/material.ts';
import type { SelfRating, Topic } from '../views/topics.ts';
import type { GlossaryTerm, LearningRecord, MissionEntry, Note, SourceNotesFile } from '../views/workspace.ts';

export type KidFiles = {
  'profile.json': Profile;
  'subjects.json': Subject[];
  'appointments.json': Appointment[];
  'learning.json': ItemStates;
  'words.json': Word[];
  'tasks.json': Task[];
  'goals.json': Goal[];
  'plan.json': PlanStep[];
  'material.json': MaterialFile[];
  'days.json': DayTimes;
  'topics.json': Topic[];
  'missions.json': Record<string, MissionEntry>;
  'glossary.json': GlossaryTerm[];
  'sources.json': SourceNotesFile;
  'notes.json': Note[];
  'records.json': LearningRecord[];
  'ratings.json': Record<string, SelfRating>;
  'lessons.json': Lesson[];
  'references.json': Reference[];
  'avatars.json': OwnAvatar[];
};

export type KidFileName = keyof KidFiles;
