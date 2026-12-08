// main/index.ts – The engine room of Ibis Tutor.
//
// An Electron app has two parts:
//  1. The main process (this file): opens the window, reads and saves files, starts Claude Code.
//  2. The user interface (folder src/renderer): what you see and click. It is a React web page.
// The two talk by sending messages (ipcMain.handle here, src/preload on the other side).

import { randomBytes } from "node:crypto";
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_AVATAR } from "../shared/avatars.ts";
import * as storage from "./storage.ts";
import * as password from "./password.ts";
import * as settings from "./settings.ts";
import { LOCATION_FILE, changeHome, configDir, checkTarget, chosenLock, forgetChosenHome, refreshLock } from "./location.ts";
import * as jobs from "./jobs.ts";
import { safeSvg, setMathPython } from "./claude.ts";
import { installPlugin, requirementFiles } from "./plugin.ts";
import { fixPath } from "./shellPath.ts";
import { MIGRATIONS, migrate } from "./migrations/index.ts";
import * as ibisHosts from "./ibis/index.ts";
import { recoverPractice } from "./ibis/practice.ts";
import { toJournal } from "./ibis/transcript.ts";
import * as worksheets from "./worksheets.ts";
import * as material from "./material.ts";
import { MATERIAL_FILE, MAX_FILE_BYTES, MAX_MATERIAL_FILES, MAX_UPLOAD_BYTES, TOO_BIG_FILE, TOO_BIG_UPLOAD, savedName } from "../shared/material.ts";
// A long name is cut before its extension, so «…_Seite_45_bis_47.pdf» stays a PDF.
const shortName = (name: string, max: number) => {
  const ext = path.extname(name).slice(0, 10);
  return name.length <= max ? name : name.slice(0, max - ext.length) + ext;
};
import { listWorksheets, pushEvent } from "./learning.ts";
import * as goals from "./goals.ts";
import * as topics from "./topics.ts";
import * as subjects from "./subjects.ts";
import { recordPractice } from "./practiceResult.ts";
import { ADULT_ID, adultProfileId, isAdultProfile } from "./adultProfile.ts";
import { SUBJECT_COLORS } from "../shared/subjectColors.ts";
import { createUpdater, type Updater } from "./updates.ts";
import { updateEngine } from "./updateEngine.ts";
import { createTools } from "./tools.ts";
import { toolsEngine } from "./toolsEngine.ts";
import type { MaterialChange, MaterialContext, AppMode, IbisFormAnswer, UpdateChannel, KidChanges, KidFileName, KidFiles, NewKid, PracticeStart, Profile, Session, SettingsView, Subject, TopicLevel, TopicStatus, TutorAction } from "../shared/types.ts";
import { KidError, forKid } from "./errors.ts";

// IBIS_CONFIG_DIR (tests, trying things out): the window's own storage goes there too, so a fresh folder is a real first start.
if (process.env.IBIS_CONFIG_DIR && path.isAbsolute(process.env.IBIS_CONFIG_DIR)) app.setPath("userData", process.env.IBIS_CONFIG_DIR);
const ROOT = app.getAppPath(); // the project folder (where package.json is)
const ICON = path.join(ROOT, "resources/icon.png"); // the app icon (made from resources/icon-source.png by scripts/make-icon.sh)
let win: BrowserWindow | null = null;

// ---------- Parents' lock ----------
// After the right password, the parents' area stays open for 15 minutes; every parents' action makes it 15 minutes again.
// For adults (settings mode "adults") there is no lock: everyone may do everything.
// It never stays open longer than one hour after the password, so a kid cannot keep it open by clicking.
const UNLOCKED_MS = 15 * 60_000;
const UNLOCKED_MAX_MS = 60 * 60_000;
let parentsUntil = 0;
let parentsLoginAt = 0;
const parentsOpen = () => settings.isAdults() || Date.now() < parentsUntil;
function unlockParents(): void { parentsLoginAt = Date.now(); parentsUntil = parentsLoginAt + UNLOCKED_MS; }
function parentsOnly(): void {
  if (!parentsOpen()) throw new KidError("Dafür braucht es das Eltern-Passwort.");
  if (!settings.isAdults()) parentsUntil = Math.min(Date.now() + UNLOCKED_MS, parentsLoginAt + UNLOCKED_MAX_MS);
}

// ---------- Window ----------
function openWindow(): void {
  const w = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 600,
    title: "Ibis Tutor",
    icon: ICON, // Windows and Linux show it in the title bar and task bar
    backgroundColor: "#11141c",
    webPreferences: {
      preload: path.join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true, // user interface and engine room are kept apart
      nodeIntegration: false, // the user interface may not touch the computer directly
      sandbox: true,
    },
  });
  win = w;
  // Open links to the internet in the normal browser, never inside the app.
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith("https://")) shell.openExternal(url); return { action: "deny" }; });
  const devUrl = process.env.ELECTRON_RENDERER_URL; // set by electron-vite while developing
  w.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file://") && !(devUrl && url.startsWith(devUrl))) e.preventDefault(); });

  // While developing, Vite serves the page (it updates instantly when you save). Otherwise we load the built files.
  if (devUrl) w.loadURL(devUrl + "#" + (process.env.IBIS_VIEW || ""));
  else w.loadFile(path.join(import.meta.dirname, "../renderer/index.html"), { hash: process.env.IBIS_VIEW || "" });
  if (process.env.IBIS_SMOKE) smokeTest(w, process.env.IBIS_SMOKE);
}

