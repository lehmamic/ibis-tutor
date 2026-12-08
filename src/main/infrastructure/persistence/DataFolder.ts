// DataFolder.ts – The state of the data folder for the DataFolder behavior and for the IPC channels that are not
// moved to the mediator yet (index.ts, handle()).
import { HOME_CHOICE } from "../../storage.ts";
import type { IDataFolder } from "../../application/abstractions/IDataFolder.ts";

let moving = false;

export const dataFolder: IDataFolder & { setMoving(value: boolean): void } = {
  get missing() {
    return Boolean(HOME_CHOICE.missing);
  },
  get moving() {
    return moving;
  },
  setMoving(value: boolean) {
    moving = value;
  },
};
