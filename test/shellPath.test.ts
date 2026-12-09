// shellPath.test.ts – The finished app finds "claude" even when the Finder gave it a short PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { fixPath } from "../src/main/infrastructure/claude/shellPath.ts";

test("fixPath keeps the old folders and adds the usual install folders", { skip: process.platform === "win32" }, () => {
  const env: NodeJS.ProcessEnv = { PATH: "/usr/bin:/bin", SHELL: "/bin/sh" };
  fixPath(env);
  const parts = env.PATH!.split(":");
  assert.deepEqual(parts.slice(0, 2), ["/usr/bin", "/bin"]);
  assert.ok(parts.includes(path.join(os.homedir(), ".local/bin")));
  assert.equal(new Set(parts).size, parts.length, "no folder twice");
});

test("fixPath survives a shell that does not exist", { skip: process.platform === "win32" }, () => {
  const env: NodeJS.ProcessEnv = { PATH: "/usr/bin", SHELL: "/does/not/exist" };
  fixPath(env);
  assert.ok(env.PATH!.startsWith("/usr/bin:"));
});
