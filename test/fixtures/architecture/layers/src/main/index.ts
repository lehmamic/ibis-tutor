import { legacy } from "./legacy.ts";
import { wire } from "./presentation/compositionRoot.ts";

export const start = () => [legacy, wire];
