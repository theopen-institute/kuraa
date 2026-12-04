// This device's name (decision 0332): what kind of device the page is on, and the name suggested from yours.
import { describe, expect, it } from 'vitest';
import { deviceKind, suggestDeviceName } from '../src/deviceName.js';

const on = (userAgent: string, maxTouchPoints = 0) => ({ userAgent, maxTouchPoints });

describe('a device’s name suggested', () => {
  it('tells the kind of device from the browser', () => {
    expect(deviceKind(on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5))).toBe('iPhone');
    expect(deviceKind(on('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5))).toBe('iPad');
    // An iPad asking for the desktop site says Macintosh: told apart by its touch screen.
    expect(deviceKind(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5))).toBe('iPad');
    expect(deviceKind(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'))).toBe('Mac');
    expect(deviceKind(on('Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36', 5))).toBe('phone');
    expect(deviceKind(on('Mozilla/5.0 (Linux; Android 15; SM-X910) Safari/537.36', 5))).toBe('tablet');
    expect(deviceKind(on('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0'))).toBe('PC');
    expect(deviceKind(on('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0'))).toBe('computer');
  });

  it('makes a name of your first name and the kind; the kind alone without a name', () => {
    expect(suggestDeviceName('  Ada Lovelace ', 'iPhone')).toBe('Ada’s iPhone');
    expect(suggestDeviceName('Bo', 'Mac')).toBe('Bo’s Mac');
    expect(suggestDeviceName('   ', 'PC')).toBe('PC');
  });
});
