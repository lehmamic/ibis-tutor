import type { ListenView } from '../../../shared/views/languages.ts';
import type { Practice } from '../../domain/practice/Practice.ts';

// Why no transcript in a test: it would be the solution of a task the child may still meet again.
export function listenPart(practice: Practice): { listen?: ListenView } {
  const listen = practice.current?.task.listen;
  if (!listen) return {};
  const { playsLeft } = practice;
  const transcript = practice.info.mode === 'test' ? undefined : practice.transcript;
  return {
    listen: {
      lang: listen.lang,
      ...(listen.title ? { title: listen.title } : {}),
      ...(playsLeft === undefined ? {} : { playsLeft }),
      ...(transcript ? { transcript: { lang: transcript.lang, lines: transcript.lines } } : {}),
    },
  };
}
