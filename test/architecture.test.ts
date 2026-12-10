// architecture.test.ts – The layer rules (ADR-001) and the use case conventions (ADR-002) as tests.
// Why each rule exists: docs/architecture.md, "Architecture rules".
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import {
  applyExceptions,
  findImports,
  findViolations,
  formatViolations,
  importSpecifiers,
  listSources,
  RULES,
} from "./architecture/imports.ts";
import { EXCEPTIONS } from "./architecture/exceptions.ts";
import { checkConventions, checkEventHandlers, checkUnitOfWork } from "./architecture/conventions.ts";
import { Entity } from "../src/main/domain/Entity.ts";
import type { DomainEvent } from "../src/main/domain/DomainEvent.ts";
import { FALLBACK as DOMAIN_FALLBACK, KidError, messageFor } from "../src/main/domain/KidError.ts";
import { FALLBACK, forKid } from "../src/main/presentation/ipc/errors.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const FIXTURES = path.join(import.meta.dirname, "fixtures", "architecture");

test("the code keeps the layer rules, apart from the exception list", () => {
  const { open } = applyExceptions(findViolations(ROOT), EXCEPTIONS);
  assert.equal(open.length, 0, `New code breaks a layer rule:\n${formatViolations(open)}`);
});

test("the exception list has no stale entries", () => {
  const { stale } = applyExceptions(findViolations(ROOT), EXCEPTIONS);
  const list = stale.map((s) => `- [${s.rule}] ${s.entry}`).join("\n");
  assert.equal(stale.length, 0, `These entries no longer break their rule, remove them from the exception list:\n${list}`);
});

test("the exception list only names known rules", () => {
  const ids = new Set(RULES.map((r) => r.id));
  assert.deepEqual(Object.keys(EXCEPTIONS).filter((rule) => !ids.has(rule)), []);
});

test("every layer rule catches its violation in the fixture tree", () => {
  const found = findViolations(path.join(FIXTURES, "layers"))
    .map((v) => `${v.rule}: ${v.file}${v.target ? ` -> ${v.target}` : ""}`)
    .sort();
  assert.deepEqual(found, [
    "application-inward: src/main/application/goals/commands/RenameGoal.ts -> electron",
    "application-inward: src/main/application/goals/commands/RenameGoal.ts -> node:fs",
    "application-inward: src/main/application/goals/commands/RenameGoal.ts -> src/main/infrastructure/Files.ts",
    "domain-no-io: src/main/domain/Clock.ts -> node:fs",
    "domain-no-io: src/main/domain/Goal.ts -> path",
    "domain-no-layers: src/main/domain/Goal.ts -> src/main/infrastructure/Files.ts",
    "infrastructure-no-presentation: src/main/infrastructure/Files.ts -> src/main/presentation/ipc.ts",
    "main-in-layer: src/main/legacy.ts",
    "presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts",
    "presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts",
    "presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts",
    "presentation-mediator-only: src/main/presentation/badHandler.ts -> src/main/application/goals/commands/RenameGoal.ts",
    "presentation-mediator-only: src/main/presentation/ipc.ts -> src/main/domain/Topic.ts",
    "presentation-mediator-only: src/main/presentation/ipc.ts -> src/main/infrastructure/Files.ts",
    "renderer-contracts-only: src/renderer/src/App.ts -> src/main/domain/Topic.ts",
    "renderer-contracts-only: src/renderer/src/App.ts -> src/shared/types.ts",
    "shared-in-folder: src/shared/types.ts",
    "shared-standalone: src/shared/types.ts -> src/main/domain/Topic.ts",
  ]);
});

test("an exception excuses only its own file and reports stale entries", () => {
  const rule = "renderer-contracts-only";
  const why = "test";
  const violations = [
    { rule, file: "src/renderer/src/Old.tsx", target: "src/shared/types.ts", why },
    { rule, file: "src/renderer/src/New.tsx", target: "src/shared/types.ts", why },
  ];
  const { open, stale } = applyExceptions(violations, { [rule]: ["src/renderer/src/Old.tsx", "src/renderer/src/Moved.tsx"] });
  assert.deepEqual(
    open.map((v) => v.file),
    ["src/renderer/src/New.tsx"],
  );
  assert.deepEqual(stale, [{ rule, entry: "src/renderer/src/Moved.tsx" }]);
});

test("an exception never names an import target", () => {
  const { stale } = applyExceptions(findViolations(path.join(FIXTURES, "layers")), {
    "renderer-contracts-only": ["src/shared/types.ts"],
  });
  assert.deepEqual(stale, [{ rule: "renderer-contracts-only", entry: "src/shared/types.ts" }]);
});

