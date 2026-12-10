// appHandlers.test.ts – The use cases of kids, parents, settings, material and Ibis' requests, through the real
// behaviors and against fakes: who may do what, the messages the window shows, and what Ibis hears.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMediator, register } from "../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../src/main/application/behaviors/index.ts";
import type { IAccessContext } from "../src/main/application/abstractions/IAccessContext.ts";
import type { IAppMode } from "../src/main/application/abstractions/IAppMode.ts";
import type { IKidStore } from "../src/main/application/abstractions/IKidStore.ts";
import type { KidDeps } from "../src/main/application/kids/KidDeps.ts";
import type { SettingsDeps } from "../src/main/application/settings/SettingsDeps.ts";
import type { MaterialDeps } from "../src/main/application/material/MaterialDeps.ts";
import type { WorksheetDeps } from "../src/main/application/worksheets/WorksheetDeps.ts";
import { Worksheet } from "../src/main/domain/worksheets/Worksheet.ts";
import type { IbisDeps } from "../src/main/application/ibis/IbisDeps.ts";
import { AddKidCommand, AddKidCommandHandler } from "../src/main/application/kids/commands/AddKid.ts";
import { RemoveKidCommand, RemoveKidCommandHandler } from "../src/main/application/kids/commands/RemoveKid.ts";
import { UpdateProfileCommand, UpdateProfileCommandHandler } from "../src/main/application/kids/commands/UpdateProfile.ts";
import { ListKidsQuery, ListKidsQueryHandler } from "../src/main/application/kids/queries/ListKids.ts";
import { SetModeCommand, SetModeCommandHandler } from "../src/main/application/settings/commands/SetMode.ts";
import { SetModelCommand, SetModelCommandHandler } from "../src/main/application/settings/commands/SetModel.ts";
import { SetWeekStartCommand, SetWeekStartCommandHandler } from "../src/main/application/settings/commands/SetWeekStart.ts";
import { MoveFolderCommand, MoveFolderCommandHandler } from "../src/main/application/settings/commands/MoveFolder.ts";
import { GetSettingsQuery, GetSettingsQueryHandler } from "../src/main/application/settings/queries/GetSettings.ts";
import { SetPasswordCommand, SetPasswordCommandHandler } from "../src/main/application/parents/commands/SetPassword.ts";
import { InstallUpdateCommand, InstallUpdateCommandHandler } from "../src/main/application/updates/commands/InstallUpdate.ts";
import { RunSetupStepCommand, RunSetupStepCommandHandler } from "../src/main/application/setup/commands/RunSetupStep.ts";
import { UploadMaterialCommand, UploadMaterialCommandHandler } from "../src/main/application/material/commands/UploadMaterial.ts";
import { CorrectMaterialCommand, CorrectMaterialCommandHandler } from "../src/main/application/material/commands/CorrectMaterial.ts";
import { ReturnWorksheetCommand, ReturnWorksheetCommandHandler } from "../src/main/application/worksheets/commands/ReturnWorksheet.ts";
import { TalkSayCommand, TalkSayCommandHandler } from "../src/main/application/ibis/commands/TalkSay.ts";
import { ShowTaskCommand, ShowTaskCommandHandler } from "../src/main/application/ibis/commands/ShowTask.ts";
import { PARENTS_NEEDED } from "../src/main/application/behaviors/AuthorizationBehavior.ts";
import { FOLDER_MISSING } from "../src/main/application/behaviors/DataFolderBehavior.ts";
import { TOO_BIG_UPLOAD } from "../src/shared/contracts/material.ts";
import type { Profile } from "../src/shared/views/kids.ts";
import { FakeActor, FakeLocks, RecordingEventLog, TODAY } from "./fakes/goals.ts";
import { InMemoryProfileRepository } from "./fakes/kids.ts";

const profile = (id: string, over: Partial<Profile> = {}): Profile =>
  ({ id, nickname: "Kim", avatar: "🦉", age: 11, grade: "5", goal: "", maxMinutes: 30, freeDays: [], stars: 0, streak: 0, lastDay: null, badges: [], created: TODAY, ...over });

