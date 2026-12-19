// Why a join reached no device, said to the person (0921, pair-diagnosis.ts unreached): the network where it is the
// cause, not the link. Found by the network sim: two phone hotspots were told to ask for a new link.
import { describe, expect, it } from 'vitest';
import { triesLines, unreached, type Try } from '../src/peers/pair-diagnosis.js';

const tried = (...whys: (string | null)[]): Try[] => whys.map((why, i) => ({ key: `0000000${i}`, why, opened: false }));

describe('a join that reached no device', () => {
  it('says the two networks let no direct connection through, where they did not', () => {
    const said = unreached(tried('HOLEPUNCH_DOUBLE_RANDOMIZED_NATS'), 'hard', false);
    expect(said).toMatch(/This network and theirs allow no direct connection/);
    expect(said).toMatch(/add a server to the workspace/);
    expect(said).not.toMatch(/used or revoked/);
    // A link that names a server already: not asked for again.
    expect(unreached(tried('HOLEPUNCH_DOUBLE_RANDOMIZED_NATS'), 'hard', true)).not.toMatch(/add a server/);
    // This network known to change its port, the other's reason another of the punch's.
    expect(unreached(tried('HOLEPUNCH_ABORTED'), 'hard', false)).toMatch(/This network and theirs/);
  });

  it('says a device was found but not reached, on a network that is not the cause', () => {
    expect(unreached(tried('HOLEPUNCH_PROBE_TIMEOUT'), 'router', false)).toMatch(/A firewall or a VPN may be in the way/);
  });

  it('says no device was online where none was found, and only then that the link may be used', () => {
    for (const tries of [tried(), tried('PEER_NOT_FOUND', 'PEER_NOT_FOUND'), tried(null)]) {
      expect(unreached(tries, 'router', false)).toMatch(/No device was online to let you in.*ask for a new link/);
    }
    // A try that was reached in the end is no failure to connect.
    expect(unreached([{ key: '00000000', why: 'HOLEPUNCH_ABORTED', opened: true }], 'router', false)).toMatch(/No device was online to let you in/);
  });

  it('says this network reaches no one where the DHT was not reached', () => {
    expect(unreached(tried(), 'unreachable', false)).toMatch(/This network blocks Kuraa/);
    expect(unreached(tried(), 'unreachable', true)).toMatch(/the workspace’s server did not answer/);
  });

  it('keeps every sentence short enough for the app to show as its message', () => {
    for (const [tries, network, server] of [[tried('HOLEPUNCH_DOUBLE_RANDOMIZED_NATS'), 'hard', false], [tried('CANNOT_HOLEPUNCH'), 'router', false], [tried(), 'router', false], [tried(), 'unreachable', true]] as const) {
      const said = unreached([...tries], network, server);
      expect(said.length).toBeLessThanOrEqual(240);
      expect(said).not.toContain('\n');
    }
  });

  it('names a join’s tries as devices', () => {
    expect(triesLines(tried('PEER_NOT_FOUND'), 'The device')[0]).toMatch(/^The device 00000000…: tried once; nothing answers there any more/);
  });
});
