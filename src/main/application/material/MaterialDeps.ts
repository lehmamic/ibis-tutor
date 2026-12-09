// MaterialDeps.ts – What the material, subject and worksheet use cases need: the stores, Claude's jobs, the window
// (it loads again when a job is done), opening a PDF, the event log and who sends the request.
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { IEventLog } from "../abstractions/IEventLog.ts";
import type { IFileOpener } from "../abstractions/IFiles.ts";
import type { IJobs } from "../abstractions/IJobs.ts";
import type { IMaterialStore } from "../abstractions/IMaterialStore.ts";
import type { ISubjects } from "../abstractions/ISubjects.ts";
import type { IWindow } from "../abstractions/IWindow.ts";
import type { IWorksheets } from "../abstractions/IWorksheets.ts";

export type MaterialDeps = {
  material: IMaterialStore;
  subjects: ISubjects;
  worksheets: IWorksheets;
  jobs: IJobs;
  window: IWindow;
  files: IFileOpener;
  events: IEventLog;
  actor: ICurrentActor;
};