function world() {
  const actor = new FakeActor();
  const events = new RecordingEventLog();
  const folder = { missing: false, moving: false, home: "/data", fixed: false };
  const profiles = new Map<string, Profile>([["kim", profile("kim")], ["default", profile("default", { nickname: "" })]]);
  const created: { profile: Profile; subjects: unknown[] }[] = [];
  const stopped: string[] = [];
  const kids: IKidStore = {
    list: async () => [...profiles.values()],
    exists: async (id) => profiles.has(id),
    create: async (p) => { created.push({ profile: p, subjects: [] }); profiles.set(p.id, p); },
    remove: async (id) => { profiles.delete(id); },
    read: (async (id: string, _name: string, fallback: unknown) => (profiles.has(id) ? { ...profiles.get(id)! } : fallback)) as IKidStore["read"],
    recentSessions: async () => [],
  };
  const profileRepo = new InMemoryProfileRepository(profiles);
  const mode = { adults: false, settingsMode: "kids" as "kids" | "adults" | null };
  const appMode: IAppMode = {
    isAdults: () => mode.adults,
    isAdultProfile: (id) => mode.adults && id === "default",
    hiddenFromList: (id) => id === "default",
    adultProfileId: async () => "default",
    knownAdultProfile: async () => "default",
  };
  const state = { password: true, firstStart: false, busy: 0, updateReady: false, lockOpen: false, approved: 0, setupSteps: [] as string[], jobFails: false, removedUploads: 0, saved: {} as Record<string, unknown> };
  const access: IAccessContext = { hasPassword: async () => state.password, isFirstStart: async () => state.firstStart, updateReady: () => state.updateReady };
  const ibis = {
    host: async () => { throw new Error("no host here"); },
    talk: (token: string, kidId: string) => {
      if (token !== "tkim" || kidId !== "kim") throw new Error("This conversation has ended.");
      return { say: (text: string) => "said " + text };
    },
    practice: (token: string, kidId: string) => {
      if (token !== "pkim" || kidId !== "kim") throw new Error("This conversation has ended.");
      return { showTask: async (ref: object) => ({ shown: ref }) };
    },
    stop: (id: string) => stopped.push(id),
    stopAll: () => stopped.push("*"),
    claudeReady: () => {},
  };
  const jobs = {
    busyJobs: () => state.busy,
    approveWaiting: async () => { state.approved++; return 0; },
    readMaterial: async () => { if (state.jobFails) throw new Error("job not written"); return {}; },
  };
  const deps = {
    kids, profiles: profileRepo, mode: appMode, ibis, jobs,
    subjects: { create: async (id: string, subjects: unknown[]) => { const kid = created.find((c) => c.profile.id === id); if (kid) kid.subjects = subjects; } },
    location: {
      ...folder,
      setMoving: (m: boolean) => { folder.moving = m; },
      chosenLock: () => null, refreshLock: async () => {}, forgetChosen: async () => {},
      checkTarget: async (f: string) => ({ path: f, ibisData: false }), change: async () => {}, lockIn: async () => null,
      get missing() { return folder.missing; }, get moving() { return folder.moving; }, get fixed() { return folder.fixed; },
    },
    events, clock: { today: () => TODAY, now: () => TODAY + "T10:00:00.000Z" },
    settings: {
      current: () => ({}), mode: () => mode.settingsMode, isAdults: () => mode.adults, model: () => "sonnet", modelFixed: false,
      theme: () => "system", weekStart: () => 1, save: async (c: Record<string, unknown>) => { Object.assign(state.saved, c); return c; }, modeIn: async () => null,
    },
    password: { hasPassword: async () => state.password, set: async () => { state.password = true; }, check: async () => true, fingerprint: async () => "fp", matches: async () => true },
    lock: { isOpen: () => state.lockOpen, unlock: () => { state.lockOpen = true; }, lock: () => { state.lockOpen = false; } },
    app: { version: () => "1.0.0", applyTheme: () => {}, restart: () => {}, pickFolder: async () => null },
    window: { news: () => {} }, access,
    updates: { current: () => ({ view: () => ({}), checkNow: async () => ({}), setAuto: async () => ({}), setChannel: async () => ({}), install: async () => { state.setupSteps.push("installed"); } }) },
    setup: { view: () => ({}), check: async () => ({}), install: () => { state.setupSteps.push("install"); return {}; }, openPythonDownload: () => { state.setupSteps.push("pythonDownload"); } },
    logger: { debug: () => {}, error: () => {} },
    material: {
      saveUpload: async (_k: string, files: { name: string }[]) => ({ names: files.map((f) => f.name), remove: async () => { state.removedUploads++; } }),
      correct: async (_k: string, materialId: string) => ({ id: materialId, jobId: "job-1", subject: "fr" }),
    },
    actor, files: { open: () => {} }, library: {},
  };
  // A sheet that waits to be given back, and the job that will check it.
  const sheets = {
    worksheets: { load: async (kidId: string, id: string) => Worksheet.restore(kidId, { id, code: "A2B", subject: "fr", title: "Blatt", test: false, tasks: [], created: TODAY, status: "created" }) },
    files: { scanName: (id: string) => id + "-scan.jpg", saveScan: async () => {} },
    jobs: { nextId: () => "job-9", add: () => {} },
    clock: deps.clock,
  } as unknown as WorksheetDeps;
  const k = deps as unknown as KidDeps, s = deps as unknown as SettingsDeps, m = deps as unknown as MaterialDeps, i = deps as unknown as IbisDeps;
  const mediator = createMediator(
    [
      register(AddKidCommand, new AddKidCommandHandler(k)),
      register(RemoveKidCommand, new RemoveKidCommandHandler(k)),
      register(UpdateProfileCommand, new UpdateProfileCommandHandler(k)),
      register(ListKidsQuery, new ListKidsQueryHandler(k)),
      register(SetModeCommand, new SetModeCommandHandler(s)),
      register(SetModelCommand, new SetModelCommandHandler(s)),
      register(SetWeekStartCommand, new SetWeekStartCommandHandler(s)),
      register(MoveFolderCommand, new MoveFolderCommandHandler(s)),
      register(GetSettingsQuery, new GetSettingsQueryHandler(s)),
      register(SetPasswordCommand, new SetPasswordCommandHandler(s)),
      register(InstallUpdateCommand, new InstallUpdateCommandHandler(s)),
      register(RunSetupStepCommand, new RunSetupStepCommandHandler(s)),
      register(UploadMaterialCommand, new UploadMaterialCommandHandler(m)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(m)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(sheets)),
      register(TalkSayCommand, new TalkSayCommandHandler(i)),
      register(ShowTaskCommand, new ShowTaskCommandHandler(i)),
    ],
    standardBehaviors({ logger: deps.logger, actor, folder: deps.location, locks: new FakeLocks(), participants: [profileRepo], events, access }),
  );
  return { mediator, actor, events, profiles, created, stopped, state, mode, folder };
}

