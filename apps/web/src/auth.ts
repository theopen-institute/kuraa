// Signing in to a Kuraa server from a browser (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md):
// with a passkey; the first time, made by the link the Kuraa app gives as it makes this server one of the person's
// devices (0702), or by an account here. Accounts (0611, 0643): signed in to by their passkey, made once their address
// is proved, and approving what the Kuraa app asks to do as them. And, signed in (/auth/account), their passkeys, and
// signing out. Plain DOM: this page is small, and runs before the app.
import './auth.css';
import { browserSupportsWebAuthn, startAuthentication, startRegistration, type AuthenticationResponseJSON, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON } from '@simplewebauthn/browser';
import type { AccountAct } from '@kuraa-writer/kernel/account';
import { prfOf, prfOfMade, withPrf } from './prf.js';
import { backupOf, newRecoveryKey, recoveryLine, type RecoveryKey } from './recoveryKey.js';
import { forgetSignedOut, forgetUnscoped } from './signout.js';

const root = document.getElementById('auth')!;
let server: { name: string; domain: string; signedIn: boolean; accounts?: { domains: string[] | null; byInvitation?: boolean } | null } ={ name: 'this server', domain: location.hostname, signedIn: false };
/** Signing in as on a shared or public computer (0173): nothing kept in this browser, signed out sooner, no passkey left here. */
let shared = false;

// --- A little DOM ----------------------------------------------------------

type Child = Node | string | null | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { dataset?: Record<string, string> } = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { dataset, ...rest } = props;
  Object.assign(e, rest);
  if (dataset) Object.assign(e.dataset, dataset);
  for (const c of children) if (c) e.append(c);
  return e;
}
const button = (text: string, onclick: () => void, o: { primary?: boolean; link?: boolean; testid?: string } = {}) =>
  el('button', { type: 'button', textContent: text, className: o.primary ? 'primary' : o.link ? 'link' : '', onclick, ...(o.testid ? { dataset: { testid: o.testid } } : {}) });
const show = (...children: Child[]) => {
  root.replaceChildren(...children.filter((c): c is Node | string => !!c));
  root.querySelector<HTMLElement>('input, textarea, button.primary')?.focus();
};
const errorLine = () => el('p', { className: 'error', role: 'alert' });

/**
 * A JSON request to this server's sign-in API: the answer, or why not (its words; `confirm`, where the server asks
 * for the person's passkey again first).
 */
