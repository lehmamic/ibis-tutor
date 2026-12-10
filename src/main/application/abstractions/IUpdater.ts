// IUpdater.ts – The app updates itself from the GitHub releases. null while the data folder is missing (the
// settings cannot be saved).
import type { UpdateChannel } from '../../../shared/contracts/settings.ts';
import type { UpdateView } from '../../../shared/views/settings.ts';

export interface IUpdater {
  view(): UpdateView;
  checkNow(): Promise<UpdateView>;
  setAuto(on: boolean): Promise<UpdateView>;
  setChannel(channel: UpdateChannel): Promise<UpdateView>;
  install(): Promise<void>;
}

export interface IUpdates {
  current(): IUpdater | null;
}