const fired = (w: ReturnType<typeof world>) => w.events.written.flatMap((x) => x.events);

test("adding a kid needs the parents and makes the ticked subjects only", async () => {
  const w = world();
  await assert.rejects(w.mediator.send(AddKidCommand, { nickname: "Lea" }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  const kid = await w.mediator.send(AddKidCommand, { nickname: "Lea Müller", subjects: ["fr", "nope", 3], maxMinutes: 500 });
  assert.match(kid.id, /^lea-mu-ller-/, "the same id rule as before");
  assert.equal(kid.maxMinutes, 120);
  assert.deepEqual(w.created[0].subjects.map((s) => (s as { id: string }).id), ["fr"]);
});

test("a profile change with parents' fields needs the parents and saves nothing without them", async () => {
  const w = world();
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: "kim", nickname: "Kimi", grade: "6" }), { message: PARENTS_NEEDED });
  assert.equal(w.profiles.get("kim")!.nickname, "Kim", "no half save");
  const changed = await w.mediator.send(UpdateProfileCommand, { kidId: "kim", nickname: "Kimi", avatar: "🐢" });
  assert.equal(changed.nickname, "Kimi");
  assert.deepEqual(fired(w), [{ type: "ProfileChanged", nickname: "Kimi" }], "only the changed field, and the picture is no news");
  w.events.written.length = 0;
  await w.mediator.send(UpdateProfileCommand, { kidId: "kim", avatar: "🦊" });
  assert.deepEqual(fired(w), [], "nothing Ibis plans with changed");
  w.actor.parentsOpen = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: "kim", grade: "6", age: 3 });
  assert.equal(w.profiles.get("kim")!.grade, "6");
  assert.equal(w.profiles.get("kim")!.age, 11, "an age below 6 is ignored");
});