async function call<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const res = await fetch(`/auth/api${path}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' });
  const answer = (await res.json().catch(() => ({}))) as T & { error?: string; confirm?: boolean };
  if (!res.ok) throw Object.assign(new Error(answer.error ?? `The server answered ${res.status}`), { confirm: answer.confirm === true, status: res.status, answer });
  return answer;
}

/**
 * Why a passkey was not made or used, in plain words, with the browser's own (SimpleWebAuthn's summary keeps it as
 * its cause): what the authenticator said is what tells one failure from another.
 */
function passkeyProblem(e: unknown): string {
  const name = (e as { name?: string }).name;
  if (name === 'NotAllowedError' || name === 'AbortError') return 'The passkey was cancelled, or took too long. Try again.';
  if (name === 'InvalidStateError') return 'This device already has a passkey for you here.';
  const said = (e as Error).message || 'Something went wrong with the passkey.';
  const cause = (e as { cause?: { name?: string; message?: string } }).cause;
  const browser = cause && typeof cause === 'object' ? [cause.name, cause.message].filter((s) => s && s !== said).join(': ') : '';
  return browser ? `${said}. The browser said: ${browser}` : said;
}

/** Make a passkey, by the server's options: with its PRF (0709), where the server asks for it and the passkey gives one. */
async function createPasskey(options: PublicKeyCredentialCreationOptionsJSON): Promise<RegistrationResponseJSON & { prf?: string }> {
  const response = await startRegistration({ optionsJSON: withPrf(options) });
  const prf = await prfOfMade(options, response);
  return Object.assign(response, prf ? { prf } : {});
}

/** Use a passkey, by the server's options: with its PRF (0709), where the server asks for it. */
async function usePasskey(options: PublicKeyCredentialRequestOptionsJSON): Promise<{ response: AuthenticationResponseJSON; prf?: string }> {
  const response = await startAuthentication({ optionsJSON: withPrf(options) });
  const prf = prfOf(response);
  return { response, ...(prf ? { prf } : {}) };
}

/** A passkey made, as sent: the browser's answer, and its PRF apart. */
const made = (r: RegistrationResponseJSON & { prf?: string }) => {
  const { prf, ...response } = r;
  return { response, ...(prf ? { prf } : {}) };
};

/**
 * A passkey just made, given to the server by `finish`: where the server refuses it, the authenticator is told the
 * passkey is unknown here (0473 L10), so it does not offer it ever after, where the browser can say so (the WebAuthn
 * signal API); the refusal thrown on.
 */
async function keptOrForgotten<T>(options: PublicKeyCredentialCreationOptionsJSON, response: RegistrationResponseJSON, finish: () => Promise<T>): Promise<T> {
  try {
    return await finish();
  } catch (e) {
    const signal = (PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> }).signalUnknownCredential;
    await signal?.call(PublicKeyCredential, { rpId: options.rp.id ?? location.hostname, credentialId: response.id }).catch(() => undefined);
    throw e;
  }
}

/** Run `fn` from a button, showing what goes wrong in `err`, the button off meanwhile. */
function busy(b: HTMLButtonElement, err: HTMLElement, fn: () => Promise<void>): () => void {
  return () => {
    err.textContent = '';
    b.disabled = true;
    void fn().catch((e: unknown) => {
      err.textContent = passkeyProblem(e);
    }).finally(() => {
      b.disabled = false;
    });
  };
}

const intoApp = () => location.replace(`/${location.search}`);

// --- The first screen ------------------------------------------------------

function start(): void {
  if (!browserSupportsWebAuthn()) {
    show(el('h1', { textContent: `Sign in to ${server.name}` }), el('p', { className: 'error', textContent: 'This browser cannot use passkeys. Use a recent Chrome, Edge, Firefox or Safari.' }));
    return;
  }
  const err = errorLine();
  const signIn = button('Sign in with a passkey', () => undefined, { primary: true, testid: 'auth-passkey' });
  signIn.onclick = busy(signIn, err, async () => {
    const { ask, options } = await call<{ ask: string; options: PublicKeyCredentialRequestOptionsJSON }>('/signin', {});
    const used = await usePasskey(options);
    const r = await call<{ unsealed?: boolean; waiting?: Waiting[] }>('/signin/finish', { ask, ...used, shared });
    // A place here from before 0709, its keys not yet sealed by a passkey (this one gives no PRF): asked to add one.
    if (r.unsealed && !shared) return account('Your keys on this server are not protected by a passkey yet: add a passkey (kept by a recent browser, your phone or a password manager) to protect them.');
    toldOfWaiting(r.waiting, () => stopWaiting(r.waiting!), intoApp);
  });
  const sharedBox = el('input', { type: 'checkbox', id: 'shared', checked: shared, dataset: { testid: 'auth-shared' } });
  sharedBox.onchange = () => {
    shared = sharedBox.checked;
  };
  show(
    el('h1', { textContent: `Sign in to ${server.name}` }),
    el('p', { className: 'muted', textContent: 'Kuraa, on this server: your workspaces here, as on a computer of your own.' }),
    // What signing in trusts it with (0870): it holds your keys while you use it, and signs as you, as a computer of yours.
    el('p', { className: 'muted', dataset: { testid: 'auth-trust' }, textContent: `While you use it, ${server.name} holds your keys and acts as you, as a computer of yours would. Sign in only to a server you trust that far.` }),
    el('label', { className: 'check' }, sharedBox, 'This is a shared or public computer'),
    el('p', { className: 'muted', textContent: 'Nothing of yours is kept in this browser, you are signed out after 30 minutes unused or when the browser closes, and no passkey is left on this computer: use one on your phone or a security key.' }),
    el('div', { className: 'stack' }, signIn, err),
    el('h2', { textContent: 'First time here?' }),
    el('div', { className: 'stack' },
      button('I use the Kuraa app', fromApp, { testid: 'auth-pair' }),
      // An account here (0611, 0643): this server keeps the identity, and approves this browser itself. Made here too (0913).
      server.accounts ? button('Make an account', makeAccount, { testid: 'auth-new-account' }) : null,
      server.accounts ? button('I have an account here', byAccount, { testid: 'auth-account' }) : null,
    ),
    el('hr'),
    el('p', { className: 'muted', textContent: 'Lost your passkey? Make a new link in the Kuraa app, or with your account’s email address.' }),
  );
}

// --- Accounts here, by passkey (0643) ----------------------------------------
//
// No password anywhere: an account signs in by its passkey, made on this page once its address is proved (a passcode
// mailed, or the owner's invitation); a passkey lost is replaced the same way. The Kuraa app asks this page to approve
// what it does as the account (signing in, an act by the identity kept here, a move, a new address): the page answers
// with a code, given back to the app on this computer by a kuraa:// link, or typed there.

const accountCall = <T>(path: string, body: unknown): Promise<T> => call<T>(`/account${path}`, body);

/** What the page is told of an app's ask: what for, and from which device; never whose (0702, low). */
interface AskShown {
  for: 'sign-in' | 'act' | 'move-in' | 'move-out' | 'email';
  device: string;
  expires: number;
  /** For an act (0702): what the server signs, named here as your passkey approves it, and nothing else. */
  act?: AccountAct;
  /** When and from what address it was asked (0709), and whether from this page's network. */
  made?: number;
  from?: string;
  sameNetwork?: boolean;
}

/** An app's ask approved: its code, and the identity asking where it named one (so the link opens that person's window). */
interface Approved { code: string; person?: string }

/** What signing a browser in by an account answers: as a pairing approved, signed in with that passkey. */
interface AccountSignedIn { state: 'account' | 'signed-in'; name: string; credential: string }

/** A passkey added to the account by a passcode mailed to it, waiting before it opens anything (0805). */
interface Waiting { id: string; label: string; created: number; waits: number }

/**
 * What a passkey used or made for an account may say besides (0709, 0805): made by mail, that it opens nothing (`locked`:
 * on a server with no copy to open it by), or nothing yet (`waits`, until when); used, the passkeys added by mail that
 * wait (`waiting`), for its person to stop if they were not theirs.
 */
interface AccountMore { locked?: boolean; waits?: number; waiting?: Waiting[]; name?: string; email?: string }

const when = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/**
 * A passkey made by mail that opens nothing yet (0805) or at all here (0709): said, and nothing more done with it (no code
 * for the app, no sign-in), the passkey kept.
 */
function notYet(r: AccountMore): boolean {
  if (!r.locked && !r.waits) return false;
  show(
    el('h1', { textContent: 'Passkey added' }),
    el('p', { className: 'muted', dataset: { testid: 'auth-passkey-waits' }, textContent: r.waits
      ? `It opens your identity key on ${server.name} on ${when(r.waits)}, and nothing before: added by a passcode mailed to you, it waits, so that a passkey or a device of yours can stop it if it was not you. Have a passkey you had before? Use it instead now.`
      : 'It cannot unlock your identity key here, as it was added by mail: to approve what Kuraa does as you, use a passkey you had, or add one from a device of yours.' }),
    button('Back', start, { link: true }),
  );
  return true;
}

/**
 * Passkeys added by mail that wait (0805), told as a passkey of the account's is used: stopped (by `stop`), or gone on
 * from (`then`). Nothing shown where none wait.
 */
function toldOfWaiting(waiting: Waiting[] | undefined, stop: () => Promise<void>, then: () => void): void {
  if (!waiting?.length) return then();
  const err = errorLine();
  const stopIt = button(waiting.length === 1 ? 'It was not me: stop it' : 'They were not me: stop them', () => undefined, { primary: true, testid: 'auth-waiting-stop' });
  stopIt.onclick = busy(stopIt, err, async () => {
    await stop();
    show(
      el('h1', { textContent: 'Stopped' }),
      el('p', { textContent: 'It opens nothing, and is gone from your account. Someone may be able to read your mail: change your email password.' }),
      button('Go on', then, { primary: true, testid: 'auth-waiting-on' }),
    );
  });
  show(
    el('h1', { textContent: 'A passkey waits to open your identity key' }),
    el('ul', { className: 'list' }, ...waiting.map((w) => el('li', { dataset: { testid: 'auth-waiting' } }, `${w.label}, added ${when(w.created)} by a passcode mailed to you: it opens your identity key on ${when(w.waits)}.`))),
    el('p', { className: 'muted', textContent: 'If you added it yourself (a passkey lost, a new device), go on. If not, stop it: whoever added it can read your mail.' }),
    el('div', { className: 'stack' }, stopIt, err),
    button('It was me: go on', then, { link: true, testid: 'auth-waiting-mine' }),
  );
}

/** A code as shown to be read and typed: six digits in two groups of three (0694). */
const shownCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** An account's passkey used: `app`, an app's ask approved by it; `pair`, this browser signed in by it. */
async function accountPasskeyUsed<T>(extra: { app?: string; browser?: true; shared?: boolean; stop?: 'all' }): Promise<T> {
  const { challenge, options } = await accountCall<{ challenge: string; options: PublicKeyCredentialRequestOptionsJSON }>('/passkey/use', extra.app ? { ask: extra.app } : {});
  const used = await usePasskey(options);
  return accountCall<T>('/passkey/used', { challenge, ...used, ...extra });
}

/** An account's passkey made by an address proved: a new account (with its name), a passkey lost, or a move here. */
async function accountPasskeyMade<T>(proof: string, name: string | null, extra: { app?: string; browser?: true; recovery?: string; backup?: string }): Promise<T> {
  const { challenge, options } = await accountCall<{ challenge: string; options: PublicKeyCredentialCreationOptionsJSON }>('/passkey/new', { proof });
  const response = await createPasskey(options);
  return keptOrForgotten(options, response, () => accountCall<T>('/passkey/made', { challenge, ...made(response), proof, ...(name ? { name } : {}), ...extra }));
}

/**
 * An account made (0702, principle 1): its recovery key made here, in this browser, and only its public half sent, so
 * the server never has it; shown to save before anything else, then `then` with what the server answered.
 */
async function accountMade<T>(proof: string, name: string, extra: { app?: string }, then: (r: T) => void): Promise<void> {
  const key = await newRecoveryKey();
  const r = await accountPasskeyMade<T & { events: unknown[] }>(proof, name, { ...extra, recovery: key.publicKey, backup: backupOf(key) });
  saveRecoveryKey(name, key, r.events, 'Your account is made', { label: 'Continue', testid: 'auth-recovery-continue', run: async () => then(r) });
}

/** An address proved by a passcode mailed to it: the proof, and whether it has an account here. */
type Proved = { proof: string; account: boolean; email: string };

/** The address asked for, and a passcode mailed to it; `then` once it is typed. */
function byEmail(o: { heading: string; about: string; back: () => void; then: (p: Proved) => Promise<void> }): void {
  const err = errorLine();
  const email = el('input', { type: 'email', autocomplete: 'email', required: true, dataset: { testid: 'auth-email' } });
  const send = el('button', { type: 'submit', className: 'primary', textContent: 'Send me a passcode', dataset: { testid: 'auth-send-passcode' } });
  const form = el('form', { className: 'stack' }, el('label', {}, 'Email address', email), send, err);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(send, err, async () => {
      const address = email.value.trim();
      const { id } = await accountCall<{ id: string }>('/passcode', { email: address });
      passcodeTyped(id, address, o);
    })();
  };
  show(el('h1', { textContent: o.heading }), el('p', { className: 'muted', textContent: o.about }), form, button('Back', o.back, { link: true }));
}

function passcodeTyped(id: string, email: string, o: Parameters<typeof byEmail>[0]): void {
  const err = errorLine();
  const code = el('input', { inputMode: 'numeric', autocomplete: 'one-time-code', required: true, dataset: { testid: 'auth-passcode' } });
  const go = el('button', { type: 'submit', className: 'primary', textContent: 'Continue', dataset: { testid: 'auth-passcode-go' } });
  const form = el('form', { className: 'stack' }, el('label', {}, 'Passcode', code), go, err);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(go, err, async () => {
      const r = await accountCall<{ proof: string; account: boolean }>('/confirm', { id, code: code.value.replace(/\D/g, '') });
      await o.then({ proof: r.proof, account: r.account, email });
    })();
  };
  show(
    el('h1', { textContent: 'Look for your passcode' }),
    el('p', { className: 'muted', textContent: `It was mailed to ${email}, and works for ten minutes. No one from Kuraa will ever ask you for it.` }),
    form,
    button('Use another address', () => byEmail(o), { link: true }),
  );
}

/** A name for a new account, as others will see it; `then` with it. */
function nameFor(o: { heading: string; about: string; name?: string; label: string; back: () => void; then: (name: string) => Promise<void> }): void {
  const err = errorLine();
  const name = el('input', { autocomplete: 'name', required: true, value: o.name ?? '', dataset: { testid: 'auth-name' } });
  const go = el('button', { type: 'submit', className: 'primary', textContent: o.label, dataset: { testid: 'auth-make-account' } });
  const form = el('form', { className: 'stack' }, el('label', {}, 'Your name, as others will see it', name), go, err);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(go, err, async () => {
      if (!name.value.trim()) throw new Error('Your name, please.');
      await o.then(name.value.trim());
    })();
  };
  show(el('h1', { textContent: o.heading }), el('p', { className: 'muted', textContent: o.about }), form, button('Back', o.back, { link: true }));
}

// --- Approving the Kuraa app ---------------------------------------------------

const ASKED_FOR: Record<AskShown['for'], string> = {
  'sign-in': 'sign in to your account here',
  act: 'make a change with your identity key, which this server keeps',
  'move-in': 'move its identity key here, to an account of its own',
  'move-out': 'take your identity key off this server, into the app',
  email: 'give your account a new email address',
};

/** The act a server signs for your identity (0702), as its page names it: nothing else is signed by your passkey here. */
function actSaid(act: NonNullable<AskShown['act']>): string {
  if (act.kind === 'revoke') return `remove ${act.name ? `“${act.name}”` : 'a device'} from your devices${act.lost ? ', as lost or stolen' : ''}`;
  if (act.kind === 'vouch') return `add “${act.name}” to your devices`;
  if (act.kind === 'passkey-remove') return `remove the passkey “${act.label}” from your account`;
  if (act.kind === 'email-passkeys') return act.on ? 'let a passcode mailed to your address add a passkey to your account: whoever reads that mail could then act as you' : 'stop passcodes mailed to your address adding passkeys to your account';
  return `call you “${act.name}” in your workspaces`;
}

/**
 * `/auth/app#passkey=…`: a passkey added to your account, by a link a device of yours asked for (0702: a passkey is
 * added only from a device of yours, or by mail where you chose that). Good once, for a few minutes.
 */
