// DataFolder.ts – Where the data folder is (storage.ts reads the choice once at start) and how it moves to another
// one (location.ts). The DataFolder behavior asks it whether the folder is missing or moving.
import path from 'node:path';

import type { FolderCheck, IDataFolderLocation } from '../../application/abstractions/IDataFolderLocation.ts';
import { changeHome, checkTarget, chosenLock, forgetChosenHome, LOCATION_FILE, refreshLock } from './location.ts';
import { HOME, HOME_CHOICE, readJson } from './storage.ts';

let moving = false;

export const dataFolder: IDataFolderLocation = {
  home: HOME,
  fixed: HOME_CHOICE.source === 'env',
  get missing() {
    return Boolean(HOME_CHOICE.missing);
  },
  get moving() {
    return moving;
  },
  setMoving(value: boolean) {
    moving = value;
  },
  chosenLock: () => chosenLock(),
  refreshLock: (fingerprint) => refreshLock(fingerprint),
  forgetChosen: () => forgetChosenHome(),
  checkTarget: (folder, confirmed): Promise<FolderCheck> => checkTarget(HOME, folder, confirmed),
  async change(folder, how, lock) {
    await changeHome(HOME, folder, how, LOCATION_FILE, lock);
  },
  lockIn: (folder) => readJson(path.join(folder, 'parents.json'), null),
};
