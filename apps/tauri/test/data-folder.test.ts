// The desktop app's data folder, as the host works it out (dataFolder.ts): the same as the shell's (code.rs,
// data_folder_for, tested there alike), an empty or relative XDG_CONFIG_HOME taken as not set (0243).
import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';
import { appDataFolder } from '../src/dataFolder.js';

describe('the data folder', () => {
  it('is the shell’s: what is set but empty, or XDG’s not absolute, counts as not set', () => {
    const linux = (env: NodeJS.ProcessEnv) => appDataFolder(env, 'linux', '/home/ada');
    expect(linux({ XDG_CONFIG_HOME: '' })).toBe('/home/ada/.config/kuraa');
    expect(linux({ XDG_CONFIG_HOME: 'conf' })).toBe('/home/ada/.config/kuraa');
    expect(linux({ XDG_CONFIG_HOME: '/xdg' })).toBe('/xdg/kuraa');
    expect(linux({ KURAA_USER_DATA: '' })).toBe('/home/ada/.config/kuraa');
    expect(linux({ KURAA_USER_DATA: 'data' })).toBe(resolve('data'));
    expect(appDataFolder({}, 'darwin', '/Users/ada')).toBe('/Users/ada/Library/Application Support/kuraa');
    expect(appDataFolder({ APPDATA: '' }, 'win32', 'C:/Users/ada')).toBe(join('C:/Users/ada', 'AppData', 'Roaming', 'kuraa'));
  });
});
