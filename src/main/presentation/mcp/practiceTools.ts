import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { chooseSubjectArgs, ChooseSubjectCommand } from '../../application/ibis/commands/ChooseSubject.ts';
import { finishSessionArgs, FinishSessionCommand } from '../../application/ibis/commands/FinishSession.ts';
import { practiceSayArgs, PracticeSayCommand } from '../../application/ibis/commands/PracticeSay.ts';
import { showSolutionArgs, ShowSolutionCommand } from '../../application/ibis/commands/ShowSolution.ts';
import { showTaskArgs, ShowTaskCommand } from '../../application/ibis/commands/ShowTask.ts';
import { showVariantArgs, ShowVariantCommand } from '../../application/ibis/commands/ShowVariant.ts';
import { getLearnerArgs, GetLearnerQuery } from '../../application/ibis/queries/GetLearner.ts';
import { listPracticeTasksArgs, ListPracticeTasksQuery } from '../../application/ibis/queries/ListPracticeTasks.ts';
import { listPracticeWordsArgs, ListPracticeWordsQuery } from '../../application/ibis/queries/ListPracticeWords.ts';
import { toolMaker, type ToolSession } from './toolMaker.ts';

export function registerPracticeTools(server: McpServer, session: ToolSession, ibis: Mediator): void {
  const tool = toolMaker(server);
  const own = { kidId: session.kidId, token: session.token };

  tool(
    'get_learner',
    "The kid's profile, subjects (level, stumbling blocks, number of tasks and words, due words), exams in the next 4 weeks and the last sessions. Call it first.",
    getLearnerArgs,
    (args) => ibis.send(GetLearnerQuery, { ...own, args }),
  );

  tool(
    'choose_subject',
    'Pick the subject of this session. Only needed when no subject was given at the start. Use an id from get_learner.',
    chooseSubjectArgs,
    (args) => ibis.send(ChooseSubjectCommand, { ...own, args }),
  );

  tool(
    'list_tasks',
    'Approved tasks of the subject: id, topic, level (1–5), kind, question, and how often they were answered right or wrong in the last sessions.',
    listPracticeTasksArgs,
    (args) => ibis.send(ListPracticeTasksQuery, { ...own, args }),
  );

  tool(
    'list_due_words',
    'Flashcard words of the subject that are due today (spaced repetition), lowest box first. `box` is null for new words.',
    listPracticeWordsArgs,
    (args) => ibis.send(ListPracticeWordsQuery, { ...own, args }),
  );

  tool(
    'show_task',
    "Put one approved task (taskId) or one flashcard (wordId) on the kid's screen. It replaces the task shown before. Returns the solution for you: never tell it to the kid before the task is over. While the kid reads a shown solution, the task waits until they press «Weiter» (the result says held).",
    showTaskArgs,
    (args) => ibis.send(ShowTaskCommand, { ...own, args }),
  );

  tool(
    'show_variant',
    'Put a variant of an approved task on the screen: same kind and topic, new numbers or a new sentence, no picture. Solve and check it yourself first. For kind choice, solutions[0] must be one of the choices. question is a list of parts: text, or {big} for the important part.',
    showVariantArgs,
    (args) => ibis.send(ShowVariantCommand, { ...own, args }),
  );

  tool(
    'say',
    'Show a message from Ibis in the speech bubble. German, Swiss spelling, at most 3 short sentences. This is the only way to talk to the kid.',
    practiceSayArgs,
    (args) => ibis.send(PracticeSayCommand, { ...own, args }),
  );

  tool(
    'show_solution',
    'Show the solution and the explanation of the task on the screen. The task is over then. Put your explanation of the mistake in note (1–2 sentences): it stays next to the task until the kid presses «Weiter». Do not send several say after it.',
    showSolutionArgs,
    (args) => ibis.send(ShowSolutionCommand, { ...own, args }),
  );

  tool(
    'finish_session',
    "End the session: saves stars and results and shows the end screen. summary: 2–3 sentences for the parents. level: the subject's new level, if it should change (at most one step).",
    finishSessionArgs,
    (args) => ibis.send(FinishSessionCommand, { ...own, args }),
  );
}
