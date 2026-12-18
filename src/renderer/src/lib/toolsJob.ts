import { type ToolsJobError, type ToolsView } from '../../../shared/views/setup.ts';

export const pythonInstalling = (view: ToolsView | null): boolean => view?.job?.kind === 'python' && view.job.running;

const JOB_ERRORS: Record<ToolsJobError, (program: string) => string> = {
  installFailed: () => 'Die Installation hat nicht geklappt. Ist der Computer mit dem Internet verbunden?',
  notFoundAfterInstall: (program) =>
    `Die Installation lief durch, aber ${program} ist nicht zu finden. Starte Ibis Tutor neu.`,
  updateFailed: () => 'Die Aktualisierung hat nicht geklappt. Ist der Computer mit dem Internet verbunden?',
  stillTooOld: (program) => `${program} ist immer noch zu alt. Versuch es im Terminal.`,
  programGone: (program) => `${program} ist nicht zu finden.`,
  loginNotArrived: () => 'Die Anmeldung ist nicht angekommen. Versuch es nochmals.',
  loginFailed: () => 'Die Anmeldung hat nicht geklappt. Versuch es nochmals.',
  pythonNotStarting: () => 'Die Pakete sind installiert, aber Python startet nicht. Versuch es nochmals.',
  tooSlow: () => 'Das hat zu lange gedauert. Versuch es nochmals oder im Terminal.',
  cancelled: () => 'Abgebrochen.',
};

export const jobErrorText = (error: ToolsJobError, program: string): string => JOB_ERRORS[error](program);