// Self test: IBIS_SMOKE=picture.png npm start → takes a screenshot and quits (IBIS_SMOKE_SIZE=1920x1080 for another window size).
function smokeTest(w: BrowserWindow, picture: string): void {
  if (process.env.IBIS_THEME === "light" || process.env.IBIS_THEME === "dark") nativeTheme.themeSource = process.env.IBIS_THEME; // IBIS_THEME=light|dark
  const size = /^(\d+)x(\d+)$/.exec(process.env.IBIS_SMOKE_SIZE || ""); // e.g. IBIS_SMOKE_SIZE=1920x1080
  if (size) w.setSize(Number(size[1]), Number(size[2]));
  const errors: string[] = [];
  w.webContents.on("console-message", (e) => { if (e.level === "error") errors.push(e.message); });
  w.webContents.once("did-finish-load", () => setTimeout(async () => {
    const script = process.env.IBIS_SMOKE_JS;
    if (script) await w.webContents.executeJavaScript(script).catch((e: unknown) => errors.push(String(e)));
    await new Promise((r) => setTimeout(r, 900));
    const image = await w.webContents.capturePage();
    await fs.writeFile(picture, image.toPNG());
    await fs.writeFile(picture + ".log", errors.join("\n"));
    app.quit();
  }, 1500));
}

