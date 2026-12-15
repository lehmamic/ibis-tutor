import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { CancelJobCommand } from '../../application/jobs/commands/CancelJob.ts';
import { DecideJobCommand } from '../../application/jobs/commands/DecideJob.ts';
import { RetryJobCommand } from '../../application/jobs/commands/RetryJob.ts';
import { GetJobTimingsQuery } from '../../application/jobs/queries/GetJobTimings.ts';
import { fields, id, type Register } from './channels.ts';

export function registerJobChannels(register: Register, mediator: Mediator, decided: () => void): void {
  register('inbox:decide', async (kidId, jobId, approve, newSubject, kidMayOpen) => {
    const subject = newSubject === undefined || newSubject === null ? undefined : fields(newSubject);
    await mediator.send(DecideJobCommand, {
      kidId: id(kidId),
      jobId: String(jobId),
      approve: approve === true,
      newSubject: subject,
      kidMayOpen: kidMayOpen === true,
    });
    decided();
    return true;
  });
  register('inbox:retry', (kidId, jobId) => mediator.send(RetryJobCommand, { kidId: id(kidId), jobId: String(jobId) }));
  register('inbox:cancel', (kidId, jobId) =>
    mediator.send(CancelJobCommand, { kidId: id(kidId), jobId: String(jobId) }),
  );
  register('inbox:timings', () => mediator.send(GetJobTimingsQuery, {}));
}
