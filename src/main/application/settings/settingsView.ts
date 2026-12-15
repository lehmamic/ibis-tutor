import type { SettingsView } from '../../../shared/views/settings.ts';
import type { SettingsDeps } from './SettingsDeps.ts';

export async function settingsView(deps: SettingsDeps): Promise<SettingsView> {
  const { settings, location } = deps;
  // Why the catch below: a failure here must not break the settings; the app then shows the first step again.
  const adultProfile =
    !settings.isAdults() || location.missing
      ? null
      : location.moving
        ? (settings.current().adultProfile ?? (await deps.mode.knownAdultProfile()))
        : await deps.mode.adultProfileId().catch((e: unknown) => {
            deps.logger.warn('settings', 'adultProfile.missing', {}, e);
            return null;
          });
  return {
    // Why: no mode saved but kids or a password there (e.g. a migration failed) is a folder for kids.
    mode: settings.mode() ?? ((await deps.access.isFirstStart()) ? null : 'kids'),
    model: settings.model(),
    modelFixed: settings.modelFixed,
    dataFolder: location.home,
    dataFolderFixed: location.fixed,
    dataFolderMissing: location.missing,
    hasPassword: location.missing ? Boolean(location.chosenLock()) : await deps.password.hasPassword(),
    theme: settings.theme(),
    weekStart: settings.weekStart(),
    sourceSearch: settings.sourceSearch(),
    // Why only for adults: the switch is there for an adult who learns alone; a child always sees the rewards.
    rewards: !settings.isAdults() || settings.rewards(),
    version: deps.app.version(),
    adultProfile,
  };
}
