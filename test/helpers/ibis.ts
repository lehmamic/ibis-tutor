import type { Mediator, RequestType } from '../../src/main/application/abstractions/Mediator.ts';
import type { IbisFormAnswer, PracticeStart, TutorAction } from '../../src/shared/contracts/inputs.ts';

// Why imported late: the composition root reads IBIS_HOME, which useTempIbisHome sets first.
const root = () => import('../../src/main/presentation/compositionRoot.ts');

const as = async (actor: 'kid' | 'ibis' | 'app'): Promise<Mediator> => (await root()).mediatorFor(actor);

export async function startPractice(kidId: string, start: PracticeStart): Promise<string> {
  const { StartIbisPracticeCommand } = await import('../../src/main/application/ibis/commands/StartIbisPractice.ts');
  return (await as('kid')).send(StartIbisPracticeCommand, { kidId, start });
}

export async function act(kidId: string, action: TutorAction): Promise<true> {
  const { ActInPracticeCommand } = await import('../../src/main/application/ibis/commands/ActInPractice.ts');
  return (await as('kid')).send(ActInPracticeCommand, { kidId, action });
}

export async function answerForm(kidId: string, answer: IbisFormAnswer): Promise<true> {
  const { AnswerIbisFormCommand } = await import('../../src/main/application/ibis/commands/AnswerIbisForm.ts');
  return (await as('kid')).send(AnswerIbisFormCommand, { kidId, answer });
}

export async function tool<I, R, A>(
  type: RequestType<I, R, { kidId: string; token: string; args: A }>,
  episode: { kidId: string; token: string },
  args: A,
): Promise<R> {
  return (await as('ibis')).send(type, { kidId: episode.kidId, token: episode.token, args });
}

export async function recover(kidId: string): Promise<boolean> {
  const { FinishPracticeCommand } = await import('../../src/main/application/practice/commands/FinishPractice.ts');
  return !!(await (await as('app')).send(FinishPracticeCommand, { kidId, kind: 'ibis', recovered: true }))?.total;
}