function passkeyByLink(proof: string): void {
  const err = errorLine();
  const make = button('Make a passkey on this device', () => undefined, { primary: true, testid: 'auth-link-passkey' });
  make.onclick = busy(make, err, async () => {
    const r = await accountPasskeyMade<{ name: string; email: string; locked?: boolean }>(proof, null, {});
    show(
      el('h1', { textContent: 'Passkey added' }),
      el('p', { className: 'muted', textContent: `It signs in to your account on ${server.name} (${r.email}) from now on. You can close this page.` }),
      // Added by mail on a server that keeps no copy to open your identity by (0709): it signs in, and opens nothing.
      r.locked ? el('p', { className: 'muted', textContent: 'It cannot unlock your identity key here, as it was added by mail: to approve what Kuraa does as you, use a passkey you had, or add one from a device of yours.' }) : null,
    );
  });
  show(
    el('h1', { textContent: 'Add a passkey' }),
    el('p', { className: 'muted', textContent: `A device of yours asked to add a passkey to your account on ${server.name}. Make one only if you asked for it, on a device of your own.` }),
    el('div', { className: 'stack' }, make, err),
  );
}

/**
 * `/auth/device#…`: this server made one of your devices by the device holding your identity (0702), which gave this
 * link: a passkey made here signs this browser in to it, as on any of your devices, from now on. Good once, for an hour.
 */