// ---------- Checking what the user interface sends ----------
function checkAvatar(a: unknown): string {
  if (typeof a !== "string") return DEFAULT_AVATAR;
  if (a.length <= 16 && !a.startsWith("data:")) return a; // emoji
  if (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length < 400_000) return a; // photo
  if (a.startsWith("data:image/svg+xml")) { // drawing
    const svg = safeSvg(decodeURIComponent(a.replace(/^data:image\/svg\+xml(;charset=utf-8)?,/, "")));
    if (svg) return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  return DEFAULT_AVATAR;
}
const text = (s: unknown, n: number): string => String(s ?? "").trim().slice(0, n);

// Subjects the parents can tick when adding a kid. Only name and colour: the content comes from uploaded material.
const SUBJECT_TEMPLATES: Record<string, Pick<Subject, "name" | "color">> = {
  fr: { name: "Französisch", color: SUBJECT_COLORS.blue },
  ma: { name: "Mathe", color: SUBJECT_COLORS.copper },
  en: { name: "Englisch", color: SUBJECT_COLORS.green },
  nmg: { name: "NMG", color: SUBJECT_COLORS.violet },
  de: { name: "Deutsch", color: SUBJECT_COLORS.rose },
  gy: { name: "Gymi-Vorbereitung", color: SUBJECT_COLORS.teal },
};

// ---------- Messages from the user interface ----------
// Every message from the user interface goes through here. Errors become { error: "…" } instead of crashing.
// The chosen data folder is missing: only these messages work, so nothing makes a new, empty folder there.
const MISSING_FOLDER_OK = new Set(["updates:get", "settings:get", "settings:retryFolder", "settings:defaultFolder", "kids:list", "parents:hasPassword", "parents:isOpen"]);
// While the data folder moves (copy, then restart), only reading works: a change now would stay in the old folder.
let moving = false;
const MOVING_OK = new Set(["updates:get", "tools:get", "tools:check", "settings:get", "kids:list", "data:read", "session:list", "inbox:list", "material:list", "worksheets:list", "parents:hasPassword", "parents:isOpen", "ibis:view"]);
function handle(channel: string, fn: (...args: any[]) => unknown): void {
  ipcMain.handle(channel, async (_e, ...args: unknown[]) => {
    if (storage.HOME_CHOICE.missing && !MISSING_FOLDER_OK.has(channel)) return { error: "Der Datenordner fehlt." };
    if (moving && !MOVING_OK.has(channel)) return { error: "Ibis Tutor zieht gerade in einen anderen Ordner um." };
    // The window shows only messages written for people (errors.ts); the others go to the log.
    try { return await fn(...args); } catch (err) {
      if (!(err instanceof KidError)) console.error(`[${channel}]`, err);
      return { error: forKid(err) };
    }
  });
}

// The adults' own profile is not a kid: the list leaves it out. In the kids mode only kids/default is left out:
// an older profile the adults used (migration v3) may be a real kid's.
handle("kids:list", async () => (await storage.listKids()).filter((k) => (settings.isAdults() ? !isAdultProfile(k.id) : k.id !== ADULT_ID)));

handle("kids:create", async (d: NewKid) => {
  parentsOnly();
  const nickname = text(d.nickname, 20) || "Neues Kind";
  const id = (nickname.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kid") + "-" + Date.now().toString(36);
  const profile: Profile = {
    id, nickname, avatar: checkAvatar(d.avatar), age: Number(d.age) || 11, grade: text(d.grade, 30), goal: text(d.goal, 60),
    maxMinutes: Math.min(120, Math.max(10, Number(d.maxMinutes) || 30)), freeDays: [3, 6],
    stars: 0, streak: 0, lastDay: null, badges: [], created: new Date().toISOString(),
  };
  const chosen: Subject[] = (Array.isArray(d.subjects) ? d.subjects : []).filter((s) => SUBJECT_TEMPLATES[s])
    .map((s) => ({ id: s, ...SUBJECT_TEMPLATES[s], book: "", level: 1, stumblingBlocks: [], material: 0 }));
  await storage.writeKidFile(id, "profile.json", profile);
  await storage.writeKidFile(id, "subjects.json", chosen);
  await storage.writeKidFile(id, "appointments.json", []);
  return profile;
});

// Under the same lock as the stars of a practice session (storage.addStars): both rewrite profile.json.
handle("kids:update", (id: string, d: KidChanges) => storage.locked(storage.profileLock(storage.checkId(id)), async () => {
    const p = await storage.readKidFile(id, "profile.json", null as unknown as Profile);
    if (!p) throw new KidError("Kind nicht gefunden");
    const old = { ...p };
    if (d.nickname !== undefined) p.nickname = text(d.nickname, 20) || (settings.isAdults() && isAdultProfile(p.id) ? "" : p.nickname); // adults may leave their name empty
    if (d.avatar !== undefined) p.avatar = checkAvatar(d.avatar);
    if (Array.isArray(d.freeDays)) p.freeDays = d.freeDays.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6);
    // Only parents may change age, grade, goal and daily time. A locked change fails (no silent half save).
    const parentsFields = d.age !== undefined || d.grade !== undefined || d.goal !== undefined || d.maxMinutes !== undefined;
    if (parentsFields) {
      parentsOnly();
      if (d.age !== undefined && Number.isInteger(Number(d.age)) && Number(d.age) >= 6 && Number(d.age) <= 120) p.age = Number(d.age);
      if (d.grade !== undefined) p.grade = text(d.grade, 30);
      if (d.goal !== undefined) p.goal = text(d.goal, 60);
      if (d.maxMinutes) p.maxMinutes = Math.min(120, Math.max(10, Number(d.maxMinutes)));
    }
    await storage.writeKidFile(id, "profile.json", p);
    // Ibis plans with these: it hears about a change.
    const changed = [
      old.nickname !== p.nickname && `name "${p.nickname}"`, old.grade !== p.grade && `class/course "${p.grade}"`, old.goal !== p.goal && `goal "${p.goal}"`,
      old.maxMinutes !== p.maxMinutes && `at most ${p.maxMinutes} minutes per day`, old.age !== p.age && `age ${p.age}`,
    ].filter(Boolean);
    if (changed.length) await pushEvent(p.id, "The profile was changed: " + changed.join(", ") + ".");
    return p;
}));

// Deleting moves the folder to deleted/ (see storage.ts), so nothing is lost by mistake.
handle("kids:delete", async (id: string) => {
  parentsOnly();
  const kid = storage.checkId(id);
  ibisHosts.stop(kid);
  await storage.deleteKid(kid);
  return true;
});

handle("data:read", (id: string, name: KidFileName, fallback: KidFiles[KidFileName]) => storage.readKidFile(id, name, fallback));
// A practice by itself (Practice page) is over: session, stars, flashcards and level (see practiceResult.ts).
// A practice done alone: saved, and Ibis hears it like every other thing the kid does by hand.
handle("session:save", async (id: string, session: Session, level?: number) => {
  const kid = storage.checkId(id);
  // goal and topic are only names to look up: anything that is not an id of this kid falls away
  const goals = await storage.readKidFile(kid, "goals.json", []), all = await topics.readTopics(kid);
  const ofSubject = (x: { id: string; subject?: string }, id: unknown) => x.id === id && x.subject === session.subject;
  const clean: Session = { ...session, goalId: goals.some((g) => ofSubject(g, session.goalId) && g.status === "active") ? session.goalId : undefined, topicId: all.some((t) => ofSubject(t, session.topicId)) ? session.topicId : undefined };
  const done = await recordPractice(kid, clean, typeof level === "number" ? level : undefined);
  const subject = (await storage.readKidFile(kid, "subjects.json", [])).find((s) => s.id === session.subject);
  const covers = topics.scopeText(all, goals, clean), n = (x: unknown) => Math.max(0, Math.floor(Number(x) || 0));
  // the result first, names after it: an event holds 300 characters (learning.ts)
  if (subject) await pushEvent(kid, `Kid practised alone: ${n(session.correct)} of ${n(session.total)} right (${session.mode === "flashcards" ? "flashcards" : "mixed"}, ${subject.name}${covers ? ", " + covers : ""}).`);
  return done;
});
// The kid adds a subject on the Fächer page (see subjects.ts).
handle("subjects:add", async (id: string, d: { name: string; book: string; color: string }) => {
  const kid = storage.checkId(id);
  const subject = await subjects.addSubject(kid, { name: text(d?.name, 30), book: text(d?.book, 60), color: text(d?.color, 7) });
  await pushEvent(kid, `Kid added subject «${subject.name}» (${subject.id}).`);
  return subject;
});
handle("session:list", (id: string) => storage.recentSessions(id));

handle("parents:hasPassword", () => password.hasPassword());
handle("parents:isOpen", () => parentsOpen());
handle("parents:setPassword", async (pw: string) => {
  if (await password.hasPassword()) parentsOnly(); // only a logged-in parent may change an existing password
  await password.setPassword(pw);
  if (!settings.isAdults()) await refreshLock(await password.readFingerprint()); // the copy that guards «Standardordner verwenden»
  unlockParents();
  return true;
});
handle("parents:login", async (pw: string) => {
  const ok = await password.checkPassword(pw);
  if (ok) unlockParents();
  return ok;
});
handle("parents:logout", () => { parentsUntil = 0; return true; });

// ---------- Settings (the parents' profile, tab «Einstellungen») ----------
// No mode saved, but kids or a password are there (e.g. the migration failed): that is a folder for kids.
async function isFirstStart(): Promise<boolean> {
  // kids/default is not a kid: it may be left from a first start that chose adults and then failed.
  return settings.mode() === null && (await storage.listKids()).every((k) => k.id === ADULT_ID) && !(await password.hasPassword());
}
async function settingsView(): Promise<SettingsView> {
  return {
    mode: settings.mode() ?? ((await isFirstStart()) ? null : "kids"),
    model: settings.claudeModel(),
    modelFixed: Boolean(process.env.IBIS_TUTOR_MODEL),
    dataFolder: storage.HOME,
    dataFolderFixed: storage.HOME_CHOICE.source === "env",
    dataFolderMissing: Boolean(storage.HOME_CHOICE.missing),
    hasPassword: storage.HOME_CHOICE.missing ? Boolean(chosenLock()) : await password.hasPassword(),
    theme: settings.theme(),
    weekStart: settings.weekStart(),
    version: app.getVersion(),
    // Adults learn with a profile of their own. A missing data folder gets no new files.
    // While the folder moves only reading is allowed: then no profile is made.
    // A failure here must not break the settings: the app then shows the first step again.
    adultProfile: !settings.isAdults() || storage.HOME_CHOICE.missing ? null
      : moving ? settings.getSettings().adultProfile ?? ((await storage.kidExists(ADULT_ID)) ? ADULT_ID : null)
      : await adultProfileId().catch((e) => { console.error("[adults] no profile", e); return null; }),
  };
}
handle("settings:get", () => settingsView());
// The very first start (no mode, no kids, no password) may choose without a password. Later only the parents.
handle("settings:setMode", async (m: AppMode) => {
  if (m !== "kids" && m !== "adults") throw new Error("Unknown mode");
  if (!(await isFirstStart())) {
    parentsOnly();
    if (m === "kids" && !(await password.hasPassword())) throw new KidError("Lege zuerst ein Eltern-Passwort fest.");
  }
  const wasAdults = settings.isAdults();
  await settings.saveSettings({ mode: m });
  if (m === "adults") await adultProfileId(); // adults learn with their own profile (the same as before, if there was one), not as a kid
  await refreshLock(m === "kids" ? await password.readFingerprint() : null);
  if (wasAdults && m === "kids") unlockParents(); // the parents are still in their area
  if (m === "adults") jobs.approveWaiting(() => win?.webContents.send("news", "inbox")).catch(() => {}); // adults need no approvals
  return settingsView();
});
handle("settings:setModel", async (model: string) => {
  parentsOnly();
  if (!settings.validModel(model)) throw new KidError("Diesen Modellnamen kennt Claude Code nicht.");
  await settings.saveSettings({ model });
  return settingsView();
});
// Light, dark or like the computer. Electron passes it to the page as prefers-color-scheme (see theme/tokens.css).
handle("settings:setTheme", async (t: string) => {
  parentsOnly();
  if (t !== "system" && t !== "light" && t !== "dark") throw new Error("Unknown theme");
  await settings.saveSettings({ theme: t });
  nativeTheme.themeSource = t;
  return settingsView();
});
// The first day of the week in the calendars (0 = Sunday, 1 = Monday … 6 = Saturday).
handle("settings:setWeekStart", async (d: unknown) => {
  parentsOnly();
  if (!settings.validWeekStart(d)) throw new KidError("Diesen Wochentag kennt Ibis nicht.");
  await settings.saveSettings({ weekStart: d });
  return settingsView();
});
// The data folder: pick one in the system's dialog, then copy the data there (or use it as it is) and restart.
// The password of another data folder (none when it is used by adults).
async function folderLock(folder: string): Promise<unknown> {
  const other = settings.cleanSettings(await storage.readJson(path.join(folder, "settings.json"), null));
  if (other.mode === "adults") return null;
  return storage.readJson(path.join(folder, "parents.json"), null);
}
function folderChangeable(): void {
  parentsOnly();
  if (storage.HOME_CHOICE.source === "env") throw new KidError("Der Datenordner ist mit IBIS_HOME fest eingestellt.");
}
handle("settings:pickFolder", async () => {
  folderChangeable();
  const options = { title: "Neuer Datenordner", buttonLabel: "Wählen", properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[] };
  const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  if (r.canceled || !r.filePaths[0]) return null;
  return checkTarget(storage.HOME, r.filePaths[0]);
});
// The chosen folder is missing: try again (e.g. after plugging in the drive), or go back to ~/.ibis-tutor.
function restart(): void { setTimeout(() => { ibisHosts.stopAll(); app.relaunch(); app.exit(0); }, 200); }
handle("settings:retryFolder", () => { if (!storage.HOME_CHOICE.missing) throw new KidError("Der Datenordner ist da."); restart(); return true; });
handle("settings:defaultFolder", async (pw: string) => {
  if (!storage.HOME_CHOICE.missing) throw new KidError("Der Datenordner ist da.");
  const lock = chosenLock();
  if (lock && !(await password.matches(lock, pw))) throw new KidError("Falsches Passwort.");
  await forgetChosenHome();
  restart();
  return true;
});
handle("settings:moveFolder", async (folder: string, how: "copy" | "use") => {
  folderChangeable();
  // Nothing may write into the old folder while it is copied: Ibis stops, and Claude's jobs must be done.
  if (how === "copy" && jobs.busyJobs() > 0) throw new KidError("Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals.");
  moving = true;
  ibisHosts.stopAll();
  try {
    // The fingerprint of the password goes along: it guards «Standardordner verwenden» if the new folder goes missing.
    // It is the password of the folder the app will use: this one when copying, the other one when using its data.
    const target = await checkTarget(storage.HOME, folder, true);
    const lock = how === "use" && target.ibisData ? await folderLock(target.path) : settings.isAdults() ? null : await password.readFingerprint();
    await changeHome(storage.HOME, folder, how === "copy" ? "copy" : "use", LOCATION_FILE, lock);
  } catch (e) {
    moving = false;
    throw e;
  }
  // Start again with the new folder (the folder is read once at the start, see location.ts).
  setTimeout(() => { app.relaunch(); app.exit(0); }, 400);
  return true;
});

// ---------- Updates (see updates.ts) ----------
// Everyone sees when an update is ready and may restart with it. Only the parents look for updates,
// download one by hand (auto updates off) and change how updates work.
let updater: Updater | null = null; // null while the data folder is missing (the settings cannot be saved)
const updaterOrFail = (): Updater => { if (!updater) throw new KidError("Updates sind gerade nicht möglich."); return updater; };
handle("updates:get", () => updater?.view() ?? null);
handle("updates:check", () => { parentsOnly(); return updaterOrFail().checkNow(); });
handle("updates:setAuto", (on: boolean) => { parentsOnly(); return updaterOrFail().setAuto(on === true); });
handle("updates:setChannel", (channel: UpdateChannel) => { parentsOnly(); return updaterOrFail().setChannel(channel); });
handle("updates:install", async () => {
  const u = updaterOrFail();
  // Found but not downloaded (auto updates off): the parents decide. A downloaded update may be installed by everyone.
  if (u.view().status.state !== "ready") parentsOnly();
  await u.install(); // checks canInstall and stops Ibis only right before the restart (see startUpdates)
  return true;
});

// ---------- Claude Code on this computer (see tools.ts) ----------
// Checking is open to everyone (the Ibis panel says why Ibis is missing). Installing and logging in are for the parents:
// they use the parents' Claude account. Before the very first password (first start) nobody can unlock, so it is open.
// Python for the skills' scripts lives in the app's config folder, not in the data folder: it belongs to this
// computer (about 110 MB), and backups or a move of the data folder should not copy it.
const PYTHON_VENV = path.join(configDir(), "python");
const tools = createTools(toolsEngine(), (view) => win?.webContents.send("tools", view), { venv: PYTHON_VENV, requirements: requirementFiles });
const toolsParentsOnly = async () => { if (await password.hasPassword()) parentsOnly(); };
let claudeWasReady = false;
let kidOnScreen: string | null = null; // whose Ibis panel opened last (ibis:open)
tools.onChange((view) => {
  setMathPython(tools.mathPython()); // jobs with skills may run the skills' scripts from now on
  const ready = view.claude.state === "ready";
  if (ready && !claudeWasReady) ibisHosts.claudeReady(kidOnScreen); // just installed or logged in: Ibis starts again at once
  if (view.claude.state !== "checking") claudeWasReady = ready;
});
handle("tools:get", () => tools.view());
handle("tools:check", () => tools.check());
handle("tools:install", async () => { await toolsParentsOnly(); return tools.install(); });
handle("tools:login", async () => { await toolsParentsOnly(); return tools.login(); });
handle("tools:code", async (code: string) => { await toolsParentsOnly(); return tools.sendCode(text(code, 500)); });
handle("tools:openLogin", async () => { await toolsParentsOnly(); tools.openLoginPage(); return true; });
handle("tools:cancel", async () => { await toolsParentsOnly(); return tools.cancel(); });
handle("tools:python", async () => { await toolsParentsOnly(); return tools.installPython(); });
handle("tools:xcode", async () => { await toolsParentsOnly(); return tools.xcode(); });
handle("tools:pythonDownload", () => { tools.openPythonDownload(); return true; });
handle("tools:terminal", async (kind: string) => { await toolsParentsOnly(); return tools.terminal(kind === "login" ? "login" : "install"); });

function startUpdates(): void {
  const { engine, available } = updateEngine();
  updater = createUpdater({
    engine, available, appVersion: app.getVersion(),
    onChange: (view) => win?.webContents.send("update", view),
    canSave: () => !moving, // the old folder is being copied: lastCheck may wait
    // Asked right before the restart (a download can take minutes): a job of Claude must not be cut off.
    canInstall: () => (jobs.busyJobs() > 0 ? "Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals." : moving ? "Ibis Tutor zieht gerade in einen anderen Ordner um." : null),
    beforeInstall: () => ibisHosts.stopAll(), // a running practice is saved and goes on after the restart (see recoverPractice)
  });
  updater.start().catch((err) => console.error("[updates]", err));
}

handle("claude:avatar", (description: string) => jobs.drawAvatar(text(description, 300), storage.HOME));

// Material: no subject to choose first, Claude finds it. A text works like a photo.
// All files of one upload are one material (one job, one approval). From a subject or topic page the
// upload carries it as context: the material keeps that subject and topic (checked in jobs.ts).
const materialContext = (c: unknown): MaterialContext | undefined => {
  const x = c && typeof c === "object" ? (c as MaterialContext) : undefined;
  if (!x?.subjectId) return undefined;
  return { subjectId: text(x.subjectId, 20), ...(x.topicId ? { topicId: text(x.topicId, 60) } : {}) };
};
handle("material:upload", async (id: string, files: { name: string; bytes: ArrayBuffer }[], context?: MaterialContext) => {
  const kid = storage.checkId(id);
  if (!Array.isArray(files) || !files.length) throw new KidError("Wähl mindestens eine Datei.");
  if (files.length > MAX_MATERIAL_FILES) throw new KidError(`Höchstens ${MAX_MATERIAL_FILES} Dateien auf einmal.`);
  if (files.some((f) => !(f?.bytes instanceof ArrayBuffer) || f.bytes.byteLength > MAX_FILE_BYTES)) throw new KidError(TOO_BIG_FILE);
  if (files.reduce((n, f) => n + f.bytes.byteLength, 0) > MAX_UPLOAD_BYTES) throw new KidError(TOO_BIG_UPLOAD);
  const names = files.map((f) => shortName(path.basename(String(f?.name)).replace(/[^\w.\-äöüÄÖÜ]/g, "_"), 80));
  const wrong = names.find((n) => !MATERIAL_FILE.test(n)); // the pages filter first: this is only the check
  if (wrong !== undefined) throw new KidError(`Nur Fotos (JPG, PNG, HEIC) oder PDF: «${wrong}» geht nicht.`);
  const folder = path.join(storage.kidFolder(kid), "material");
  await fs.mkdir(folder, { recursive: true });
  const stamp = `${Date.now()}-${randomBytes(3).toString("hex")}`;
  const saved = names.map((n, i) => savedName(stamp, i, n)); // the same name twice in one upload stays two files
  const written: string[] = []; // only these are removed when it fails (never a file of another upload)
  try {
    for (const [i, f] of files.entries()) { await fs.writeFile(path.join(folder, saved[i]), Buffer.from(f.bytes), { flag: "wx" }); written.push(saved[i]); } // never over another file
    // Returns once the job is written (a subject or topic that is gone is an error the page shows); Claude works in the background.
    await jobs.readMaterial(kid, saved, () => win?.webContents.send("news", "inbox"), materialContext(context));
  } catch (e) {
    await Promise.all(written.map((n) => fs.rm(path.join(folder, n), { force: true }))); // no files without their material
    throw e;
  }
  return true;
});
handle("material:text", async (id: string, value: string, context?: MaterialContext) => {
  await jobs.addMaterialText(storage.checkId(id), text(value, 4000), () => win?.webContents.send("news", "inbox"), materialContext(context));
  return true;
});
// The kid may correct subject, topics and goal while material waits; the parents always.
handle("material:correct", async (id: string, materialId: string, change: MaterialChange) => {
  const parents = parentsOpen();
  const entry = await material.correctMaterial(storage.checkId(id), text(materialId, 60), {
    subject: change?.subject !== undefined ? text(change.subject, 20) : undefined,
    subjectName: change?.subjectName !== undefined ? text(change.subjectName, 30) : undefined,
    topicId: change?.topicId !== undefined ? text(change.topicId, 60) : undefined,
    topicName: change?.topicName !== undefined ? text(change.topicName, 40) : undefined,
    topics: Array.isArray(change?.topics) ? change.topics.map((t) => text(t, 60)) : undefined,
    goalId: change?.goalId !== undefined ? text(change.goalId, 60) : undefined,
  }, parents);
  if (!parents) await pushEvent(id, `Kid corrected material ${entry.id} (job ${entry.jobId}): subject ${entry.subject ?? "none"}, topic ${entry.topicId ?? "made on approval"}.`);
  return entry;
});
handle("material:overview", (id: string) => { parentsOnly(); return material.materialOverview(storage.checkId(id)); });
handle("material:list", (id: string) => material.materialList(storage.checkId(id)));
handle("material:withdraw", async (id: string, materialId: string) => { parentsOnly(); await material.withdrawMaterial(storage.checkId(id), text(materialId, 60)); return true; });
handle("exercises:make", async (id: string, subjectId: string, topicId: string) => {
  // Waits until the job is written: a topic that is gone is an error the page shows. Claude works in the background.
  const kid = storage.checkId(id);
  const job = await jobs.makeExercises(kid, text(subjectId, 20), () => win?.webContents.send("news", "inbox"), text(topicId, 60));
  await pushEvent(kid, `Kid asked for new exercises for topic ${job.topicId} (job ${job.id}).`);
  return true;
});
// Topics of a subject (see topics.ts). The kid may organise them; the engine room checks every id.
// Every change is an event, so Ibis hears what the kid did by hand.
handle("topics:add", async (id: string, subjectId: string, name: string) => {
  const kid = storage.checkId(id);
  const t = await topics.addTopic(kid, text(subjectId, 20), text(name, 40));
  await pushEvent(kid, `Kid added topic «${t.name}» (${t.id}) to subject ${t.subject}.`);
  return t;
});
handle("topics:update", async (id: string, topicId: string, change: { name?: string; status?: TopicStatus }) => {
  const kid = storage.checkId(id);
  const t = await topics.updateTopic(kid, text(topicId, 60), {
    name: change?.name !== undefined ? text(change.name, 40) : undefined,
    status: change?.status === "done" || change?.status === "active" ? change.status : undefined,
  });
  await pushEvent(kid, `Kid changed topic ${t.id}: now «${t.name}», ${t.status === "done" ? "done (only for repeating)" : "active"}.`);
  return t;
});
handle("topics:merge", async (id: string, topicId: string, intoId: string) => {
  const kid = storage.checkId(id), from = text(topicId, 60), into = text(intoId, 60);
  const done = await topics.mergeTopic(kid, from, into);
  await pushEvent(kid, `Kid merged topic «${done.from.name}» (${done.from.id}) into «${done.into.name}» (${done.into.id}); its material, words and tasks moved along.`);
  return true;
});
handle("topics:moveMaterial", async (id: string, materialId: string, topicId: string) => {
  const kid = storage.checkId(id), m = text(materialId, 60), t = text(topicId, 60);
  await topics.moveMaterial(kid, m, t);
  await pushEvent(kid, `Kid moved material ${m} to topic ${t}.`);
  return true;
});
handle("inbox:list", (id: string) => jobs.inbox(id));
handle("inbox:retry", async (id: string, jobId: string) => {
  jobs.retryJob(storage.checkId(id), String(jobId), () => win?.webContents.send("news", "inbox")).catch(() => {});
  return true;
});
handle("inbox:decide", async (id: string, jobId: string, approve: boolean, newSubject?: { name: string; color: string }) => {
  parentsOnly();
  await jobs.decide(id, jobId, approve, newSubject ? { name: text(newSubject.name, 30), color: text(newSubject.color, 7) } : undefined);
  win?.webContents.send("news", "inbox"); // e.g. the number next to «Freigaben»
  return true;
});

// Learning goals and the plan. Changes by hand become events for Ibis (see goals.ts).
handle("goals:add", (id: string, d: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[] }) =>
  goals.addGoal(storage.checkId(id), { title: text(d?.title, 80), subject: text(d?.subject, 20), kind: d?.kind === "exam" ? "exam" : "topic", date: d?.date ? text(d.date, 10) : undefined, topics: Array.isArray(d?.topics) ? d.topics.slice(0, 30).map((t) => text(t, 120)) : [], topicIds: Array.isArray(d?.topicIds) ? d.topicIds.slice(0, 20).map((t) => text(t, 60)) : [], newTopics: Array.isArray(d?.newTopics) ? d.newTopics.slice(0, 10).map((t) => text(t, 40)) : [] }, "kid"));