test("a profile change goes through the unit of work: saved, a bad minute value keeps the old one", async () => {
  const w = world();
  w.actor.parentsOpen = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: "kim", maxMinutes: "abc" });
  assert.equal(w.profiles.get("kim")!.maxMinutes, 30);
  assert.deepEqual(fired(w), []);
  await w.mediator.send(UpdateProfileCommand, { kidId: "kim", maxMinutes: 45 });
  assert.equal(w.profiles.get("kim")!.maxMinutes, 45);
  assert.deepEqual(fired(w), [{ type: "ProfileChanged", maxMinutes: 45 }], "the unit of work writes the profile's event");
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: "nobody", nickname: "X" }), { message: "Kind nicht gefunden" });
});

test("the adults may leave their own name empty", async () => {
  const w = world();
  w.mode.adults = true;
  await w.mediator.send(UpdateProfileCommand, { kidId: "default", nickname: "" });
  await w.mediator.send(UpdateProfileCommand, { kidId: "kim", nickname: "" });
  assert.equal(w.profiles.get("default")!.nickname, "");
  assert.equal(w.profiles.get("kim")!.nickname, "Kim");
});

test("the kid list leaves the adults' profile out, also while the data folder is missing", async () => {
  const w = world();
  assert.deepEqual((await w.mediator.send(ListKidsQuery, {})).map((k) => k.id), ["kim"]);
  w.folder.missing = true;
  assert.deepEqual((await w.mediator.send(ListKidsQuery, {})).map((k) => k.id), ["kim"]);
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: "kim", nickname: "X" }), { message: FOLDER_MISSING });
});

test("deleting a kid stops its Ibis", async () => {
  const w = world();
  w.actor.parentsOpen = true;
  await w.mediator.send(RemoveKidCommand, { kidId: "kim" });
  assert.deepEqual(w.stopped, ["kim"]);
  assert.equal(w.profiles.has("kim"), false);
});

test("the mode: free at the very first start, later for the parents, and kids only with a password", async () => {
  const w = world();
  w.state.firstStart = true;
  w.state.password = false;
  await w.mediator.send(SetModeCommand, { mode: "adults" });
  assert.equal(w.state.saved.mode, "adults");
  assert.equal(w.state.approved, 1, "adults take over the waiting material");
  w.state.firstStart = false;
  await assert.rejects(w.mediator.send(SetModeCommand, { mode: "kids" }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetModeCommand, { mode: "kids" }), { message: "Lege zuerst ein Eltern-Passwort fest." });
});

test("settings check the model name and the week day with the messages the window always showed", async () => {
  const w = world();
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetModelCommand, { model: "rm -rf /" }), { message: "Diesen Modellnamen kennt Claude Code nicht." });
  await assert.rejects(w.mediator.send(SetWeekStartCommand, { day: 7 }), { message: "Diesen Wochentag kennt Ibis nicht." });
  const view = await w.mediator.send(SetWeekStartCommand, { day: 0 });
  assert.equal(view.version, "1.0.0");
  assert.equal(w.state.saved.weekStart, 0);
});

test("the data folder does not move while Claude works or when IBIS_HOME fixes it, and stops Ibis when it moves", async () => {
  const w = world();
  w.actor.parentsOpen = true;
  w.state.busy = 1;
  await assert.rejects(w.mediator.send(MoveFolderCommand, { folder: "/new", how: "copy" }), { message: /Claude arbeitet gerade/ });
  assert.equal(w.folder.moving, false);
  w.state.busy = 0;
  await w.mediator.send(MoveFolderCommand, { folder: "/new", how: "something" });
  assert.deepEqual(w.stopped, ["*"]);
  assert.equal(w.folder.moving, true);
  const other = world();
  other.actor.parentsOpen = true;
  other.folder.fixed = true;
  await assert.rejects(other.mediator.send(MoveFolderCommand, { folder: "/new", how: "copy" }), { message: "Der Datenordner ist mit IBIS_HOME fest eingestellt." });
});

test("the settings answer while the data folder is missing", async () => {
  const w = world();
  w.folder.missing = true;
  const view = await w.mediator.send(GetSettingsQuery, {});
  assert.equal(view.dataFolderMissing, true);
  assert.equal(view.mode, "kids");
});

test("a password: the first one is free, changing it needs the parents", async () => {
  const w = world();
  w.state.password = false;
  await w.mediator.send(SetPasswordCommand, { password: "geheim" });
  assert.equal(w.state.lockOpen, true);
  await assert.rejects(w.mediator.send(SetPasswordCommand, { password: "neu" }), { message: PARENTS_NEEDED });
});

