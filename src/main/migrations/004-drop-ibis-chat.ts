// v3 → v4: The Ibis panel no longer keeps its messages across app starts. Every start begins with an
// empty panel and the greeting; what Ibis remembers is in the journal, the plan and the events.
// So kids/<id>/ibis-chat.json is not used any more and goes away.
// Shipped with 1.0.0-alpha.5. Never change this file; a fix is a new migration.
//
// Safe to run twice: a file that is already gone is fine.

import fs from "node:fs/promises";
import path from "node:path";
import type { Migration } from "./runner.ts";

export const dropIbisChat: Migration = {
  version: 4,
  name: "remove ibis-chat.json: the Ibis panel starts empty at every app start",
  async run({ home, log }) {
    let kids: string[];
    try { kids = await fs.readdir(path.join(home, "kids")); } catch { return; } // no kids yet
    for (const kid of kids) {
      if (!/^[a-z0-9-]+$/.test(kid)) continue;
      const file = path.join(home, "kids", kid, "ibis-chat.json");
      try { await fs.rm(file); log(`kids/${kid}/ibis-chat.json removed`); } catch { /* not there */ }
    }
  },
};
