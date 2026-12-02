// The desktop app's data folder (the Electron app's userData: app data, then `kuraa`, which this app keeps using),
// worked out alike by the shell (src-tauri/src/code.rs, data_folder) and by the host it starts (host.ts): the two must
// name one folder, or the code the shell downloads is not where the host looks, and settings are kept twice (0243).
// A variable set but empty, or (XDG's) not an absolute path, counts as not set, as the XDG spec says.
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

export function appDataFolder(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home = homedir()): string {
  if (env.KURAA_USER_DATA) return resolve(env.KURAA_USER_DATA);
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'kuraa');
  if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'kuraa');
  const xdg = env.XDG_CONFIG_HOME;
  return join(xdg && isAbsolute(xdg) ? xdg : join(home, '.config'), 'kuraa');
}
