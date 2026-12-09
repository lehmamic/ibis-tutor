// preload/index.ts – The bridge between the user interface and the engine room.
//
// For safety, the user interface (what you see) may not touch files itself.
// It may only call these functions. Each one sends a message to main.js,
// and main.js decides what is allowed. Like a counter at the post office:
// you hand in a note and get an answer, but you may not walk into the storage room.

import { contextBridge, ipcRenderer } from "electron";
import type { IbisApi } from "../shared/contracts/api.ts";

const ask = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

const api = {
  // kids and profiles
  listKids: ask("kids:list"),
  createKid: ask("kids:create"),            // parents only
  updateKid: ask("kids:update"),            // parents: everything · kid: nickname and picture
  // data of one kid
  read: ask("data:read"),                  // reading only: every change goes through a checked function below
  addSubject: ask("subjects:add"),
  recentSessions: ask("session:list"),
  deleteKid: ask("kids:delete"),            // parents only
  // settings (for kids or adults, Claude model, data folder)
  settings: ask("settings:get"),
  setMode: ask("settings:setMode"),         // parents only (except the very first start)
  setModel: ask("settings:setModel"),       // parents only
  setTheme: ask("settings:setTheme"),       // parents only
  setWeekStart: ask("settings:setWeekStart"), // parents only
  pickDataFolder: ask("settings:pickFolder"), // parents only
  moveDataFolder: ask("settings:moveFolder"), // parents only, restarts the app
  retryDataFolder: ask("settings:retryFolder"), // only when the data folder is missing: restart
  useDefaultDataFolder: ask("settings:defaultFolder"), // only when the data folder is missing: back to ~/.ibis-tutor
  // updates of the app (see src/main/updates.ts)
  updates: ask("updates:get"),
  checkUpdates: ask("updates:check"),
  setAutoUpdate: ask("updates:setAuto"),     // parents only
  setUpdateChannel: ask("updates:setChannel"), // parents only
  installUpdate: ask("updates:install"),     // restarts the app with the new version
  onUpdate: (fn: (view: unknown) => void) => {
    const listener = (_e: unknown, view: unknown) => fn(view);
    ipcRenderer.on("update", listener);
    return () => { ipcRenderer.removeListener("update", listener); };
  },
  // Claude Code on this computer: check, install, log in (see src/main/tools.ts)
  tools: ask("tools:get"),
  checkTools: ask("tools:check"),
  installClaude: ask("tools:install"),      // parents only
  loginClaude: ask("tools:login"),          // parents only
  sendLoginCode: ask("tools:code"),         // parents only
  openLoginPage: ask("tools:openLogin"),    // parents only
  cancelTools: ask("tools:cancel"),         // parents only
  toolsInTerminal: ask("tools:terminal"),   // parents only
  installPython: ask("tools:python"),       // parents only
  installXcodeTools: ask("tools:xcode"),    // parents only
  openPythonDownload: ask("tools:pythonDownload"),
  onTools: (fn: (view: unknown) => void) => {
    const listener = (_e: unknown, view: unknown) => fn(view);
    ipcRenderer.on("tools", listener);
    return () => { ipcRenderer.removeListener("tools", listener); };
  },
  // parents
  parentsOpen: ask("parents:isOpen"),
  hasParentPassword: ask("parents:hasPassword"),
  setParentPassword: ask("parents:setPassword"),
  parentLogin: ask("parents:login"),
  parentLogout: ask("parents:logout"),
  // Claude Code
  drawAvatar: ask("claude:avatar"),
  makeExercises: ask("exercises:make"),
  uploadMaterial: ask("material:upload"),
  inbox: ask("inbox:list"),
  decide: ask("inbox:decide"),              // parents only
  addMaterialText: ask("material:text"),
  correctMaterial: ask("material:correct"),
  materialList: ask("material:list"),
  materialOverview: ask("material:overview"), // parents only
  withdrawMaterial: ask("material:withdraw"), // parents only
  retryJob: ask("inbox:retry"),
  // topics of a subject
  addTopic: ask("topics:add"),
  updateTopic: ask("topics:update"),
  mergeTopic: ask("topics:merge"),
  moveMaterial: ask("topics:moveMaterial"),
  topicStats: ask("topics:stats"),          // what the pages show per topic (GetTopicStats)
  // worksheet as PDF
  createWorksheet: ask("worksheets:create"),
  listWorksheets: ask("worksheets:list"),
  openWorksheet: ask("worksheets:open"),
  returnWorksheet: ask("worksheets:return"),
  // learning goals and the plan
  addGoal: ask("goals:add"),
  updateGoal: ask("goals:update"),
  dropGoal: ask("goals:drop"),
  updateStep: ask("goals:updateStep"),
  addAppointment: ask("goals:addAppointment"),
  deleteAppointment: ask("goals:deleteAppointment"),
  // Ibis: the panel and practice sessions led by Ibis
  ibisOpen: ask("ibis:open"),
  ibisView: ask("ibis:view"),
  ibisSay: ask("ibis:say"),
  ibisPage: ask("ibis:page"),
  ibisForm: ask("ibis:form"),
  practiceStart: ask("ibis:practiceStart"),
  aloneStart: ask("practice:start"),          // a practice alone: start, answer, «Weiter», end (presentation/ipc/practiceChannels.ts)
  aloneAnswer: ask("practice:answer"),
  aloneNext: ask("practice:next"),
  aloneFinish: ask("practice:finish"),
  practiceAct: ask("ibis:practiceAct"),
  onIbis: (fn: (kidId: string, view: unknown) => void) => {
    const listener = (_e: unknown, kidId: string, view: unknown) => fn(kidId, view);
    ipcRenderer.on("ibis", listener);
    return () => { ipcRenderer.removeListener("ibis", listener); };
  },
  onIbisPage: (fn: (kidId: string, page: string, focus?: string) => void) => {
    const listener = (_e: unknown, kidId: string, page: string, focus?: string) => fn(kidId, page, focus);
    ipcRenderer.on("ibis-page", listener);
    return () => { ipcRenderer.removeListener("ibis-page", listener); };
  },
  // news from the engine room, e.g. "Claude is done"
  onNews: (fn: (what: string) => void) => {
    const listener = (_e: unknown, what: string) => fn(what);
    ipcRenderer.on("news", listener);
    return () => { ipcRenderer.removeListener("news", listener); };
  },
} as IbisApi; // the type promises the user interface exactly these functions

contextBridge.exposeInMainWorld("ibis", api);
