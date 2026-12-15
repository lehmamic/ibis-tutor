import type { IAppMode } from '../abstractions/IAppMode.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IFigureImages } from '../abstractions/IFigureImages.ts';
import type { IIbisSessions } from '../abstractions/IIbisSessions.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IKidStore } from '../abstractions/IKidStore.ts';
import type { IMaterialStore } from '../abstractions/IMaterialStore.ts';
import type { IRepresentationLibrary } from '../abstractions/IRepresentationLibrary.ts';

export type RepresentationDeps = {
  library: IRepresentationLibrary;
  images: IFigureImages;
  sessions: Pick<IIbisSessions, 'job'>;
  jobs: IJobRepository;
  content: IContentRepository;
  material: IMaterialStore;
  kids: Pick<IKidStore, 'list'>;
  mode: Pick<IAppMode, 'isAdults'>;
  actor: ICurrentActor;
  clock: IClock;
};
