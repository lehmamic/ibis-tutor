import type { IDataFolder } from '../abstractions/IDataFolder.ts';
import type { IJobs } from '../abstractions/IJobs.ts';
import { FOLDER_MOVING } from '../behaviors/DataFolderBehavior.ts';
import { JOBS_BUSY } from '../jobs/jobsBusy.ts';

export function installBlocker(jobs: Pick<IJobs, 'busyJobs'>, folder: Pick<IDataFolder, 'moving'>): string | null {
  if (jobs.busyJobs() > 0) return JOBS_BUSY;
  return folder.moving ? FOLDER_MOVING : null;
}
