// preload/index.ts – The bridge between the user interface and the engine room.
//
// For safety, the user interface (what you see) may not touch files itself.
// It may only call these functions. Each one sends a message to main.js,
// and main.js decides what is allowed. Like a counter at the post office:
// you hand in a note and get an answer, but you may not walk into the storage room.

import { contextBridge, ipcRenderer } from "electron";
import type { IbisApi } from "../shared/types.ts";

const ask = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

const api = {
  // kids and profiles
  listKids: ask("kids:list"),
  createKid: ask("kids:create"),            // parents only
  updateKid: ask("kids:update"),            // parents: everything · kid: nickname and picture
  // data of one kid
  read: ask("data:read"),
  write: ask("data:write"),
  saveSession: ask("session:save"),
  recentSessions: ask("session:list"),
  // parents
  hasParentPassword: ask("parents:hasPassword"),
  setParentPassword: ask("parents:setPassword"),
  parentLogin: ask("parents:login"),
  parentLogout: ask("parents:logout"),
  // Claude Code
  askIbis: ask("claude:ask"),
  drawAvatar: ask("claude:avatar"),
  makeExercises: ask("exercises:make"),
  uploadMaterial: ask("material:upload"),
  inbox: ask("inbox:list"),
  decide: ask("inbox:decide"),              // parents only
  retryJob: ask("inbox:retry"),
  // worksheet as PDF
  createWorksheet: ask("worksheet:create"),
  // learning goals and the plan
  addGoal: ask("goals:add"),
  updateStep: ask("goals:updateStep"),
  addAppointment: ask("goals:addAppointment"),
  deleteAppointment: ask("goals:deleteAppointment"),
  // practice with Ibis (Claude leads the session)
  tutorStart: ask("tutor:start"),
  tutorView: ask("tutor:view"),
  tutorAct: ask("tutor:act"),
  tutorClose: ask("tutor:close"),
  onTutor: (fn: (view: unknown) => void) => {
    const listener = (_e: unknown, view: unknown) => fn(view);
    ipcRenderer.on("tutor", listener);
    return () => { ipcRenderer.removeListener("tutor", listener); };
  },
  // news from the engine room, e.g. "Claude is done"
  onNews: (fn: (what: string) => void) => {
    const listener = (_e: unknown, what: string) => fn(what);
    ipcRenderer.on("news", listener);
    return () => { ipcRenderer.removeListener("news", listener); };
  },
} as IbisApi; // the type promises the user interface exactly these functions

contextBridge.exposeInMainWorld("ibis", api);