function deviceLink(): void {
  const token = location.hash.slice(1);
  // The link's token is not kept in the address bar (or its history) once read.
  history.replaceState(null, '', location.pathname + location.search);
  const err = errorLine();
  const make = button('Make a passkey', () => undefined, { primary: true, testid: 'auth-device-passkey' });
  make.onclick = busy(make, err, async () => {
    const { ask, options } = await call<{ ask: string; options: PublicKeyCredentialCreationOptionsJSON; name: string }>('/device', { token });
    const response = await createPasskey(options);
    await keptOrForgotten(options, response, () => call('/device/finish', { ask, ...made(response) }));
    intoApp();
  });
  show(
    el('h1', { textContent: `${server.name} is one of your devices` }),
    el('p', { className: 'muted', textContent: 'The Kuraa app made it one, and gave this link. Make a passkey for it on this device: it signs you in here with your fingerprint, face or screen lock from now on. Only if you asked for this link yourself.' }),
    el('div', { className: 'stack' }, make, err),
  );
}

/** `/auth/app#ask=…`: an app's ask, approved by the account's passkey (or for a move here, a new address's). */
async function approveApp(): Promise<void> {
  const link = new URLSearchParams(location.hash.slice(1)).get('passkey');
  // The link's proof is not kept in the address bar (or its history) once read, as a device's link is not.
  if (link) {
    history.replaceState(null, '', location.pathname + location.search);
    return passkeyByLink(link);
  }
  const ask = new URLSearchParams(location.hash.slice(1)).get('ask') ?? '';
  const again = () => void approveApp();
  let asked: AskShown;
  try {
    asked = await accountCall<AskShown>('/ask/show', { ask });
  } catch (e) {
    show(
      el('h1', { textContent: 'Approve Kuraa' }),
      el('p', { className: 'error', role: 'alert', textContent: (e as Error).message }),
      el('p', { className: 'muted', textContent: 'Asks are approved within ten minutes, once: start again in Kuraa.' }),
    );
    return;
  }
  const err = errorLine();
  const head = [
    el('h1', { textContent: 'Approve Kuraa' }),
    el('p', {}, 'Kuraa on ', el('strong', { textContent: asked.device || 'a device' }), ` asks to ${asked.act ? actSaid(asked.act) : ASKED_FOR[asked.for]} on ${server.name}.`),
    // Where and when (0709): an ask someone else sent you, for you to approve as if it were yours, comes from their network.
    asked.from ? el('p', { className: 'muted', dataset: { testid: 'auth-app-from' }, textContent: `Asked ${asked.made ? `at ${new Date(asked.made).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ` : ''}from ${asked.from}${asked.sameNetwork ? ', the network this browser is on.' : '.'}` }) : null,
    asked.from && !asked.sameNetwork ? el('p', { className: 'error', role: 'alert', dataset: { testid: 'auth-app-elsewhere' }, textContent: 'This was asked from another network than the one this browser is on. If you did not just ask for it yourself, in Kuraa, on a device you have with you, do not approve it: someone may be trying to act as you.' }) : null,
    el('p', { className: 'muted', textContent: 'Approve it only if you asked for this just now, in Kuraa on this device. Never give the code it shows to anyone: whoever asks you for it is not Kuraa.' }),
  ];
  // A move here is approved by the address the account will have: proved by a passcode, then its passkey made.
  if (asked.for === 'move-in') {
    const go = button('Continue with my email address', () => byEmail({
      heading: 'Your account’s address',
      about: `The address your account on ${server.name} will have. A passcode is mailed to it.`,
      back: again,
      then: async (p) => {
        if (p.account) throw new Error('This address has an account here already: use another, or sign in to that account instead.');
        handBack(ask, await accountPasskeyMade<Approved>(p.proof, null, { app: ask }));
      },
    }), { primary: true, testid: 'auth-app-email' });
    show(...head, el('div', { className: 'stack' }, go, err));
    return;
  }
  const use = button('Approve with my passkey', () => undefined, { primary: true, testid: 'auth-app-passkey' });
  const byAddress = button(asked.for === 'sign-in' ? 'No passkey here yet, or no account? Use your email address' : 'Lost your passkey? Use your email address', () => byEmail({
    heading: asked.for === 'sign-in' ? `Your account on ${server.name}` : 'A new passkey',
    about: asked.for === 'sign-in'
      ? `A passcode is mailed to your address. With an account, you make a passkey for it on this device; without one, you make your account${server.accounts?.byInvitation ? ', if its owner invited you' : ''}.`
      : 'A passcode is mailed to your account’s address, and you make a new passkey for it on this device.',
    back: again,
    then: async (p) => {
      if (p.account) {
        const r = await accountPasskeyMade<Approved & AccountMore>(p.proof, null, { app: ask });
        if (!notYet(r)) toldOfWaiting(r.waiting, () => accountPasskeyUsed({ stop: 'all' }), () => handBack(ask, r));
        return;
      }
      if (asked.for !== 'sign-in') throw new Error('There is no account at this address here.');
      nameFor({
        heading: 'Make your account',
        about: `On ${server.name}, for ${p.email}, with a passkey on this device to sign in by.`,
        label: 'Make my account',
        back: again,
        then: (name) => accountMade<Approved>(p.proof, name, { app: ask }, (r) => handBack(ask, r)),
      });
    },
  }), { link: true, testid: 'auth-app-email' });
  use.onclick = busy(use, err, async () => {
    const r = await accountPasskeyUsed<Approved & AccountMore>({ app: ask });
    toldOfWaiting(r.waiting, () => accountPasskeyUsed({ stop: 'all' }), () => handBack(ask, r));
  });
  show(...head, el('div', { className: 'stack' }, use, err), byAddress);
}

/** An ask approved: its code given back to the app by a link it opens on this computer, and shown to type. */
function handBack(ask: string, r: Approved): void {
  const link = new URL('kuraa://account');
  link.searchParams.set('ask', ask);
  link.searchParams.set('code', r.code);
  if (r.person) link.searchParams.set('person', r.person);
  const href = link.toString();
  show(
    el('h1', { textContent: 'Approved' }),
    el('p', { textContent: 'Kuraa goes on now. If it does not, go back to it and type this code there:' }),
    el('div', { className: 'code', textContent: shownCode(r.code), dataset: { testid: 'auth-app-code' } }),
    el('p', {}, el('a', { href, textContent: 'Open Kuraa again', dataset: { testid: 'auth-app-open' } })),
    el('p', { className: 'muted', textContent: 'You can close this page. The code works once, for ten minutes, and only in the Kuraa that asked.' }),
  );
  location.href = href;
}

// --- An invitation from this server's owner (0642) ----------------------------

/** An invitation's link opened again once the account is made (0698): its name, as the server says it. */
const madeAlready = (e: unknown): string | null => {
  const a = (e as { status?: number; answer?: { made?: boolean; name?: string } }).answer;
  return (e as { status?: number }).status === 409 && a?.made ? (a.name ?? '') : null;
};

/**
 * `/auth/invitation#email&name&invite`: the account made here, with its passkey, before Kuraa is on the computer; then
 * Kuraa got, and signed in to it from there. The link opened again once it is made says so, and how to go on (0698).
 */
function invitation(): void {
  const said = new URLSearchParams(location.hash.slice(1));
  const email = said.get('email') ?? '';
  const invite = said.get('invite') ?? '';
  void accountCall('/invitation', { email, invite }).then(() => ask(), (e: unknown) => {
    const made = madeAlready(e);
    if (made !== null) invited(made || (said.get('name') ?? ''));
    else ask();
  });
  const ask = () => nameFor({
    heading: `Your invitation to ${server.name}`,
    about: `For ${email}. Your account is made with a passkey on this device, which signs you in to it: in Kuraa, and here.`,
    name: said.get('name') ?? '',
    label: 'Make my account',
    back: start,
    then: async (name) => {
      try {
        const { proof } = await accountCall<{ proof: string }>('/invitation', { email, invite });
        await accountMade<{ name: string }>(proof, name, {}, (made) => invited(made.name));
      } catch (e) {
        const made = madeAlready(e);
        if (made === null) throw e;
        invited(made || name);
      }
    },
  });
}

/**
 * An account made from this page's first screen (0913): by an address proved, as the Kuraa app's sign-in makes one, then
 * as an invitation's goes on. Where accounts are by invitation, or this is a shared computer (where its passkey would
 * stay for the next person), it says so instead.
 */
function makeAccount(): void {
  const heading = `Make an account on ${server.name}`;
  const domains = server.accounts?.domains;
  if (server.accounts?.byInvitation || shared) {
    show(
      el('h1', { textContent: heading }),
      el('p', { dataset: { testid: 'auth-new-account-not-here' }, textContent: server.accounts?.byInvitation
        ? `Accounts on ${server.name} are made by invitation. Ask whoever runs it to invite you, and use the link in the invitation’s mail.`
        : 'Make your account on a computer or phone of your own: its passkey stays on the device it is made on.' }),
      button('Back', start, { link: true }),
    );
    return;
  }
  byEmail({
    heading,
    about: `A passcode is mailed to your address${domains?.length ? ` (at ${domains.join(' or ')})` : ''}, and you make a passkey on this device that signs you in.`,
    back: start,
    then: async (p) => {
      if (p.account) throw new Error(`This address has an account on ${server.name} already: go back, and choose “I have an account here”.`);
      nameFor({
        heading,
        about: `For ${p.email}.`,
        label: 'Make my account',
        back: start,
        then: (name) => accountMade<{ name: string }>(p.proof, name, {}, (made) => invited(made.name || name, false)),
      });
    },
  });
}

/**
 * The account made (0642, 0698), by an invitation's link (`byLink`, which keeps working) or this page's first screen
 * (0913): Kuraa got, if it is not on this computer yet, then opened to sign in to it.
 */
function invited(name: string, byLink = true): void {
  const open = el('a', { href: `kuraa://settings?section=you&open=sign-in&server=${encodeURIComponent(location.origin)}`, className: 'button primary', textContent: 'Open Kuraa', dataset: { testid: 'auth-open-in-kuraa' } });
  const get = el('a', { href: 'https://github.com/theopen-institute/kuraa/releases/latest', className: 'button', textContent: 'Get Kuraa', target: '_blank', rel: 'noopener', dataset: { testid: 'auth-get-kuraa' } });
  show(
    el('h1', { textContent: name ? `Welcome, ${name}` : 'Your account is made' }),
    el('p', {}, `Your account on ${server.name} is made. Two steps are left:`),
    el('ol', {},
      el('li', {}, 'No Kuraa on this computer yet? Get it, install it and open it once. ', get),
      el('li', {}, 'Open Kuraa from here. It asks for this server’s address, filled in for you, and signs you in with your passkey. ', open)),
    el('p', {}, 'Or in Kuraa, under ', el('strong', { textContent: 'Settings › You › Sign in with a server account…' }), ', with this server’s address:'),
    el('p', { className: 'key', textContent: location.origin }),
    el('p', { className: 'muted' }, `${byLink ? 'This link keeps working: open it again on any computer to come back here. ' : ''}Once a workspace here has you in, you can also sign in to this server in your browser with “I have an account here”.`),
  );
}

/** Settings › You › Add a device… › A browser, on a server, in the Kuraa app (0502): this server's address, never its code. */
const appLink = (): string => `kuraa://settings?section=you&open=add-browser&server=${encodeURIComponent(location.origin)}`;

/**
 * Someone with the Kuraa app (0702): this browser signs in once the app, on the device keeping their identity, has
 * made this server one of their devices, and given a link that makes a passkey here. Where the app is on this
 * computer, a link opens it there (0502), this server's address filled in.
 */
function fromApp(): void {
  show(
    el('h1', { textContent: `Use ${server.name} from this browser` }),
    el('p', {}, 'In the Kuraa app, on the device keeping your identity key, open ', el('strong', { textContent: 'Settings › You › Add a device… › A browser, on a server' }), ' and give it this server’s address:'),
    el('p', { className: 'key', textContent: location.origin }),
    el('p', {}, el('a', { href: appLink(), textContent: 'Open it in the Kuraa app', dataset: { testid: 'auth-open-app' } }), ' (on this computer).'),
    el('p', { className: 'muted', textContent: 'It makes this server one of your devices, and gives you a link: open it in this browser to make a passkey here. If you run the server, or are one of its admins, it is under Settings › You › Your servers there.' }),
    button('Back', start, { link: true }),
  );
}

// --- An account here (0611) -------------------------------------------------
//
// Where this server keeps accounts, and so the identities of those who made one: the account's passkey (0643), and the
// identity kept here vouches for the key of its person's server device, as for any device of theirs (0702); that passkey signs in
// here from then on. No passkey on this device (or one lost): one made by the account's address, proved by a
// passcode. Signed in for this visit alone on a shared computer, where no passkey is made.

function byAccount(): void {
  const err = errorLine();
  const use = button('Sign in with my passkey', () => undefined, { primary: true, testid: 'auth-account-passkey' });
  use.onclick = busy(use, err, () => signedInByAccount(() => accountPasskeyUsed<AccountSignedIn & AccountMore>({ browser: true, shared })));
  const byAddress = button('No passkey on this device? Use your email address', () => byEmail({
    heading: 'A passkey for your account',
    about: `A passcode is mailed to your account’s address, and you make a passkey for it on this device.`,
    back: byAccount,
    then: async (p) => {
      if (!p.account) throw new Error(`There is no account at this address on ${server.name}. Make one in the Kuraa app, or with the link in your invitation.`);
      await signedInByAccount(() => accountPasskeyMade<AccountSignedIn & AccountMore>(p.proof, null, { browser: true }));
    },
  }), { link: true, testid: 'auth-account-email' });
  show(
    el('h1', { textContent: `Sign in to ${server.name}` }),
    el('p', { className: 'muted', textContent: `With the passkey of your account on ${server.name}, which keeps your identity key.` }),
    el('div', { className: 'stack' }, use, err),
    // A passkey made on a shared computer would stay there for the next person.
    shared ? el('p', { className: 'muted', textContent: 'On a shared computer, use a passkey on your phone or a security key.' }) : byAddress,
    button('Back', start, { link: true }),
  );
}

/**
 * This browser signed in by its account's passkey, used or made in `by` (0702: no code, no keys of its own); told first of
 * passkeys added by mail that wait (0805), stopped by this session if not theirs. One made by mail that opens nothing yet
 * signs nothing in.
 */
async function signedInByAccount(by: () => Promise<AccountSignedIn & AccountMore>): Promise<void> {
  const r = await by();
  if (notYet(r)) return;
  toldOfWaiting(r.waiting, () => stopWaiting(r.waiting!), intoApp);
}

/** Passkeys that wait (0805) stopped by this browser's session, one by one. */
async function stopWaiting(waiting: Waiting[]): Promise<void> {
  for (const w of waiting) await call(`/passkeys/${encodeURIComponent(w.id)}`, undefined, 'DELETE');
}

/** An account's recovery key, shown once: kept by the person, never sent (0702). `then`: what its button does once it is saved. */
function saveRecoveryKey(name: string, key: RecoveryKey, events: unknown[], heading: string, then?: { label: string; testid: string; run: () => Promise<void> }): void {
  const line = recoveryLine(name, key, events);
  const saved = el('input', { type: 'checkbox', id: 'saved', dataset: { testid: 'auth-saved' } });
  const err = errorLine();
  const open = button(then?.label ?? 'Open Kuraa', intoApp, { primary: true, testid: then?.testid ?? 'auth-open' });
  if (then) open.onclick = busy(open, err, then.run);
  open.disabled = true;
  saved.onchange = () => {
    open.disabled = !saved.checked;
  };
  const copy = button('Copy', () => void navigator.clipboard.writeText(line).then(() => {
    copy.textContent = 'Copied';
  }));
  const download = button('Download', () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([`${line}\n`], { type: 'text/plain' })), download: 'kuraa-recovery-key.txt' });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  show(
    el('h1', { textContent: `${heading}, ${name}` }),
    el('p', {}, el('strong', { textContent: 'Save your recovery key.' }), ' If you lose your account, it gets your identity key back, in the Kuraa app. It is shown only now: this server never had it.'),
    el('p', { className: 'key', textContent: line, dataset: { testid: 'auth-recovery-key' } }),
    el('div', { className: 'row' }, copy, download),
    el('p', { className: 'muted', textContent: 'Keep it somewhere safe, such as a password manager or a printout. Anyone who has it can take over your identity key.' }),
    el('label', { className: 'check' }, saved, 'I’ve saved it somewhere safe'),
    el('div', { className: 'stack' }, open, err),
  );
}

