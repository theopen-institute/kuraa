// A passkey authenticator in software, for tests (0170): makes passkeys (ES256, no attestation, found by the browser
// itself) and signs in with them, as a browser's WebAuthn would answer, for SimpleWebAuthn to check.
import { createHash, createHmac, createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

const b64u = (b: Uint8Array | Buffer | string) => Buffer.from(b).toString('base64url');
const sha256 = (b: Uint8Array | Buffer | string) => createHash('sha256').update(b).digest();

interface Credential {
  id: Buffer;
  key: KeyObject;
  rpId: string;
  user: string;
  counter: number;
  /** Its PRF's own secret (0709): what it gives for a salt is an HMAC of it. */
  prf: Buffer;
}

type Prf = { extensions?: { prf?: { eval?: { first?: unknown } } } };
interface CreationOptions extends Prf { challenge: string; rp: { id?: string }; user: { id: string }; excludeCredentials?: { id: string }[] }
interface RequestOptions extends Prf { challenge: string; rpId?: string; allowCredentials?: { id: string }[] }

/**
 * What a page sends with a passkey's answer (0709): the PRF the authenticator gave, apart (here as base64url already, as
 * it would be once the page has turned the browser's bytes into it).
 */
export function sentWithPrf(body: unknown): unknown {
  const first = (body as { response?: { clientExtensionResults?: { prf?: { results?: { first?: unknown } } } } } | null)?.response?.clientExtensionResults?.prf?.results?.first;
  return typeof first === 'string' && !(body as { prf?: unknown }).prf ? { ...(body as object), prf: first } : body;
}

export class SoftAuthenticator {
  readonly credentials: Credential[] = [];

  /** `noPrf`: an authenticator that gives no PRF (0709), as some password managers and older browsers. */
  constructor(private readonly o: { noPrf?: boolean } = {}) {}

  /** The PRF's answer for the salt the options ask with, where they do and it gives one. */
  private prfFor(c: Credential, options: Prf): Record<string, unknown> {
    const salt = options.extensions?.prf?.eval?.first;
    if (this.o.noPrf || typeof salt !== 'string') return {};
    return { prf: { enabled: true, results: { first: b64u(createHmac('sha256', c.prf).update(Buffer.from(salt, 'base64url')).digest()) } } };
  }

  /** A new passkey for the options a server gave, at this page's origin: the response a browser sends. */
  create(options: CreationOptions, origin: string): Record<string, unknown> {
    const rpId = options.rp.id ?? new URL(origin).hostname;
    if (options.excludeCredentials?.some((c) => this.credentials.some((k) => b64u(k.id) === c.id))) throw Object.assign(new Error('already registered'), { name: 'InvalidStateError' });
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
    const id = randomBytes(16);
    const cose = isoCBOR.encode(new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
    const authData = Buffer.concat([sha256(rpId), Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), Buffer.from([0, id.length]), id, Buffer.from(cose)]);
    const attestationObject = isoCBOR.encode(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]) as never);
    const clientDataJSON = JSON.stringify({ type: 'webauthn.create', challenge: options.challenge, origin, crossOrigin: false });
    const made: Credential = { id, key: privateKey, rpId, user: options.user.id, counter: 0, prf: randomBytes(32) };
    this.credentials.push(made);
    return {
      id: b64u(id), rawId: b64u(id), type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: this.prfFor(made, options),
      response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ['internal'] },
    };
  }

  /** Sign in with a passkey this authenticator has for the server (the first, or one allowed); `unverified`: with no PIN or fingerprint asked. */
  get(options: RequestOptions, origin: string, which = 0, o: { unverified?: boolean } = {}): Record<string, unknown> {
    const rpId = options.rpId ?? new URL(origin).hostname;
    const mine = this.credentials.filter((c) => c.rpId === rpId && (!options.allowCredentials?.length || options.allowCredentials.some((a) => a.id === b64u(c.id))));
    const c = mine[which];
    if (!c) throw Object.assign(new Error('no passkey'), { name: 'NotAllowedError' });
    c.counter++;
    const count = Buffer.alloc(4);
    count.writeUInt32BE(c.counter);
    const authenticatorData = Buffer.concat([sha256(rpId), Buffer.from([o.unverified ? 0x01 : 0x05]), count]);
    const clientDataJSON = JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin, crossOrigin: false });
    const signature = createSign('SHA256').update(Buffer.concat([authenticatorData, sha256(clientDataJSON)])).sign(c.key);
    return {
      id: b64u(c.id), rawId: b64u(c.id), type: 'public-key', authenticatorAttachment: 'platform', clientExtensionResults: this.prfFor(c, options),
      response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authenticatorData), signature: b64u(signature), userHandle: c.user },
    };
  }
}