handle("goals:update", (id: string, goalId: string, c: { title?: string; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[]; subject?: string }) =>
  goals.updateGoal(storage.checkId(id), text(goalId, 60), {
    title: c?.title !== undefined ? text(c.title, 80) : undefined, date: c?.date !== undefined ? text(c.date, 10) : undefined,
    topics: Array.isArray(c?.topics) ? c.topics.slice(0, 30).map((t) => text(t, 120)) : undefined,
    topicIds: Array.isArray(c?.topicIds) ? c.topicIds.slice(0, 20).map((t) => text(t, 60)) : undefined, newTopics: Array.isArray(c?.newTopics) ? c.newTopics.slice(0, 10).map((t) => text(t, 40)) : undefined, subject: c?.subject ? text(c.subject, 20) : undefined,
  }, "kid"));
handle("goals:drop", (id: string, goalId: string) => goals.dropGoal(storage.checkId(id), text(goalId, 60), "kid"));
handle("goals:updateStep", (id: string, stepId: string, change: { status?: "open" | "done" | "skipped"; date?: string; medium?: "paper" | "screen" }) =>
  goals.updateStep(storage.checkId(id), text(stepId, 60), { status: change?.status, date: change?.date ? text(change.date, 10) : undefined, medium: change?.medium }, "kid"));
