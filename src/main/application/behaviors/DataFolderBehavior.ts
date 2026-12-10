import { KidError } from '../../domain/KidError.ts';
import type { IDataFolder } from '../abstractions/IDataFolder.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export const FOLDER_MISSING = 'Der Datenordner fehlt.';
export const FOLDER_MOVING = 'Ibis Tutor zieht gerade in einen anderen Ordner um.';

export class DataFolderBehavior implements Behavior {
  private readonly folder: IDataFolder;

  constructor(folder: IDataFolder) {
    this.folder = folder;
  }

  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    if (type.folder === 'none') return next(input);
    // Why: a request while the folder is missing would make a new, empty folder there, and a change while it moves
    // would stay in the old one.
    if (this.folder.missing) return Promise.reject(new KidError(FOLDER_MISSING));
    if (this.folder.moving && type.kind === 'command') return Promise.reject(new KidError(FOLDER_MOVING));
    return next(input);
  }
}
