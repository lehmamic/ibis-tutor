// PickFolder.ts – The parents pick a new data folder in the system's dialog; the answer says whether it holds Ibis data.
import { z } from 'zod';

import type { FolderCheck } from '../../abstractions/IDataFolderLocation.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { checkChangeable } from '../folderRules.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const PickFolderCommand = defineCommand<FolderCheck | null>()('PickFolder', schema, { access: 'parents' });

export class PickFolderCommandHandler implements RequestHandler<Input, FolderCheck | null> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<FolderCheck | null> {
    checkChangeable(this.deps.location);
    const picked = await this.deps.app.pickFolder();
    return picked ? this.deps.location.checkTarget(picked) : null;
  }
}