handle("goals:addAppointment", (id: string, a: { type: "exam" | "homework"; subject: string; title: string; date: string; minutes?: number }) =>
  goals.addAppointment(storage.checkId(id), { type: a?.type === "exam" ? "exam" : "homework", subject: text(a?.subject, 20), title: text(a?.title, 80), date: text(a?.date, 10), minutes: Number(a?.minutes) || undefined }));
handle("goals:deleteAppointment", (id: string, appointmentId: string) => goals.deleteAppointment(storage.checkId(id), text(appointmentId, 60)));

// Ibis: the panel on every page, and practice sessions led by Ibis (see ibis/).
ibisHosts.connectScreen({
  push: (kidId, view) => win?.webContents.send("ibis", kidId, view),
  openPage: (kidId, page, focus) => win?.webContents.send("ibis-page", kidId, page, focus),
  print: (html) => printPdf(html),
  openFile: (file) => openFile(file),
  news: () => win?.webContents.send("news", "plan"),
  recheckClaude: () => { tools.check().catch(() => {}); }, // Ibis did not answer (find out why) or answers again (the panel clears its warning)
});
const page = (p: unknown) => text(p, 20) || "today";
handle("ibis:open", async (id: string, p: string) => { kidOnScreen = storage.checkId(id); const h = await ibisHosts.host(kidOnScreen); h.open(page(p)); return h.view(); });
handle("ibis:view", async (id: string) => (await ibisHosts.host(storage.checkId(id))).view());
handle("ibis:say", async (id: string, message: string, p: string) => { (await ibisHosts.host(storage.checkId(id))).kidSays(text(message, 500), page(p)); return true; });
// A planning form in the Ibis panel (time per day, topics). The host checks the values against the form.
handle("ibis:form", async (id: string, a: IbisFormAnswer) => {
  const h = await ibisHosts.host(storage.checkId(id));
  if (a?.kind === "days" && a.days && typeof a.days === "object") await h.formAnswer({ kind: "days", days: Object.fromEntries(Object.entries(a.days).slice(0, 31).map(([d, m]) => [text(d, 10), Number(m)])) });
  else if (a?.kind === "topics" && a.levels && typeof a.levels === "object") await h.formAnswer({ kind: "topics", goalId: text(a.goalId, 60), levels: Object.fromEntries(Object.entries(a.levels).slice(0, 20).map(([t, l]) => [text(t, 120), text(l, 10) as TopicLevel])) });
  else throw new Error("Invalid form");
  return true;
});
handle("ibis:page", async (id: string, p: string) => { (await ibisHosts.host(storage.checkId(id))).setPage(page(p)); return true; });
handle("ibis:practiceStart", async (id: string, input: PracticeStart) =>
  (await ibisHosts.host(storage.checkId(id))).startPractice({
    subjectId: input?.subjectId ? text(input.subjectId, 20) : undefined, stepId: input?.stepId ? text(input.stepId, 60) : undefined,
    topicId: input?.topicId ? text(input.topicId, 60) : undefined, goalId: input?.goalId ? text(input.goalId, 60) : undefined, mode: input?.mode === "test" ? "test" : "learn", wholeSubject: input?.wholeSubject === true,
  }));
