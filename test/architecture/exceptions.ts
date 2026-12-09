// exceptions.ts – Old code that may still break a layer rule. This list may only shrink.
//
// Each entry names a file that still breaks the rule, one line per file. When code moves (CA 5–8), remove its entry:
// test/architecture.test.ts fails on an entry that no longer breaks its rule. Never add an entry for new
// code; build it in the right layer instead.
import type { Exceptions } from "./imports.ts";

export const EXCEPTIONS: Exceptions = {
  // Files of the main process that are not in a layer yet.
  "main-in-layer": [
    "src/main/adultProfile.ts",
    "src/main/claude.ts",
    "src/main/clean.ts",
    "src/main/errors.ts",
    "src/main/goals.ts",
    "src/main/ibis/episode.ts",
    "src/main/ibis/host.ts",
    "src/main/ibis/index.ts",
    "src/main/ibis/library.ts",
    "src/main/ibis/practice.ts",
    "src/main/ibis/practiceTools.ts",
    "src/main/ibis/prompts.ts",
    "src/main/ibis/server.ts",
    "src/main/ibis/talk.ts",
    "src/main/ibis/talkTools.ts",
    "src/main/ibis/toolMaker.ts",
    "src/main/ibis/transcript.ts",
    "src/main/learning.ts",
    "src/main/location.ts",
    "src/main/material.ts",
    "src/main/mathShell.ts",
    "src/main/migrations/001-data-folder-ibis-tutor.ts",
    "src/main/migrations/002-settings-mode-kids.ts",
    "src/main/migrations/003-adult-profile.ts",
    "src/main/migrations/004-drop-ibis-chat.ts",
    "src/main/migrations/005-topics.ts",
    "src/main/migrations/006-sheet-topics.ts",
    "src/main/migrations/007-material-files.ts",
    "src/main/migrations/index.ts",
    "src/main/migrations/runner.ts",
    "src/main/password.ts",
    "src/main/plugin.ts",
    "src/main/settings.ts",
    "src/main/shellPath.ts",
    "src/main/storage.ts",
    "src/main/subjects.ts",
    "src/main/tools.ts",
    "src/main/toolsEngine.ts",
    "src/main/topics.ts",
    "src/main/updateEngine.ts",
    "src/main/updates.ts",
    "src/main/worksheetCheck.ts",
    "src/main/worksheets.ts",
  ],
};
