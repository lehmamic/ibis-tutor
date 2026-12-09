// exceptions.ts – Old code that may still break a layer rule. This list may only shrink.
//
// Each entry names a file that still breaks the rule, one line per file. When code moves, remove its entry:
// test/architecture.test.ts fails on an entry that no longer breaks its rule. Never add an entry for new
// code; build it in the right layer instead.
import type { Exceptions } from "./imports.ts";

export const EXCEPTIONS: Exceptions = {};
