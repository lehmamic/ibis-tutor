// Why: no user folders (/Users), drives (/Volumes) or temp folders, so a script cannot read the parents' files.
export const SYSTEM_READ = [
  '/System',
  '/usr',
  '/bin',
  '/sbin',
  '/dev',
  '/private/etc',
  '/etc',
  '/private/var/db',
  '/Library/Fonts',
  '/Library/Frameworks',
  '/Library/Developer/CommandLineTools',
  '/opt/homebrew',
];

export type ProfileParams = { SCRATCH: string; KID: string; SKILL: string; VENV: string; BASE: string };

const subpath = (p: string) => `(subpath "${p}")`;
const param = (name: keyof ProfileParams) => `(subpath (param "${name}"))`;

// Why the folders come in as parameters and never as text in the profile: a path with a quote or a bracket must not
// change the rules. Why "/" itself: Python's start reads the root folder's entry, not its contents.
export const SANDBOX_PROFILE = [
  '(version 1)',
  '(deny default)',
  '(allow process-fork)',
  `(allow process-exec ${param('VENV')} ${param('BASE')})`,
  '(allow file-read-metadata)',
  `(allow file-read* (literal "/") ${SYSTEM_READ.map(subpath).join(' ')})`,
  `(allow file-read* ${param('SKILL')} ${param('KID')} ${param('SCRATCH')} ${param('VENV')} ${param('BASE')})`,
  `(allow file-write* ${param('SCRATCH')} (literal "/dev/null"))`,
  '(allow sysctl-read)',
  '(allow ipc-posix-shm-read-data ipc-posix-shm-write-data)',
  '(allow mach-lookup (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.system.notification_center"))',
  '(deny network*)',
].join('\n');

export const profileArgs = (params: ProfileParams): string[] => [
  '-p',
  SANDBOX_PROFILE,
  ...Object.entries(params).flatMap(([name, value]) => ['-D', `${name}=${value}`]),
];
