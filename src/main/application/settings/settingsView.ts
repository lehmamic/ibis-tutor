// settingsView.ts – What the settings page shows. No mode saved yet: the very first start (null), unless kids or a
// password are there (e.g. a migration failed): then it is a folder for kids. Adults learn with a profile of their
// own; a missing data folder gets no new files, and while the folder moves nothing is made. A failure here must not
// break the settings: the app then shows the first step again.
import type { SettingsView } from '../../../shared/views/settings.ts';
import type { SettingsDeps } from './SettingsDeps.ts';

export async function settingsView(deps: SettingsDeps): Promise<SettingsView> {
  const { settings, location } = deps;
  const adultProfile =
    !settings.isAdults() || location.missing
      ? null
      : location.moving
        ? (settings.current().adultProfile ?? (await deps.mode.knownAdultProfile()))
        : await deps.mode.adultProfileId().catch((e: unknown) => {
            deps.logger.error('[adults] no profile', e);
            return null;
          });
  return {
    mode: settings.mode() ?? ((await deps.access.isFirstStart()) ? null : 'kids'),
    model: settings.model(),
    modelFixed: settings.modelFixed,
    dataFolder: location.home,
    dataFolderFixed: location.fixed,
    dataFolderMissing: location.missing,
    hasPassword: location.missing ? Boolean(location.chosenLock()) : await deps.password.hasPassword(),
    theme: settings.theme(),
    weekStart: settings.weekStart(),
    version: deps.app.version(),
    adultProfile,
  };
}
