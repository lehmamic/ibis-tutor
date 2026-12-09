// folderRules.ts – The data folder can be changed in the app only when IBIS_HOME does not fix it.
import { KidError } from "../../domain/KidError.ts";
import type { IDataFolderLocation } from "../abstractions/IDataFolderLocation.ts";

export function checkChangeable(location: IDataFolderLocation): void {
  if (location.fixed) throw new KidError("Der Datenordner ist mit IBIS_HOME fest eingestellt.");
}