// --- Signed in: your sign-in here ------------------------------------------

interface Me { name: string; passkeys: { id: string; label: string; created: number; lastUsed: number | null; opens?: boolean; waits?: number }[]; sessions: number; server: string; serverDevice: string; shared: boolean; confirmed: boolean }

async function account(note = ''): Promise<void> {
  const me = await call<Me>('/me');
  const err = errorLine();
  err.textContent = note;
  const day = (t: number | null) => (t ? new Date(t).toLocaleDateString() : 'never');
  // What changes how they sign in here (a passkey added or removed): never on a shared computer,
  // and elsewhere with their passkey used lately, which the server asks for again after a few minutes.
  const open = !me.shared && me.confirmed;
  /** The server asking for their passkey again: this view, with the button that does. */
  const unconfirmed = (e: unknown) => {
    if (!(e as { confirm?: boolean }).confirm) throw e;
    return account((e as Error).message);
  };
  const confirm = button('Confirm it’s you', () => undefined, { testid: 'auth-confirm' });
  confirm.onclick = busy(confirm, err, async () => {
    const { ask, options } = await call<{ ask: string; options: PublicKeyCredentialRequestOptionsJSON }>('/confirm', {});
    const used = await usePasskey(options);
    await call('/confirm/finish', { ask, ...used });
    await account();
  });
  const add = button('Add a passkey', () => undefined, { testid: 'auth-add-passkey' });
  add.onclick = busy(add, err, async () => {
    const asked = await call<{ ask: string; options: PublicKeyCredentialCreationOptionsJSON }>('/passkeys', {}).catch(unconfirmed);
    if (!asked) return;
    const response = await createPasskey(asked.options);
    await keptOrForgotten(asked.options, response, () => call('/passkeys/finish', { ask: asked.ask, ...made(response) }));
    await account();
  });
  // What was kept in this browser for them goes too (0173).
  const out = button('Sign out', () => void call('/signout', {})
    .then(() => forgetSignedOut(me.serverDevice)).then(() => location.replace('/auth/')), { testid: 'auth-signout' });
  const others = button('Sign out everywhere else', () => void call('/signout-others', {}).then(() => account()));
  show(
    el('h1', { textContent: me.name }),
    el('p', { className: 'muted', textContent: `Signed in to ${me.server}${me.sessions > 1 ? `, in ${me.sessions} places` : ''}.` }),
    el('h2', { textContent: 'Passkeys' }),
    el('ul', { className: 'list' }, ...me.passkeys.map((p) => el('li', {},
      el('span', {}, p.label, el('br'), el('span', { className: 'muted', textContent: p.waits
        ? `Added ${day(p.created)} by a passcode mailed to you: it opens your identity key on ${when(p.waits)}, unless you stop it`
        : `Made ${day(p.created)}, last used ${day(p.lastUsed)}${p.opens === false ? '. It cannot open your keys here: sign in with another' : ''}` })),
      // One that waits (0805): stopped by any session, as stopping it adds nothing.
      p.waits ? button('Stop it', () => void call(`/passkeys/${encodeURIComponent(p.id)}`, undefined, 'DELETE').then(() => account()).catch((e: Error) => { err.textContent = e.message; }), { testid: 'auth-passkey-stop' })
        : open && me.passkeys.length > 1 ? button('Remove', () => void call(`/passkeys/${encodeURIComponent(p.id)}`, undefined, 'DELETE').then(() => account(), unconfirmed).catch((e: Error) => { err.textContent = e.message; })) : null,
    ))),
    // Not on a shared computer, where the next person at it could add theirs: the server refuses it there too.
    me.shared ? el('p', { className: 'muted', textContent: 'Signed in as on a shared computer: add or remove passkeys from a computer or phone of your own.' })
      : open ? add
        : el('div', { className: 'stack' }, el('p', { className: 'muted', textContent: 'To add or remove a passkey, confirm it’s you with your passkey.' }), confirm),
    err,
    el('hr'),
    el('div', { className: 'row' }, out, others),
    el('p', {}, button('Back to Kuraa', intoApp, { link: true })),
  );
}

void (async () => {
  // Signed out from the app: what was kept in this browser for them, forgotten here, with nothing of theirs open (0173).
  await forgetSignedOut();
  // And what an earlier release kept here for no one in particular.
  await forgetUnscoped();
  server = { ...server, ...(await call<typeof server>('/info').catch(() => ({}))) };
  // An invitation from this server's mail (0642), and the app's asks (0643): whether or not this browser is signed in here.
  if (location.pathname.startsWith('/auth/invitation')) return invitation();
  if (location.pathname.startsWith('/auth/app')) return approveApp();
  if (location.pathname.startsWith('/auth/device')) return deviceLink();
  if (location.pathname.startsWith('/auth/account')) {
    if (!server.signedIn) return start();
    return account().catch(() => start());
  }
  if (server.signedIn) return intoApp();
  start();
})();
