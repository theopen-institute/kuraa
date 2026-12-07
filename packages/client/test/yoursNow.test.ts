// Your workspaces on your other devices (0376): under the list, how far this device has heard from your others (0461),
// so a list that lacks a workspace says why it may.
import { describe, expect, it } from 'vitest';
import { yoursAskLine, yoursShown, yoursSyncLine } from '../src/yoursNow.js';

const at = Date.UTC(2026, 11, 7, 12);
const hours = (n: number) => at - n * 3_600_000;

describe('yoursSyncLine', () => {
  it('says your settings are still arriving, before anything else', () => {
    expect(yoursSyncLine({ workspaces: [], arriving: true, computers: [{ name: 'MacBook', online: true, lastSeen: at }] }, at))
      .toBe('Your settings are still coming from your other device. Your workspaces show here once they arrive.');
  });

  it('names the devices connected now, and that one just added there can take a few minutes', () => {
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [{ name: 'MacBook', online: true, lastSeen: at }, { name: 'iPhone', online: false, lastSeen: hours(3) }] }, at))
      .toBe('Connected to MacBook. A workspace just added there can take a few minutes to show here.');
  });

  it('with none connected, names them all and when one last was', () => {
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [{ name: 'MacBook', online: false, lastSeen: hours(5) }, { name: 'iPhone', online: false, lastSeen: hours(2) }] }, at))
      .toBe('Not connected to MacBook and iPhone (last connected 2 hours ago). A workspace added there since shows here once one of them is on.');
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [{ name: 'MacBook', online: false, lastSeen: null }] }, at))
      .toBe('Not connected to MacBook. A workspace added there since shows here once it is on.');
  });

  it('says nothing where there is no other device', () => {
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [] }, at)).toBeNull();
  });
});

describe('yoursShown', () => {
  it('shows the list where there is one to copy or something to say, not where the hub keeps none of yours', () => {
    expect(yoursShown(null)).toBe(false);
    expect(yoursShown({ workspaces: [], arriving: false, computers: [] })).toBe(false);
    expect(yoursShown({ workspaces: [], arriving: true, computers: [] })).toBe(true);
    expect(yoursShown({ workspaces: [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook'] }], arriving: false, computers: [] })).toBe(true);
  });
});

// In a browser signed in to a server (0467): your computers asked for the list, as you confirm with your passkey.
describe('asked in a browser on a server (0467)', () => {
  const macbook = { name: 'MacBook', online: true, lastSeen: at };
  it('offers to ask, then again, saying what they answered; or why it cannot', () => {
    expect(yoursAskLine({ workspaces: [], arriving: false, computers: [macbook], ask: 'ask' }))
      .toEqual({ text: 'This server can’t see which workspaces are on your other devices. Ask them, and confirm with your passkey.', button: 'Ask your other devices…' });
    expect(yoursAskLine({ workspaces: [], arriving: false, computers: [macbook], ask: 'asked' }))
      .toEqual({ text: 'Your other devices have no workspace that isn’t here already.', button: 'Ask again…' });
    expect(yoursAskLine({ workspaces: [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook'] }], arriving: false, computers: [macbook], ask: 'asked' })?.button).toBe('Ask again…');
    expect(yoursAskLine({ workspaces: [], arriving: false, computers: [macbook], ask: 'no-key' })?.button).toBeNull();
  });

  it('says nothing to ask where no other device of yours is known, nor on a computer', () => {
    expect(yoursAskLine({ workspaces: [], arriving: false, computers: [], ask: 'ask' })).toBeNull();
    expect(yoursAskLine({ workspaces: [], arriving: false, computers: [macbook] })).toBeNull();
    expect(yoursShown({ workspaces: [], arriving: false, computers: [], ask: 'ask' })).toBe(false);
  });

  it('says one must be on to be asked, not that a workspace shows once synced', () => {
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [macbook], ask: 'ask' }, at)).toBe('Connected to MacBook.');
    expect(yoursSyncLine({ workspaces: [], arriving: false, computers: [{ name: 'MacBook', online: false, lastSeen: hours(2) }], ask: 'ask' }, at))
      .toBe('Not connected to MacBook (last connected 2 hours ago). Open Kuraa on it to ask.');
  });
});
