import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { checkChangeable } from '../folderRules.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({
  folder: z.string().min(1),
  how: z.unknown().transform((v) => (v === 'copy' ? 'copy' : 'use')),
});
type Input = z.output<typeof schema>;

export const MoveFolderCommand = defineCommand<true>()('MoveFolder', schema, { access: 'parents' });

export class MoveFolderCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    const { location, settings, password } = this.deps;
    checkChangeable(location);
    // Why: nothing may write into the old folder while it is copied, so Claude's jobs must be done and Ibis stops.
    if (input.how === 'copy' && this.deps.jobs.busyJobs() > 0)
      throw new KidError('Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals.');
    location.setMoving(true);
    this.deps.ibis.stopAll();
    try {
      const target = await location.checkTarget(input.folder, true);
      // Why: the fingerprint guards «Standardordner verwenden» if the target folder goes missing.
      const lock =
        input.how === 'use' && target.ibisData
          ? (await settings.modeIn(target.path)) === 'adults'
            ? null
            : await location.lockIn(target.path)
          : settings.isAdults()
            ? null
            : await password.fingerprint();
      await location.change(input.folder, input.how, lock);
    } catch (e) {
      location.setMoving(false);
      throw e;
    }
    this.deps.app.restart(400);
    return true;
  }
}