test("the scanner finds every import form and skips comments and strings", () => {
  const source = [
    'import a from "./a.ts";',
    "import type {",
    "  B,",
    '} from "./b.ts";',
    'import * as c from "c";',
    'import d, { e } from "@scope/d/sub";',
    'export * from "./f.ts";',
    'export { g } from "./g.ts";',
    'export type { H } from "./h.ts";',
    'import "./side.ts";',
    'const lazy = () => import("./lazy.ts");',
    '// import x from "./comment.ts";',
    '/* import y from "./block.ts"; */',
    'const url = "https://example.com"; const s = \'import z from "./string.ts"\';',
    "const t = `import w from './template.ts'`;",
    "const r = /['\"`]/; const meta = import.meta.url;",
  ].join("\n");
  assert.deepEqual(importSpecifiers(source), [
    "./a.ts",
    "./b.ts",
    "c",
    "@scope/d/sub",
    "./f.ts",
    "./g.ts",
    "./h.ts",
    "./side.ts",
    "./lazy.ts",
  ]);
});

test("the scanner reads the imported names", () => {
  const source = [
    'import a, { type B, C as D } from "./a.ts";',
    'import * as ns from "./ns.ts";',
    'export { E } from "./e.ts";',
    'export * from "./all.ts";',
    'import "./side.ts";',
    'const lazy = () => import("./lazy.ts");',
  ].join("\n");
  assert.deepEqual(findImports(source), [
    { specifier: "./a.ts", names: ["B", "C", "default"] },
    { specifier: "./ns.ts", names: ["*"] },
    { specifier: "./e.ts", names: ["E"] },
    { specifier: "./all.ts", names: ["*"] },
    { specifier: "./side.ts", names: [] },
    { specifier: "./lazy.ts", names: ["*"] },
  ]);
});

test("the scanner finds imports after a regex and after quotes in JSX text", () => {
  const after = (code: string) => importSpecifiers(`${code}\nconst load = () => import("../domain/Topic.ts");`);
  assert.deepEqual(after("const f = (c: string) => { return /`/.test(c); };"), ["../domain/Topic.ts"]);
  assert.deepEqual(after("const g = (c: unknown) => typeof /'/;"), ["../domain/Topic.ts"]);
  assert.deepEqual(after("const p = <p>Gib's mir</p>;"), ["../domain/Topic.ts"]);
  assert.deepEqual(after("const q = <p>A lone ` backtick</p>;"), ["../domain/Topic.ts"]);
  assert.deepEqual(after('const url = "https://x";'), ["../domain/Topic.ts"]);
  assert.deepEqual(after("const half = total / 2; const rest = 4 / half;"), ["../domain/Topic.ts"]);
});

// A plain line grep for static imports, as a cross-check: if the scanner masks too much, this fails.
const LINE_IMPORT = /^(?:(?:import|export)\b.*?\bfrom|\}\s*from|import)\s*["']([^"']+)["']/;

test("the scanner finds every static import a line grep finds in src", () => {
  const missed = listSources(ROOT).flatMap((file) => {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    const found = new Set(importSpecifiers(text));
    return text
      .split("\n")
      .map((line) => line.match(LINE_IMPORT)?.[1])
      .filter((specifier): specifier is string => specifier !== undefined && !found.has(specifier))
      .map((specifier) => `${file}: ${specifier}`);
  });
  assert.deepEqual(missed, []);
});

test("use cases follow the naming conventions", async () => {
  assert.deepEqual(await checkConventions(path.join(ROOT, "src", "main", "application")), []);
});

test("the convention check passes a good command and query and fails broken ones", async () => {
  const check = (name: string) => checkConventions(path.join(FIXTURES, "conventions", name));
  assert.deepEqual(await check("good"), []);
  assert.deepEqual(await check("missing-handler"), [
    "goals/commands/RenameGoal.ts: exports no RenameGoalCommandHandler with a handle method",
  ]);
  assert.deepEqual(await check("missing-schema"), ["goals/commands/RenameGoal.ts: RenameGoalCommand.schema is not a zod schema"]);
  assert.deepEqual(await check("not-zod"), ["goals/commands/RenameGoal.ts: RenameGoalCommand.schema is not a zod schema"]);
  assert.deepEqual(await check("wrong-name"), [
    "goals/commands/RenameGoal.ts: exports no RenameGoalCommand",
    "goals/commands/RenameGoal.ts: exports no RenameGoalCommandHandler with a handle method",
  ]);
  assert.deepEqual(await check("wrong-request-name"), ['goals/commands/RenameGoal.ts: RenameGoalCommand.name must be "RenameGoal"']);
  assert.deepEqual(await check("wrong-kind"), ['goals/queries/GoalList.ts: GoalListQuery.kind must be "query"']);
  assert.deepEqual(await check("no-entry"), ["goals/commands/RenameGoal: the folder needs RenameGoal.ts or index.ts"]);
});

