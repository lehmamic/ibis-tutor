// GetSettings.test.ts – The settings through the real behaviors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GetSettingsQuery } from "./GetSettings.ts";
import { appMediator } from "../../../../../test/fakes/app.ts";

test("the settings answer while the data folder is missing", async () => {
  const w = appMediator();
  w.folder.missing = true;
  const view = await w.mediator.send(GetSettingsQuery, {});
  assert.equal(view.dataFolderMissing, true);
  assert.equal(view.mode, "kids");
});
