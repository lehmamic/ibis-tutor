// main/index.ts – The engine room of Ibis Tutor.
//
// An Electron app has two parts:
//  1. The main process (this file): opens the window, reads and saves files, starts Claude Code.
//  2. The user interface (folder src/renderer): what you see and click. It is a React web page.
// The two talk by sending messages (ipcMain.handle here, src/preload on the other side).

import { app, BrowserWindow, dialog, ipcMain, nativeTheme, powerMonitor, shell } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_AVATAR } from "../shared/avatars.ts";
import * as storage from "./storage.ts";
import * as password from "./password.ts";
import * as settings from "./settings.ts";
import { LOCATION_FILE, changeHome, checkTarget, chosenLock, forgetChosenHome, refreshLock } from "./location.ts";
import * as jobs from "./jobs.ts";
import { safeSvg } from "./claude.ts";
import { installPlugin } from "./plugin.ts";
import { fixPath } from "./shellPath.ts";
import { MIGRATIONS, migrate } from "./migrations/index.ts";
import * as ibisHosts from "./ibis/index.ts";
import { recoverPractice } from "./ibis/practice.ts";
import * as worksheets from "./worksheets.ts";
import * as material from "./material.ts";
import { listWorksheets, pushEvent } from "./learning.ts";
import * as goals from "./goals.ts";
import { ADULT_ID, adultProfileId, isAdultProfile } from "./adultProfile.ts";
import { SUBJECT_COLORS } from "../shared/subjectColors.ts";
import { createUpdater, type Updater } from "./updates.ts";
import { updateEngine } from "./updateEngine.ts";
import type { AppMode, IbisFormAnswer, UpdateChannel, KidChanges, KidFileName, KidFiles, NewKid, Profile, Session, SettingsView, Subject, TopicLevel, TutorAction } from "../shared/types.ts";

const ROOT = app.getAppPath(); // the project folder (where package.json is)
const ICON = path.join(ROOT, "resources/icon.png"); // the app icon (made from resources/icon-source.png by scripts/make-icon.sh)
let win: BrowserWindow | null = null;
let quitting = false;   // the app is closing (Ibis may still write its last note)
let waitingForNotes = false; // the quit waits for Ibis' last note (the windows are hidden)
let startAgain = false;       // opened again during that wait: start again once the note is written
function hideWindows(): void { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.hide(); }