test("commands save and raise their events through the unit of work; each aggregate file has one writer", () => {
  assert.deepEqual(checkUnitOfWork(path.join(ROOT, "src", "main")), []);
});

test("the unit of work check catches hand-written events, a skip without reason and a second writer", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ibis-uow-"));
  const put = (file: string, text: string) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  put("application/goals/commands/A.ts", 'import type { IEventLog } from "../../abstractions/IEventLog.ts";\nawait this.deps.events.write(kidId, [e]);\n');
  put("application/goals/commands/B.ts", 'export const B = defineCommand()("B", schema, { unitOfWork: false });\n');
  put("application/ibis/commands/C.ts", '// shows a form\nexport const C = defineCommand()("C", schema, { unitOfWork: false });\n');
  put("application/ibis/commands/D.ts", '// No UnitOfWork: only the panel.\nexport const D = defineCommand()("D", schema, { unitOfWork: false });\n');
  put("application/behaviors/UnitOfWorkBehavior.ts", 'import type { IEventLog } from "../abstractions/IEventLog.ts";\nawait this.events.write(kidId, events);\n');
  put("infrastructure/kids/FileKidStore.ts", 'await writeKidFile(kidId, "subjects.json", []);\n');
  put("infrastructure/persistence/migrations/001-x.ts", 'await writeKidFile(kidId, "material.json", []);\n');
  assert.deepEqual(checkUnitOfWork(dir).sort(), [
    "application/goals/commands/A.ts: uses IEventLog; events go through the unit of work (raise them on an aggregate)",
    "application/goals/commands/A.ts: writes events by hand; raise them on an aggregate",
    "application/goals/commands/B.ts: skips the unit of work; only Ibis' own commands may (application/ibis/commands/)",
    'application/ibis/commands/C.ts: skips the unit of work without a comment above that says why ("No UnitOfWork: …")',
    "infrastructure/kids/FileKidStore.ts: writes subjects.json; only infrastructure/persistence/JsonSubjectRepository.ts may",
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("domain event handlers live in application/<aggregate>/eventHandlers/", () => {
  const { handlers, problems } = checkEventHandlers(path.join(ROOT, "src", "main"));
  assert.deepEqual(problems, []);
  assert.ok(handlers.includes("GoalsFollowTopicMerge") && handlers.includes("ContentFollowsTopicMerge"), `found ${handlers.join(", ")}`);
});

test("the event handler check catches a misplaced handler and a file that is no handler", () => {
  const check = (name: string) => checkEventHandlers(path.join(FIXTURES, "eventHandlers", name)).problems;
  assert.deepEqual(check("good"), []);
  assert.deepEqual(check("misplaced"), [
    "application/topics/commands/GoalsFollowTopicMerge.ts: GoalsFollowTopicMerge implements IDomainEventHandler but is not in application/<aggregate>/eventHandlers/",
  ]);
  assert.deepEqual(check("not-a-handler"), ["application/topics/eventHandlers/helper.ts: lives in eventHandlers/ but implements no IDomainEventHandler"]);
});

class Goal extends Entity {
  constructor(id: string) {
    super(id);
  }

  rename(name: string) {
    this.raise({ type: "GoalRenamed", name } as DomainEvent);
  }
}

class Topic extends Entity {
  constructor(id: string) {
    super(id);
  }
}

test("an entity hands out its raised events once", () => {
  const goal = new Goal("g1");
  goal.rename("Brüche");
  goal.rename("Dezimalzahlen");
  assert.deepEqual(
    goal.takeEvents().map((e) => e.type),
    ["GoalRenamed", "GoalRenamed"],
  );
  assert.deepEqual(goal.takeEvents(), []);
});

test("entities are equal by type and id", () => {
  assert.equal(new Goal("a").equals(new Goal("a")), true);
  assert.equal(new Goal("a").equals(new Goal("b")), false);
  assert.equal(new Goal("a").equals(new Topic("a")), false);
  assert.equal(new Goal("a").equals(undefined), false);
});

test("the window shows a domain KidError's message and FALLBACK for other errors", () => {
  assert.equal(FALLBACK, DOMAIN_FALLBACK);
  assert.equal(forKid(new KidError("Wähle ein Datum in der Zukunft.")), "Wähle ein Datum in der Zukunft.");
  assert.equal(forKid(new Error("boom")), FALLBACK);
  assert.equal(forKid({ forKid: true, message: "not an error" }), FALLBACK);
  assert.equal(messageFor(new KidError("Kind nicht gefunden")), "Kind nicht gefunden");
  assert.equal(messageFor(new Error("boom")), FALLBACK);
});
