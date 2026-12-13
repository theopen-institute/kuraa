// A passkey's PRF on the sign-in page (decision 0709): the server asks each passkey for a secret only it gives (the
// WebAuthn PRF extension, by a salt of the server's), which seals what the server keeps for its person, so that the
// server opens it only while they are there. The browser's API takes the salt as bytes and gives the secret as bytes,
// which SimpleWebAuthn passes on as they are: so the salt is made bytes here, and the secret sent apart, as base64url.
import { base64URLStringToBuffer, bufferToBase64URLString, startAuthentication, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON } from '@simplewebauthn/browser';

type PrfIn = { prf?: { eval?: { first?: unknown } } };
type PrfOut = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } };

/** The server's salt, where it asked for the PRF. */
const saltOf = (options: { extensions?: unknown }): string | null => {
  const first = (options.extensions as PrfIn | undefined)?.prf?.eval?.first;
  return typeof first === 'string' ? first : null;
};

/** The options, their PRF salt made bytes, as the browser takes it. */
export function withPrf<T extends PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON>(options: T): T {
  const salt = saltOf(options);
  if (!salt) return options;
  return { ...options, extensions: { ...(options.extensions as object), prf: { eval: { first: new Uint8Array(base64URLStringToBuffer(salt)) } } } } as unknown as T;
}

/** What the passkey's PRF gave (base64url), where it gave anything. */
export function prfOf(response: { clientExtensionResults?: unknown }): string | undefined {
  const first = (response.clientExtensionResults as PrfOut | undefined)?.prf?.results?.first;
  if (!first) return undefined;
  const bytes = first instanceof ArrayBuffer ? first : first.buffer.slice(first.byteOffset, first.byteOffset + first.byteLength);
  return bufferToBase64URLString(bytes as ArrayBuffer);
}

/**
 * The PRF of a passkey just made: given as it was made by some browsers; by others only as it is used, so where it says
 * it has one, it is used once now for it (the person asked once more). Nothing where it has none.
 */
export async function prfOfMade(options: PublicKeyCredentialCreationOptionsJSON, response: RegistrationResponseJSON): Promise<string | undefined> {
  const now = prfOf(response);
  if (now) return now;
  const salt = saltOf(options);
  if (!salt || !(response.clientExtensionResults as PrfOut | undefined)?.prf?.enabled) return undefined;
  const challenge = bufferToBase64URLString(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const used = await startAuthentication({
    optionsJSON: withPrf({
      challenge, rpId: options.rp.id, userVerification: 'preferred',
      allowCredentials: [{ id: response.id, type: 'public-key', ...(response.response.transports ? { transports: response.response.transports } : {}) }],
      extensions: { prf: { eval: { first: salt } } } as never,
    }),
  });
  return prfOf(used);
}