handle("ibis:practiceAct", async (id: string, action: TutorAction) => {
  const h = await ibisHosts.host(storage.checkId(id));
  const type = action?.type;
  if (type === "answer" || type === "message") await h.practiceAct({ type, text: text(action.text, 300) });
  else if (type === "help" || type === "stop") await h.practiceAct({ type });
  else throw new Error("Unknown action");
  return true;
});

// Worksheets: print HTML in an invisible window to a PDF (no scripts run in it).
async function printPdf(html: string): Promise<Buffer> {
  const printer = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await printer.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(String(html)));
    return await printer.webContents.printToPDF({ pageSize: "A4", printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  } finally { printer.destroy(); }
}
const openFile = (file: string) => { if (!process.env.IBIS_SMOKE) shell.openPath(file); };

// A sheet by the fixed rule (for a plan step, a goal with an optional topic, or a subject). Ibis makes sheets with its tool create_worksheet.
handle("worksheets:create", async (id: string, input: { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) => {
  const kid = storage.checkId(id);
  const opt = (value: unknown, max: number) => (value ? text(value, max) : undefined);
  const sheet = await worksheets.fallbackWorksheet(kid, { stepId: opt(input?.stepId, 60), subjectId: opt(input?.subjectId, 20), goalId: opt(input?.goalId, 60), topicId: opt(input?.topicId, 60), wholeSubject: input?.wholeSubject === true }, printPdf);
  await pushEvent(kid, `Kid made worksheet ${sheet.code} (${sheet.id}) «${sheet.title}» by hand${sheet.stepId ? " for step " + sheet.stepId : ""}.`);
  openFile(worksheets.worksheetPdf(kid, sheet.id));
  return sheet;
});
handle("worksheets:list", (id: string) => listWorksheets(storage.checkId(id)));
// The filled-in sheet comes back as a photo. Claude checks it in the background (a resumable job).
handle("worksheets:return", async (id: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }) => {
  if (!/^ws-[a-z0-9-]+$/.test(String(sheetId))) throw new Error("Invalid worksheet");
  if (!(file?.bytes instanceof ArrayBuffer) || file.bytes.byteLength > 25_000_000) throw new KidError("Das Foto ist zu gross.");
  await jobs.returnWorksheet(storage.checkId(id), String(sheetId), { name: text(file.name, 80), bytes: file.bytes }, () => win?.webContents.send("news", "worksheets"));
  return true;
});
handle("worksheets:open", (id: string, sheetId: string) => {
  if (!/^ws-[a-z0-9-]+$/.test(String(sheetId))) throw new Error("Invalid worksheet");
  openFile(worksheets.worksheetPdf(storage.checkId(id), String(sheetId)));
  return true;
});

