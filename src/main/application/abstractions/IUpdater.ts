import type { UpdateChannel } from '../../../shared/contracts/settings.ts';
import type { UpdateView } from '../../../shared/views/settings.ts';

export interface IUpdater {
  view(): UpdateView;
  checkNow(): Promise<UpdateView>;
  setAuto(on: boolean): Promise<UpdateView>;
  setChannel(channel: UpdateChannel): Promise<UpdateView>;
  install(blocker: () => string | null): Promise<void>;
}

export interface IUpdates {
  // Why null while the data folder is missing: the update settings cannot be saved then.
  current(): IUpdater | null;
}