// Only one Ibis Tutor at a time, so two apps never write the same folder. A second start brings this
// window to the front; during the quit it makes the app start again when it is done.
// The lock belongs to the app, not to the data folder: test starts with their own folder (IBIS_HOME …) skip it.
const ownFolder = !!(process.env.IBIS_SMOKE || process.env.IBIS_HOME || process.env.IBIS_CONFIG_DIR);
const firstInstance = ownFolder || app.requestSingleInstanceLock();
if (!firstInstance) app.exit(0); // the start below does nothing either, in case ready comes first
app.on("second-instance", () => {
  if (waitingForNotes) { startAgain = true; return; }
  if (quitting) return;
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});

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
  if (!parentsOpen()) throw new Error("Dafür braucht es das Eltern-Passwort.");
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
  w.on("session-end", () => { systemEnds = true; }); // Windows: logout or shutdown (macOS: powerMonitor below)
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
const MOVING_OK = new Set(["updates:get", "settings:get", "kids:list", "data:read", "session:list", "inbox:list", "material:list", "worksheets:list", "parents:hasPassword", "parents:isOpen", "ibis:view"]);
function handle(channel: string, fn: (...args: any[]) => unknown): void {
  ipcMain.handle(channel, async (_e, ...args: unknown[]) => {
    if (storage.HOME_CHOICE.missing && !MISSING_FOLDER_OK.has(channel)) return { error: "Der Datenordner fehlt." };
    if (moving && !MOVING_OK.has(channel)) return { error: "Ibis Tutor zieht gerade in einen anderen Ordner um." };
    try { return await fn(...args); } catch (err) { return { error: err instanceof Error ? err.message : String(err) }; }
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
  const subjects: Subject[] = (Array.isArray(d.subjects) ? d.subjects : []).filter((s) => SUBJECT_TEMPLATES[s])
    .map((s) => ({ id: s, ...SUBJECT_TEMPLATES[s], book: "", level: 1, stumblingBlocks: [], material: 0 }));
  await storage.writeKidFile(id, "profile.json", profile);
  await storage.writeKidFile(id, "subjects.json", subjects);
  await storage.writeKidFile(id, "appointments.json", []);
  return profile;
});

// Under the same lock as the stars of a practice session (storage.addStars): both rewrite profile.json.
handle("kids:update", (id: string, d: KidChanges) => storage.locked(storage.checkId(id) + "/profile", async () => {
    const p = await storage.readKidFile(id, "profile.json", null as unknown as Profile);
    if (!p) throw new Error("Kind nicht gefunden");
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
    if (changed.length) await pushEvent(p.id, "The profile was changed: " + changed.join(", ") + ".").catch(() => {});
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
handle("data:write", (id: string, name: KidFileName, content: KidFiles[KidFileName]) => {
  if (!storage.UI_WRITABLE.includes(name)) throw new Error("This file is changed through the app, not directly: " + name);
  const write = () => storage.writeKidFile(id, name, content as never);
  return name === "subjects.json" ? storage.locked(storage.practiceLock(storage.checkId(id)), write) : write(); // see practiceLock
});

// Save a practice session and update stars and the streak (days in a row).
handle("session:save", (id: string, session: Session) => storage.recordSession(id, session));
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
    if (m === "kids" && !(await password.hasPassword())) throw new Error("Lege zuerst ein Eltern-Passwort fest.");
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
  if (!settings.validModel(model)) throw new Error("Diesen Modellnamen kennt Claude Code nicht.");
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
  if (!settings.validWeekStart(d)) throw new Error("Diesen Wochentag kennt Ibis nicht.");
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
  if (storage.HOME_CHOICE.source === "env") throw new Error("Der Datenordner ist mit IBIS_HOME fest eingestellt.");
}
handle("settings:pickFolder", async () => {
  folderChangeable();
  const options = { title: "Neuer Datenordner", buttonLabel: "Wählen", properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[] };
  const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  if (r.canceled || !r.filePaths[0]) return null;
  return checkTarget(storage.HOME, r.filePaths[0]);
});
// The chosen folder is missing: try again (e.g. after plugging in the drive), or go back to ~/.ibis-tutor.
function restart(): void { setTimeout(() => { ibisHosts.stopAllWithNotes().finally(() => { app.relaunch(); app.exit(0); }); }, 200); }
handle("settings:retryFolder", () => { if (!storage.HOME_CHOICE.missing) throw new Error("Der Datenordner ist da."); restart(); return true; });
handle("settings:defaultFolder", async (pw: string) => {
  if (!storage.HOME_CHOICE.missing) throw new Error("Der Datenordner ist da.");
  const lock = chosenLock();
  if (lock && !(await password.matches(lock, pw))) throw new Error("Falsches Passwort.");
  await forgetChosenHome();
  restart();
  return true;
});
handle("settings:moveFolder", async (folder: string, how: "copy" | "use") => {
  folderChangeable();
  // Nothing may write into the old folder while it is copied: Ibis stops, and Claude's jobs must be done.
  if (how === "copy" && jobs.busyJobs() > 0) throw new Error("Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals.");
  moving = true;
  await ibisHosts.stopAllWithNotes(); // Ibis writes its last note into the old folder first, then the copy starts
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
const updaterOrFail = (): Updater => { if (!updater) throw new Error("Updates sind gerade nicht möglich."); return updater; };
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

// The update did not happen. Ibis was already stopped (a practice only in tutor/current.json).
//  • busy: a job of Claude started meanwhile. The app goes on: practices are saved, Ibis starts again when asked.
//  • error (or no quit in time): the app starts again, like after a crash (recoverPractice, resumeJobs).
const INSTALL_QUIT_MS = 2 * 60_000; // a slow install still quits in time; once the quit begins, the timer stops
let installTimer: ReturnType<typeof setTimeout> | null = null;
function installFailed(why: "busy" | "error" = "error"): void {
  if (installTimer) clearTimeout(installTimer);
  installTimer = null;
  if (!quitting || waitingForNotes) return; // a real quit is running
  if (why === "error") { app.relaunch(); app.exit(0); return; }
  quitting = false;
  startAgain = false;
  (async () => { for (const kid of await storage.listKids()) await recoverPractice(kid.id).catch(() => false); })()
    .catch(() => {})
    .finally(() => {
      if (!win || win.isDestroyed()) return;
      win.show();
      win.webContents.send("news", "plan"); // the screen loads again (a stopped practice is saved now)
    });
}

function startUpdates(): void {
  const { engine, available } = updateEngine();
  updater = createUpdater({
    engine, available, appVersion: app.getVersion(),
    onChange: (view) => win?.webContents.send("update", view),
    canSave: () => !moving, // the old folder is being copied: lastCheck may wait
    // Asked right before the restart (a download can take minutes): a job of Claude must not be cut off.
    canInstall: () => (jobs.busyJobs() > 0 ? "Claude arbeitet gerade noch an Material. Versuch es in ein paar Minuten nochmals." : moving ? "Ibis Tutor zieht gerade in einen anderen Ordner um." : null),
    // Ibis writes its last note first; a running practice is saved and goes on after the restart (see recoverPractice).
    beforeInstall: async () => {
      quitting = true;
      hideWindows();
      await ibisHosts.stopAllWithNotes();
      // The engine quits the app now. It can also fail without telling us: then the app comes back.
      installTimer = setTimeout(() => installFailed("error"), INSTALL_QUIT_MS);
    },
    installFailed,
  });
  updater.start().catch((err) => console.error("[updates]", err));
}

handle("claude:avatar", (description: string) => jobs.drawAvatar(text(description, 300), storage.HOME));

// Material: no subject to choose first, Claude finds it. A text works like a photo.
handle("material:upload", async (id: string, file: { name: string; bytes: ArrayBuffer }) => {
  const name = path.basename(String(file.name)).replace(/[^\w.\-äöüÄÖÜ]/g, "_").slice(0, 80);
  if (!/\.(jpe?g|png|heic|pdf)$/i.test(name)) throw new Error("Nur Fotos (JPG, PNG, HEIC) oder PDF.");
  const target = path.join(storage.kidFolder(id), "material", Date.now() + "-" + name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.from(file.bytes));
  // Claude works in the background; the user interface hears about it when something changes.
  jobs.readMaterial(id, path.basename(target), () => win?.webContents.send("news", "inbox")).catch(() => {});
  return true;
});
handle("material:text", async (id: string, value: string) => { await jobs.addMaterialText(storage.checkId(id), text(value, 4000), () => win?.webContents.send("news", "inbox")); return true; });
// The kid may correct subject, topics and goal while material waits; the parents always.
handle("material:correct", (id: string, materialId: string, change: { subject?: string; topics?: string[]; goalId?: string }) =>
  material.correctMaterial(storage.checkId(id), text(materialId, 60), {
    subject: change?.subject !== undefined ? text(change.subject, 20) : undefined,
    topics: Array.isArray(change?.topics) ? change.topics.map((t) => text(t, 60)) : undefined,
    goalId: change?.goalId !== undefined ? text(change.goalId, 60) : undefined,
  }, parentsOpen()));
handle("material:overview", (id: string) => { parentsOnly(); return material.materialOverview(storage.checkId(id)); });
handle("material:list", (id: string) => storage.readKidFile(storage.checkId(id), "material.json", []));
handle("material:withdraw", async (id: string, materialId: string) => { parentsOnly(); await material.withdrawMaterial(storage.checkId(id), text(materialId, 60)); return true; });
handle("exercises:make", async (id: string, subjectId: string) => {
  jobs.makeExercises(id, String(subjectId), () => win?.webContents.send("news", "inbox")).catch(() => {});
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
handle("goals:add", (id: string, d: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[] }) =>
  goals.addGoal(storage.checkId(id), { title: text(d?.title, 80), subject: text(d?.subject, 20), kind: d?.kind === "exam" ? "exam" : "topic", date: d?.date ? text(d.date, 10) : undefined, topics: Array.isArray(d?.topics) ? d.topics.slice(0, 30).map((t) => text(t, 120)) : [] }, "kid"));
handle("goals:update", (id: string, goalId: string, c: { title?: string; date?: string; topics?: string[]; subject?: string }) =>
  goals.updateGoal(storage.checkId(id), text(goalId, 60), {
    title: c?.title !== undefined ? text(c.title, 80) : undefined, date: c?.date !== undefined ? text(c.date, 10) : undefined,
    topics: Array.isArray(c?.topics) ? c.topics.slice(0, 30).map((t) => text(t, 120)) : undefined, subject: c?.subject ? text(c.subject, 20) : undefined,
  }, "kid"));
handle("goals:drop", (id: string, goalId: string) => goals.dropGoal(storage.checkId(id), text(goalId, 60), "kid"));
handle("goals:updateStep", (id: string, stepId: string, change: { status?: "open" | "done" | "skipped"; date?: string; medium?: "paper" | "screen" }) =>
  goals.updateStep(storage.checkId(id), text(stepId, 60), { status: change?.status, date: change?.date ? text(change.date, 10) : undefined, medium: change?.medium }, "kid"));
handle("goals:addAppointment", (id: string, a: { type: "exam" | "homework"; subject: string; title: string; date: string; minutes?: number }) =>
  goals.addAppointment(storage.checkId(id), { type: a?.type === "exam" ? "exam" : "homework", subject: text(a?.subject, 20), title: text(a?.title, 80), date: text(a?.date, 10), minutes: Number(a?.minutes) || undefined }));
handle("goals:deleteAppointment", (id: string, appointmentId: string) => goals.deleteAppointment(storage.checkId(id), text(appointmentId, 60)));

// Ibis: the panel on every page, and practice sessions led by Ibis (see ibis/).
ibisHosts.connectScreen({
  // Ibis may still work while the app quits (its last note): the window can be gone by then.
  push: (kidId, view) => { if (win && !win.isDestroyed()) win.webContents.send("ibis", kidId, view); },
  openPage: (kidId, page, focus) => { if (win && !win.isDestroyed()) win.webContents.send("ibis-page", kidId, page, focus); },
  print: (html) => printPdf(html),
  openFile: (file) => { if (!quitting) openFile(file); },
  news: () => { if (win && !win.isDestroyed()) win.webContents.send("news", "plan"); },
});
const page = (p: unknown) => text(p, 20) || "today";
handle("ibis:open", async (id: string, p: string) => { const h = await ibisHosts.host(storage.checkId(id)); h.open(page(p)); return h.view(); });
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
handle("ibis:practiceStart", async (id: string, input: { subjectId?: string; stepId?: string; mode?: "learn" | "test" }) =>
  (await ibisHosts.host(storage.checkId(id))).startPractice({
    subjectId: input?.subjectId ? text(input.subjectId, 20) : undefined, stepId: input?.stepId ? text(input.stepId, 60) : undefined, mode: input?.mode === "test" ? "test" : "learn",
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
handle("worksheets:create", async (id: string, input: { stepId?: string; subjectId?: string; goalId?: string; topic?: string }) => {
  const kid = storage.checkId(id);
  const opt = (value: unknown, max: number) => (value ? text(value, max) : undefined);
  const sheet = await worksheets.fallbackWorksheet(kid, { stepId: opt(input?.stepId, 60), subjectId: opt(input?.subjectId, 20), goalId: opt(input?.goalId, 60), topic: opt(input?.topic, 60) }, printPdf);
  await pushEvent(kid, `Kid made worksheet ${sheet.code} (${sheet.id}) «${sheet.title}» by hand${sheet.stepId ? " for step " + sheet.stepId : ""}.`);
  openFile(worksheets.worksheetPdf(kid, sheet.id));
  return sheet;
});
handle("worksheets:list", (id: string) => listWorksheets(storage.checkId(id)));
// The filled-in sheet comes back as a photo. Claude checks it in the background (a resumable job).
handle("worksheets:return", async (id: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }) => {
  if (!/^ws-[a-z0-9-]+$/.test(String(sheetId))) throw new Error("Invalid worksheet");
  if (!(file?.bytes instanceof ArrayBuffer) || file.bytes.byteLength > 25_000_000) throw new Error("Das Foto ist zu gross.");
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
  if (!firstInstance) return;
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
  await installPlugin(ROOT, storage.HOME).catch(() => {});
  // Exams and homework from older versions (or entered elsewhere) get their goal and plan steps.
  for (const kid of await storage.listKids()) {
    await goals.syncAppointments(kid.id).catch(() => 0);
    await recoverPractice(kid.id).catch(() => false); // a practice that was running when the app stopped is saved now
    await material.syncMaterialIndex(kid.id).catch(() => 0); // material from older versions gets its entry
  }
  openWindow();
  startUpdates(); // looks for a newer version on GitHub soon, then every few hours
  // Jobs that were interrupted (crash, app closed while Claude was reading) start again.
  jobs.resumeJobs(() => win?.webContents.send("news", "inbox")).catch(() => {});
  // Adults: material that was left waiting (switched from kids, or the app stopped before approving) is approved now.
  jobs.approveWaiting(() => win?.webContents.send("news", "inbox")).catch(() => {});
});
app.on("window-all-closed", () => app.quit());
// Quitting during a talk: Ibis first writes its journal note (a few seconds at most), so the next start
// knows what was said. The panel itself starts empty at every start.
// A logout or shutdown is never held up: cancelling the quit there would cancel the shutdown on macOS.
let notesWritten = false;
let systemEnds = false;
app.whenReady().then(() => powerMonitor.on("shutdown", () => { systemEnds = true; }));
app.on("before-quit", (event) => {
  updater?.stop();
  if (installTimer) { clearTimeout(installTimer); installTimer = null; } // the install does quit
  quitting = true;
  if (notesWritten || systemEnds || !ibisHosts.needNotes()) { ibisHosts.stopAll(); return; }
  event.preventDefault();
  notesWritten = true;
  waitingForNotes = true;
  hideWindows();
  ibisHosts.stopAllWithNotes().finally(() => { if (startAgain) app.relaunch(); app.quit(); });
});
