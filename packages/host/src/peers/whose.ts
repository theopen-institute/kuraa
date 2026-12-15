// Whose a connection through the DHT is (0677): before anything else, each end says on a channel of its own the device
// key it is known by, and, where it connected under another key (a member's key of the week), that key's signature over
// the connection's handshake hash, which no other connection has, so it cannot be said again on another. The link is
// known by that key (nodeTransport.ts, connected). An end that says nothing for a while (a Kuraa of before) is known by the key
// it connected with, as before, and hears in the hellos why the two do not sync.
import c from 'compact-encoding';
import crypto from 'hypercore-crypto';
import Protomux from 'protomux';
import type { SwarmConnection } from 'hyperswarm';
import type { KeyPair } from '../base/keys.js';
import { isHexKey, isSignature } from './shapes.js';
import { signHex } from '../signer.js';

/** The channel it is said on. */
export const WHOSE = 'kuraa-whose';

/** How long an end that says nothing of whose it is is waited for (whose). */
export const WHOSE_MS = 4000;

const claim = (hash: Buffer) => Buffer.concat([Buffer.from(`${WHOSE}\0`), hash]);

/**
 * Whose the connection is: the device key the other end says, where it connected under it or signed for it over this
 * connection's handshake; the key it connected with, where it says nothing in `wait`; null where what it says does not
 * hold, or the connection closed first. Says, meanwhile, whose this end is (`device`: this device's key).
 */
export function whose(conn: SwarmConnection, device: KeyPair, wait = WHOSE_MS): Promise<string | null> {
  const remote = conn.remotePublicKey.toString('hex');
  const hash = (conn as unknown as { handshakeHash?: Buffer | null }).handshakeHash ?? null;
  return new Promise((resolve) => {
    let done = false;
    const end = (key: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(key);
    };
    const timer = setTimeout(() => end(remote), wait);
    timer.unref?.();
    const mux = Protomux.from(conn);
    const channel = mux.createChannel({ protocol: WHOSE, onclose: () => end(null) });
    if (!channel) return end(null);
    const message = channel.addMessage({
      encoding: c.json,
      onmessage: (m) => {
        const said = m as { key?: unknown; sig?: unknown } | null;
        if (!said || !isHexKey(said.key)) return end(null);
        if (said.key === remote) return end(remote);
        end(hash && isSignature(said.sig) && crypto.verify(claim(hash), Buffer.from(said.sig, 'hex'), Buffer.from(said.key, 'hex')) ? said.key : null);
      },
    });
    channel.open();
    const mine = device.publicKey.toString('hex');
    const under = conn.publicKey.toString('hex');
    message.send(mine === under || !hash ? { key: mine } : { key: mine, sig: signHex('device', device, claim(hash)) });
    conn.once('close', () => end(null));
  });
}
