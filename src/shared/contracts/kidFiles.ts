import type { Task, Word } from '../views/content.ts';
import type { Appointment, DayTimes, Goal, PlanStep } from '../views/goals.ts';
import type { Cards, Profile, Subject } from '../views/kids.ts';
import type { MaterialFile } from '../views/material.ts';
import type { Topic } from '../views/topics.ts';

export type KidFiles = {
  'profile.json': Profile;
  'subjects.json': Subject[];
  'appointments.json': Appointment[];
  'flashcards.json': Cards;
  'words.json': Word[];
  'tasks.json': Task[];
  'goals.json': Goal[];
  'plan.json': PlanStep[];
  'material.json': MaterialFile[];
  'days.json': DayTimes;
  'topics.json': Topic[];
};

export type KidFileName = keyof KidFiles;