// ---------- Start ----------
app.whenReady().then(async () => {
  if (app.isPackaged) fixPath(); // started from the Finder: find "claude" in ~/.local/bin and the like
  app.dock?.setIcon(ICON); // macOS: our icon in the Dock instead of the Electron atom
  // The About window shows our name and version (semver from package.json), not Electron's.
  // On macOS the icon there is the one from app.dock.setIcon; on Windows and Linux it comes from iconPath.
  app.setAboutPanelOptions({ applicationName: "Ibis Tutor", applicationVersion: app.getVersion(), version: "", iconPath: ICON });
  if (process.env.IBIS_ABOUT) setTimeout(() => app.showAboutPanel(), 1500); // for checking the About window by hand
  // The chosen data folder is missing: open only the window with the message, touch no files.
  if (storage.HOME_CHOICE.missing) return openWindow();
  // Bring the data folder up to date before anything reads it. A failed migration never stops the app.
  await migrate({ home: storage.HOME, legacyHome: storage.LEGACY_HOME, appVersion: app.getVersion(), migrations: MIGRATIONS })
    .catch((err) => console.error("[migrations]", err));
  await fs.mkdir(storage.HOME, { recursive: true });
  await settings.loadSettings(); // for kids or adults, the Claude model and the colours
  nativeTheme.themeSource = settings.theme();
  await installPlugin(ROOT, storage.HOME, process.platform === "win32" ? null : PYTHON_VENV).catch(() => {});
  // Exams and homework from older versions (or entered elsewhere) get their goal and plan steps.
  for (const kid of await storage.listKids()) {
    await goals.syncAppointments(kid.id).catch(() => 0);
    await storage.removeLeftoverTemp(kid.id).catch(() => 0);
    await recoverPractice(kid.id).catch(() => false); // a practice that was running when the app stopped is saved now
    await toJournal(kid.id).catch(() => 0); // a talk that was running when the app stopped (no note): its last messages go into the journal
  }
  // Usually a moment only: the window knows at once whether Claude Code is ready. At most 3 s (a hanging
  // `claude auth status`), then the window opens and gets the result when it comes.
  await Promise.race([tools.check().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  openWindow();
  startUpdates(); // looks for a newer version on GitHub soon, then every few hours
  // Jobs that were interrupted (crash, app closed while Claude was reading) start again.
  jobs.resumeJobs(() => win?.webContents.send("news", "inbox")).catch(() => {});
  // Adults: material that was left waiting (switched from kids, or the app stopped before approving) is approved now.
  jobs.approveWaiting(() => win?.webContents.send("news", "inbox")).catch(() => {});
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => { updater?.stop(); tools.stop(); ibisHosts.stopAll(); });