test("an update that is downloaded may be installed by everyone, one that was only found needs the parents", async () => {
  const w = world();
  await assert.rejects(w.mediator.send(InstallUpdateCommand, {}), { message: PARENTS_NEEDED });
  w.state.updateReady = true;
  await w.mediator.send(InstallUpdateCommand, {});
  assert.deepEqual(w.state.setupSteps, ["installed"]);
});

test("setting up Claude Code is for the parents once there is a password; python.org is open to everyone", async () => {
  const w = world();
  await assert.rejects(w.mediator.send(RunSetupStepCommand, { step: "install" }), { message: PARENTS_NEEDED });
  assert.equal(await w.mediator.send(RunSetupStepCommand, { step: "pythonDownload" }), true);
  w.state.password = false;
  await w.mediator.send(RunSetupStepCommand, { step: "install" });
  assert.deepEqual(w.state.setupSteps, ["pythonDownload", "install"]);
});

test("an upload keeps its limits and messages, and its files go when the job cannot be written", async () => {
  const w = world();
  const file = (size: number) => ({ name: "seite.jpg", bytes: new ArrayBuffer(size) });
  await assert.rejects(w.mediator.send(UploadMaterialCommand, { kidId: "kim", files: [] }), { message: "Wähl mindestens eine Datei." });
  await assert.rejects(w.mediator.send(UploadMaterialCommand, { kidId: "kim", files: Array.from({ length: 21 }, () => file(1)) }), { message: "Höchstens 20 Dateien auf einmal." });
  await assert.rejects(w.mediator.send(UploadMaterialCommand, { kidId: "kim", files: Array.from({ length: 5 }, () => file(24_000_000)) }), { message: TOO_BIG_UPLOAD });
  w.state.jobFails = true;
  await assert.rejects(w.mediator.send(UploadMaterialCommand, { kidId: "kim", files: [file(10)] }), { message: "job not written" });
  assert.equal(w.state.removedUploads, 1);
});

test("a correction tells Ibis only when the kid made it", async () => {
  const w = world();
  await w.mediator.send(CorrectMaterialCommand, { kidId: "kim", materialId: "m-1", change: { subject: "fr" } });
  assert.deepEqual(fired(w).map((e) => e.type), ["MaterialCorrected"]);
  w.events.written.length = 0;
  w.actor.parentsOpen = true;
  await w.mediator.send(CorrectMaterialCommand, { kidId: "kim", materialId: "m-1", change: { subject: "fr" } });
  assert.deepEqual(fired(w), []);
});

test("a returned sheet needs a sheet id and a photo that is not too big", async () => {
  const w = world();
  await assert.rejects(w.mediator.send(ReturnWorksheetCommand, { kidId: "kim", sheetId: "../x", file: { name: "a.jpg", bytes: new ArrayBuffer(1) } }), /Invalid input/);
  await assert.rejects(w.mediator.send(ReturnWorksheetCommand, { kidId: "kim", sheetId: "ws-1", file: { name: "a.jpg", bytes: new ArrayBuffer(26_000_000) } }), { message: "Das Foto ist zu gross." });
  assert.equal(await w.mediator.send(ReturnWorksheetCommand, { kidId: "kim", sheetId: "ws-1", file: { name: "a.jpg", bytes: new ArrayBuffer(10) } }), true);
});

test("an Ibis tool reaches only the conversation of its own token and kid", async () => {
  const w = world();
  w.actor.actor = "ibis";
  assert.equal(await w.mediator.send(TalkSayCommand, { kidId: "kim", token: "tkim", args: { text: "Hallo" } }), "said Hallo");
  await assert.rejects(w.mediator.send(TalkSayCommand, { kidId: "lea", token: "tkim", args: { text: "Hallo" } }), { message: "This conversation has ended." });
  await assert.rejects(w.mediator.send(ShowTaskCommand, { kidId: "kim", token: "pkim", args: { taskId: "t-1", wordId: "w-1" } }), { message: "Give either taskId or wordId." });
  assert.deepEqual(await w.mediator.send(ShowTaskCommand, { kidId: "kim", token: "pkim", args: { taskId: "t-1" } }), { shown: { taskId: "t-1" } });
});
