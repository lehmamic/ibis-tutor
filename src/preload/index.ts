import { contextBridge, ipcRenderer } from 'electron';

import type { IbisApi } from '../shared/contracts/api.ts';
import type { IbisPageTarget } from '../shared/contracts/inputs.ts';

const ask =
  (channel: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(channel, ...args);

const api = {
  listKids: ask('kids:list'),
  createKid: ask('kids:create'),
  updateKid: ask('kids:update'),
  keepAvatar: ask('kids:keepAvatar'),
  removeAvatar: ask('kids:removeAvatar'),
  // Why: reading only; every change goes through one of the checked functions below.
  read: ask('data:read'),
  addSubject: ask('subjects:add'),
  setSubjectLanguages: ask('subjects:setLanguages'),
  setListening: ask('subjects:setListening'),
  chooseVoice: ask('subjects:chooseVoice'),
  workspace: ask('workspace:get'),
  subjectPage: ask('workspace:page'),
  setMission: ask('workspace:setMission'),
  correctTerm: ask('workspace:correctTerm'),
  setSourcePurpose: ask('workspace:setPurpose'),
  closeGap: ask('workspace:closeGap'),
  saveContact: ask('workspace:saveContact'),
  removeContact: ask('workspace:removeContact'),
  saveNote: ask('workspace:saveNote'),
  removeNote: ask('workspace:removeNote'),
  correctRecord: ask('workspace:correctRecord'),
  recentSessions: ask('session:list'),
  deleteKid: ask('kids:delete'),
  settings: ask('settings:get'),
  setMode: ask('settings:setMode'),
  agents: ask('settings:getAgents'),
  setAgents: ask('settings:setAgents'),
  setTheme: ask('settings:setTheme'),
  setWeekStart: ask('settings:setWeekStart'),
  setSourceSearch: ask('settings:setSourceSearch'),
  setLessonApproval: ask('settings:setLessonApproval'),
  setRewards: ask('settings:setRewards'),
  setPracticeAmounts: ask('settings:setAmounts'),
  openVoiceSettings: ask('settings:openVoices'),
  pickDataFolder: ask('settings:pickFolder'),
  moveDataFolder: ask('settings:moveFolder'),
  retryDataFolder: ask('settings:retryFolder'),
  useDefaultDataFolder: ask('settings:defaultFolder'),
  updates: ask('updates:get'),
  checkUpdates: ask('updates:check'),
  setAutoUpdate: ask('updates:setAuto'),
  setUpdateChannel: ask('updates:setChannel'),
  installUpdate: ask('updates:install'),
  reportError: ask('log:renderer'),
  openLog: ask('log:open'),
  saveLog: ask('log:save'),
  markStartup: ask('log:startup'),
  readLog: ask('log:read'),
  openLogViewer: ask('log:viewer'),
  prepareFeedback: ask('feedback:prepare'),
  sendFeedback: ask('feedback:send'),
  submitFeedback: ask('feedback:submit'),
  feedbackDrafts: ask('feedback:drafts'),
  feedbackDraft: ask('feedback:draft'),
  discardFeedback: ask('feedback:discard'),
  showFeedbackFiles: ask('feedback:show'),
  copyFeedback: ask('feedback:copy'),
  onMenu: (fn: (action: unknown) => void) => {
    const listener = (_e: unknown, action: unknown) => fn(action);
    ipcRenderer.on('menu', listener);
    return () => {
      ipcRenderer.removeListener('menu', listener);
    };
  },
  onUpdate: (fn: (view: unknown) => void) => {
    const listener = (_e: unknown, view: unknown) => fn(view);
    ipcRenderer.on('update', listener);
    return () => {
      ipcRenderer.removeListener('update', listener);
    };
  },
  tools: ask('tools:get'),
  checkTools: ask('tools:check'),
  installAgent: ask('tools:install'),
  updateAgent: ask('tools:update'),
  chooseAgent: ask('tools:choose'),
  agentUsage: ask('tools:usage'),
  loginAgent: ask('tools:login'),
  sendLoginCode: ask('tools:code'),
  openLoginPage: ask('tools:openLogin'),
  cancelTools: ask('tools:cancel'),
  testAgent: ask('tools:test'),
  toolsInTerminal: ask('tools:terminal'),
  installPython: ask('tools:python'),
  installXcodeTools: ask('tools:xcode'),
  openPythonDownload: ask('tools:pythonDownload'),
  onTools: (fn: (view: unknown) => void) => {
    const listener = (_e: unknown, view: unknown) => fn(view);
    ipcRenderer.on('tools', listener);
    return () => {
      ipcRenderer.removeListener('tools', listener);
    };
  },
  parentsOpen: ask('parents:isOpen'),
  hasParentPassword: ask('parents:hasPassword'),
  setParentPassword: ask('parents:setPassword'),
  parentLogin: ask('parents:login'),
  parentLogout: ask('parents:logout'),
  drawAvatar: ask('claude:avatar'),
  cancelAvatar: ask('claude:avatarCancel'),
  makeExercises: ask('exercises:make'),
  uploadMaterial: ask('material:upload'),
  uploadHomework: ask('material:homework'),
  inbox: ask('inbox:list'),
  decide: ask('inbox:decide'),
  addMaterialText: ask('material:text'),
  addMaterialLink: ask('material:addLink'),
  openFind: ask('material:openFind'),
  correctMaterial: ask('material:correct'),
  materialList: ask('material:list'),
  materialOverview: ask('material:overview'),
  withdrawMaterial: ask('material:withdraw'),
  retryJob: ask('inbox:retry'),
  cancelJob: ask('inbox:cancel'),
  jobTimings: ask('inbox:timings'),
  removeMaterialFile: ask('material:removeFile'),
  replaceMaterialFile: ask('material:replaceFile'),
  materialPreview: ask('material:preview'),
  reportMismatch: ask('representation:mismatch'),
  taskOriginal: ask('representation:original'),
  representationStats: ask('representation:stats'),
  addTopic: ask('topics:add'),
  renameTopic: ask('topics:rename'),
  setTopicStatus: ask('topics:setStatus'),
  setTopicMethod: ask('topics:setMethod'),
  mergeTopic: ask('topics:merge'),
  moveMaterial: ask('topics:moveMaterial'),
  topicStats: ask('topics:stats'),
  contentCounts: ask('content:counts'),
  topicDetails: ask('topics:details'),
  topics: ask('topics:list'),
  practiceScopes: ask('topics:scopes'),
  planView: ask('plan:view'),
  planReadiness: ask('plan:readiness'),
  createWorksheet: ask('worksheets:create'),
  listWorksheets: ask('worksheets:list'),
  openWorksheet: ask('worksheets:open'),
  removeWorksheet: ask('worksheets:remove'),
  worksheetResult: ask('worksheets:result'),
  correctWorksheetReading: ask('worksheets:correct'),
  giveSheetFeedback: ask('worksheets:feedback'),
  sheetFeedback: ask('worksheets:feedbackList'),
  changeSheetFeedback: ask('worksheets:feedbackChange'),
  removeSheetFeedback: ask('worksheets:feedbackRemove'),
  listLessons: ask('lessons:list'),
  getLesson: ask('lessons:get'),
  answerLesson: ask('lessons:answer'),
  finishLesson: ask('lessons:finish'),
  withdrawLesson: ask('lessons:withdraw'),
  noticeLesson: ask('lessons:notice'),
  listReferences: ask('references:list'),
  getReference: ask('references:get'),
  printReference: ask('references:print'),
  withdrawReference: ask('references:withdraw'),
  getGlossaryPage: ask('glossary:page'),
  printGlossary: ask('glossary:print'),
  returnWorksheet: ask('worksheets:return'),
  addWorksheetPhotos: ask('worksheets:addPhotos'),
  addGoal: ask('goals:add'),
  updateGoal: ask('goals:update'),
  dropGoal: ask('goals:drop'),
  updateStep: ask('goals:updateStep'),
  addAppointment: ask('goals:addAppointment'),
  deleteAppointment: ask('goals:deleteAppointment'),
  ibisOpen: ask('ibis:open'),
  ibisView: ask('ibis:view'),
  ibisSay: ask('ibis:say'),
  ibisPage: ask('ibis:page'),
  ibisForm: ask('ibis:form'),
  practiceStart: ask('ibis:practiceStart'),
  aloneStart: ask('practice:start'),
  aloneAnswer: ask('practice:answer'),
  aloneNext: ask('practice:next'),
  listen: ask('practice:listen'),
  aloneFinish: ask('practice:finish'),
  practiceAct: ask('ibis:practiceAct'),
  onIbis: (fn: (kidId: string, view: unknown) => void) => {
    const listener = (_e: unknown, kidId: string, view: unknown) => fn(kidId, view);
    ipcRenderer.on('ibis', listener);
    return () => {
      ipcRenderer.removeListener('ibis', listener);
    };
  },
  onIbisPage: (fn: (kidId: string, page: string, focus?: string, target?: IbisPageTarget) => void) => {
    const listener = (_e: unknown, kidId: string, page: string, focus?: string, target?: IbisPageTarget) =>
      fn(kidId, page, focus, target);
    ipcRenderer.on('ibis-page', listener);
    return () => {
      ipcRenderer.removeListener('ibis-page', listener);
    };
  },
  onJobEnded: (fn: (note: unknown) => void) => {
    const listener = (_e: unknown, note: unknown) => fn(note);
    ipcRenderer.on('job-ended', listener);
    return () => {
      ipcRenderer.removeListener('job-ended', listener);
    };
  },
  onJobOpen: (fn: (note: unknown) => void) => {
    const listener = (_e: unknown, note: unknown) => fn(note);
    ipcRenderer.on('job-open', listener);
    return () => {
      ipcRenderer.removeListener('job-open', listener);
    };
  },
  onNews: (fn: (what: string) => void) => {
    const listener = (_e: unknown, what: string) => fn(what);
    ipcRenderer.on('news', listener);
    return () => {
      ipcRenderer.removeListener('news', listener);
    };
  },
} as IbisApi;

contextBridge.exposeInMainWorld('ibis', api);
