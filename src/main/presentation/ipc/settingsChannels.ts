import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { LogInCommand } from '../../application/parents/commands/LogIn.ts';
import { LogOutCommand } from '../../application/parents/commands/LogOut.ts';
import { SetPasswordCommand } from '../../application/parents/commands/SetPassword.ts';
import { HasPasswordQuery } from '../../application/parents/queries/HasPassword.ts';
import { IsParentsOpenQuery } from '../../application/parents/queries/IsParentsOpen.ts';
import { MoveFolderCommand } from '../../application/settings/commands/MoveFolder.ts';
import { OpenVoiceSettingsCommand } from '../../application/settings/commands/OpenVoiceSettings.ts';
import { PickFolderCommand } from '../../application/settings/commands/PickFolder.ts';
import { RetryFolderCommand } from '../../application/settings/commands/RetryFolder.ts';
import { SetAgentsCommand } from '../../application/settings/commands/SetAgents.ts';
import { SetLessonApprovalCommand } from '../../application/settings/commands/SetLessonApproval.ts';
import { SetModeCommand } from '../../application/settings/commands/SetMode.ts';
import { SetPracticeAmountsCommand } from '../../application/settings/commands/SetPracticeAmounts.ts';
import { SetRewardsCommand } from '../../application/settings/commands/SetRewards.ts';
import { SetSourceSearchCommand } from '../../application/settings/commands/SetSourceSearch.ts';
import { SetThemeCommand } from '../../application/settings/commands/SetTheme.ts';
import { SetWeekStartCommand } from '../../application/settings/commands/SetWeekStart.ts';
import { UseDefaultFolderCommand } from '../../application/settings/commands/UseDefaultFolder.ts';
import { GetAgentsQuery } from '../../application/settings/queries/GetAgents.ts';
import { GetSettingsQuery } from '../../application/settings/queries/GetSettings.ts';
import { CheckAgentUsageCommand } from '../../application/setup/commands/CheckAgentUsage.ts';
import { CheckSetupCommand } from '../../application/setup/commands/CheckSetup.ts';
import { ChooseAgentCommand } from '../../application/setup/commands/ChooseAgent.ts';
import { RunSetupStepCommand } from '../../application/setup/commands/RunSetupStep.ts';
import { TestAgentCommand } from '../../application/setup/commands/TestAgent.ts';
import { GetSetupQuery } from '../../application/setup/queries/GetSetup.ts';
import { CheckForUpdatesCommand } from '../../application/updates/commands/CheckForUpdates.ts';
import { InstallUpdateCommand } from '../../application/updates/commands/InstallUpdate.ts';
import { SetAutoUpdatesCommand } from '../../application/updates/commands/SetAutoUpdates.ts';
import { SetUpdateChannelCommand } from '../../application/updates/commands/SetUpdateChannel.ts';
import { GetUpdatesQuery } from '../../application/updates/queries/GetUpdates.ts';
import { fields, type Register, sendFromWindow } from './channels.ts';

export function registerSettingsChannels(register: Register, mediator: Mediator): void {
  register('parents:hasPassword', () => mediator.send(HasPasswordQuery, {}));
  register('parents:isOpen', () => mediator.send(IsParentsOpenQuery, {}));
  register('parents:setPassword', (password) => mediator.send(SetPasswordCommand, { password }));
  register('parents:login', (password) => mediator.send(LogInCommand, { password }));
  register('parents:logout', () => mediator.send(LogOutCommand, {}));

  register('settings:get', () => mediator.send(GetSettingsQuery, {}));
  register('settings:setMode', (mode) => mediator.send(SetModeCommand, { mode: mode as 'kids' }));
  register('settings:getAgents', () => mediator.send(GetAgentsQuery, {}));
  register('settings:setAgents', (agents) => mediator.send(SetAgentsCommand, { agents: agents as [] }));
  register('settings:setTheme', (theme) => mediator.send(SetThemeCommand, { theme: theme as 'system' }));
  register('settings:setWeekStart', (day) => mediator.send(SetWeekStartCommand, { day }));
  register('settings:setSourceSearch', (on) => mediator.send(SetSourceSearchCommand, { on: on === true }));
  register('settings:setLessonApproval', (approval) =>
    mediator.send(SetLessonApprovalCommand, { approval: approval as 'review' }),
  );
  register('settings:setRewards', (on) => mediator.send(SetRewardsCommand, { on: on === true }));
  register('settings:setAmounts', (amounts) => sendFromWindow(mediator, SetPracticeAmountsCommand, fields(amounts)));
  register('settings:openVoices', () => mediator.send(OpenVoiceSettingsCommand, {}));
  register('settings:pickFolder', () => mediator.send(PickFolderCommand, {}));
  register('settings:retryFolder', () => mediator.send(RetryFolderCommand, {}));
  register('settings:defaultFolder', (password) => mediator.send(UseDefaultFolderCommand, { password }));
  register('settings:moveFolder', (folder, how) => mediator.send(MoveFolderCommand, { folder: folder as string, how }));

  register('updates:get', () => mediator.send(GetUpdatesQuery, {}));
  register('updates:check', () => mediator.send(CheckForUpdatesCommand, {}));
  register('updates:setAuto', (on) => mediator.send(SetAutoUpdatesCommand, { on }));
  register('updates:setChannel', (channel) => mediator.send(SetUpdateChannelCommand, { channel }));
  register('updates:install', () => mediator.send(InstallUpdateCommand, {}));

  register('tools:get', () => mediator.send(GetSetupQuery, {}));
  register('tools:check', () => mediator.send(CheckSetupCommand, {}));
  register('tools:test', (agentId) => mediator.send(TestAgentCommand, { agentId: agentId as 'claude' }));
  register('tools:usage', (agentId) => mediator.send(CheckAgentUsageCommand, { agentId: agentId as 'claude' }));
  register('tools:choose', (agentId) => mediator.send(ChooseAgentCommand, { agentId: agentId as 'claude' }));
  for (const step of ['install', 'update'] as const)
    register('tools:' + step, (agentId) => mediator.send(RunSetupStepCommand, { step, agentId: agentId as 'claude' }));
  register('tools:login', (agentId, withCode) =>
    mediator.send(RunSetupStepCommand, { step: 'login', agentId: agentId as 'claude', withCode: withCode === true }),
  );
  for (const step of ['openLogin', 'cancel', 'python', 'xcode', 'pythonDownload'] as const)
    register('tools:' + step, () => mediator.send(RunSetupStepCommand, { step }));
  register('tools:code', (code) => mediator.send(RunSetupStepCommand, { step: 'code', code }));
  register('tools:terminal', (agentId, kind) =>
    mediator.send(RunSetupStepCommand, { step: 'terminal', agentId: agentId as 'claude', kind: kind as 'login' }),
  );
}
