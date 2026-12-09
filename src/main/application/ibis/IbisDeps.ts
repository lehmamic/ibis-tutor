// IbisDeps.ts – What the Ibis use cases need: the panel and the running conversations, and what there is to practise.
import type { IContentLibrary } from "../abstractions/IContentLibrary.ts";
import type { IIbisSessions } from "../abstractions/IIbisSessions.ts";

export type IbisDeps = {
  ibis: IIbisSessions;
  library: IContentLibrary;
};
