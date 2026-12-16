import { describe, expect, it } from 'vitest';
import { addedBefore, devicesWithBrowsers, identityHolder, type KeyRow } from '../src/yourDevices.js';

const key = (c: string) => c.repeat(64);
const row = (k: string, name: string, o: Partial<KeyRow> = {}): KeyRow => ({ key: key(k), name, names: [], here: false, serverDevice: false, seen: null, ...o });

describe('your devices, each browser within its server’s row (0533)', () => {
  const mac = row('a', 'Mateo’s Mac', { here: true });
  const serverDevice = row('b', 'On kuraa.mateo.lol', { names: ['On kuraa.mateo.lol'], serverDevice: true, seen: 2000 });
  const phone = row('c', 'iPhone', { seen: 1000 });
  const safari = row('d', 'Safari on macOS, on kuraa.mateo.lol');

  it('puts a browser within the server device your settings say it signs in through, named without the server', () => {
    const rows = devicesWithBrowsers([mac, serverDevice, phone, safari], { [key('d')]: key('b') });
    expect(rows.map((r) => r.name)).toEqual(['Mateo’s Mac', 'On kuraa.mateo.lol', 'iPhone']);
    expect(rows[1]!.browsers).toEqual([{ key: key('d'), name: 'Safari on macOS, on kuraa.mateo.lol', label: 'Safari on macOS', seen: null }]);
    expect(rows[0]!.browsers).toEqual([]);
  });

  it('finds the server device by name for a browser approved before its server device was said', () => {
    const rows = devicesWithBrowsers([mac, serverDevice, phone, safari]);
    expect(rows.map((r) => r.key)).toEqual([key('a'), key('b'), key('c')]);
    expect(rows[1]!.browsers.map((b) => b.label)).toEqual(['Safari on macOS']);
  });

  it('keeps several browsers of one server within it, its seen the latest of them all', () => {
    const chrome = row('e', 'Chrome on Windows, on kuraa.mateo.lol', { seen: 5000 });
    const rows = devicesWithBrowsers([serverDevice, safari, chrome], { [key('d')]: key('b') });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.browsers.map((b) => b.label)).toEqual(['Safari on macOS', 'Chrome on Windows']);
    expect(rows[0]!.seen).toBe(5000);
  });

  it('leaves a browser a row of its own where its server device is not among your keys, or two server devices share the name', () => {
    expect(devicesWithBrowsers([mac, safari], { [key('d')]: key('b') }).map((r) => r.name)).toEqual(['Mateo’s Mac', 'Safari on macOS, on kuraa.mateo.lol']);
    const twin = row('f', 'On kuraa.mateo.lol', { serverDevice: true });
    expect(devicesWithBrowsers([serverDevice, twin, safari]).map((r) => r.browsers.length)).toEqual([0, 0, 0]);
    // Said by your settings, the server device is known even so.
    expect(devicesWithBrowsers([serverDevice, twin, safari], { [key('d')]: key('f') }).map((r) => r.browsers.length)).toEqual([0, 1]);
  });
});

describe('a device added before statements (0727)', () => {
  it('is one of your other devices not stated, never this one or a server device, and keeps the mark in its row', () => {
    expect(addedBefore({ thisComputer: false, stated: false })).toBe(true);
    expect(addedBefore({ thisComputer: false, stated: true })).toBe(false);
    // Not said either way (a host that does not say it): not marked.
    expect(addedBefore({ thisComputer: false })).toBe(false);
    expect(addedBefore({ thisComputer: true, stated: false })).toBe(false);
    expect(addedBefore({ thisComputer: false, held: true, stated: false })).toBe(false);
    const old = row('g', 'Old iPad', { before: true });
    expect(devicesWithBrowsers([row('a', 'Mac', { here: true }), old]).map((r) => !!r.before)).toEqual([false, true]);
  });
});

describe('the device keeping your identity (0454, 0748)', () => {
  const mac = key('a');
  const phone = key('c');

  it('is this device where it has the key, whatever your settings say', () => {
    expect(identityHolder({ keyHere: true, signing: mac, said: phone })).toEqual({ key: mac, goneHere: false });
    expect(identityHolder({ keyHere: true, signing: mac, said: null })).toEqual({ key: mac, goneHere: false });
  });

  it('is the one your settings name where this device has not the key', () => {
    expect(identityHolder({ keyHere: false, signing: mac, said: phone })).toEqual({ key: phone, goneHere: false });
    expect(identityHolder({ keyHere: false, signing: mac, said: null })).toEqual({ key: null, goneHere: false });
  });

  it('is not known where your settings name this device but it has not the key: tagged nowhere, said gone from here', () => {
    expect(identityHolder({ keyHere: false, signing: mac, said: mac })).toEqual({ key: null, goneHere: true });
  });
});
