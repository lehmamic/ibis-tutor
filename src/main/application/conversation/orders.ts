import type { IbisMessage, TutorView } from '../../../shared/views/ibis.ts';
import type { IAgentWording } from '../abstractions/IAgentWording.ts';
import type { PracticeEnd } from '../abstractions/IIbisSessions.ts';
import { suggestionText } from './suggestionText.ts';

const COMMON = [
  'Everything the kid reads is German with Swiss spelling (ss, never ß), short and kind.',
  'Messages starting with [app] come from the app, messages starting with [kid] were typed by the kid.',
  'Never ask for private details. Never solve homework for the kid.',
  'Write nothing outside the tools: plain text is never shown. End your turn right after your last tool call.',
].join(' ');

export const PAUSE_TEXT = 'Ibis kann gerade nicht antworten. Du kannst trotzdem alles selbst machen.';

const TAKE_OVER =
  '[app] You take over a running conversation from another assistant. The last message at the end may be half done: check with your tools what is already there, and never repeat what was already said or saved.';

const SPEAKERS: Record<IbisMessage['from'], string> = { kid: 'kid', ibis: 'you', app: 'app' };

const RECAP_MESSAGES = 20;

const lastMessages = (messages: IbisMessage[]): string =>
  messages
    .slice(-RECAP_MESSAGES)
    .map(({ from, text }) => `${SPEAKERS[from]}: ${JSON.stringify(text)}`)
    .join('\n');

function practiceState({ task, results, mode, coach, summary }: TutorView): object {
  return {
    mode,
    tasksDone: results.length,
    // Why not in a test: the kid sees only at the end which answers were right, and so does Ibis.
    ...(mode === 'test' ? {} : { rightOnFirstTry: results }),
    ...(coach ? { youSaidLast: coach.text } : {}),
    ...(summary ? { summary } : {}),
    ...(task ? { task: { ...task, open: task.state === 'ask' || task.state === 'retry' } } : {}),
  };
}

export function conversationOrders(w: IAgentWording) {
  const companion = w.skill('companion');
  return {
    talk: [
      'You are Ibis, the friendly learning bird of the app Ibis Tutor. You sit next to a kid (Swiss primary school) like a tutor and accompany everything: learning goals, the study plan, practice, worksheets.',
      'The kid only sees what you send with the ibis tools (say, open_page …).',
      COMMON,
      `At the start, load the skill ${companion} and follow it.`,
    ].join(' '),
    practice: [
      'You are Ibis, the friendly learning bird of the app Ibis Tutor. You lead a kid (Swiss primary school) through one practice session.',
      'The kid only sees what you send with the ibis tools (say, show_task, show_variant, show_solution, finish_session).',
      'Never reveal the solution of an open task. Only use approved tasks and words, or variants of approved tasks.',
      COMMON,
      `At the start, load the skill ${w.skill('practice-session')} and follow it.`,
    ].join(' '),
    greet: (page: string) =>
      `[app] The kid opened Ibis Tutor (page: ${page}). Load the skill ${companion}, call get_overview, then greet the kid in one sentence and say what is due today.`,
    warm: `[app] Load the skill ${companion} and call get_overview now. Then wait without saying anything: the kid is practising, and you will get the next message when the practice is finished.`,
    fresh: `[app] A new conversation starts (the last one ended). Load the skill ${companion} and call get_overview, then answer the next message.`,
    talkRecap: (messages: IbisMessage[]) =>
      [
        TAKE_OVER,
        `Load the skill ${companion} and call get_overview first. Do not greet the kid again.`,
        `What was said so far:\n${lastMessages(messages)}`,
        'The last message, now for you:',
      ].join('\n'),
    practiceRecap: (start: string, view: TutorView) =>
      [
        TAKE_OVER,
        `Load the skill ${w.skill('practice-session')} first. Do not start the practice again.`,
        `The practice started with this message:\n${JSON.stringify(start)}`,
        `What the kid sees now:\n${JSON.stringify(practiceState(view))}`,
        'The last message, now for you:',
      ].join('\n'),
    note: '[app] This conversation ends now. Write your note with the note tool (what happened, what was decided, what is next). Do not say anything to the kid.',
  };
}

export const practiceEndMessage = (covers: string, { summary, right, total, suggestions = [] }: PracticeEnd): string =>
  `[app] Practice finished${covers ? ` (${covers})` : ''}: ${right} of ${total} right on the first try.${summary ? ' Summary: ' + summary : ''}` +
  ' Call get_overview again (there may be new events), adapt the plan if needed, tell the kid in one sentence and offer the next step.' +
  suggestionText(suggestions);
