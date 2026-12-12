// Signing in to a Kuraa server from a browser (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md):
// with a passkey; the first time, approved by the person's Kuraa app (a short code), or joining from
// an invite link (their identity made on the server, their recovery key made here and kept by them);
// a lost passkey replaced with that recovery key. Accounts here (0611, 0643): signed in to by their passkey, made once
// their address is proved, and approving what the Kuraa app asks to do as them. And, signed in (/auth/account), their
// passkeys, approving another browser, and signing out. Plain DOM: this page is small, and runs before the app.
import './auth.css';
import { browserSupportsWebAuthn, startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON } from '@simplewebauthn/browser';
import { newRecoveryKey, parseRecoveryLine, recoveryLine, type RecoveryKey } from './recoveryKey.js';
import { identityId, incept, keyFromSecret, newKey, PRF_SALT, rotate, seal, sealingKey, unlock, vouchFor, vouchPresent, type KeyEvent, type Unsealed } from './identity.js';
import { makeBrowserStorage } from '@kuraa-writer/feature-kit/storage';
import { TAB_KEYS, openKeys } from './present.js';
import { forgetSignedOut, forgetUnscoped, retired } from './signout.js';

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

/**
 * Make a passkey, by the server's options. Their PRF request (`prf: {}`, 0174) is given its input here, as
 * `unlock` asks with it: Windows refuses a passkey asked for PRF with no input (UnknownError, as Firefox there
 * asks Windows Hello). A secret the authenticator gives back for it is dropped from what goes to the server, which
 * must never have it: only whether the passkey has PRF is kept.
 */
async function createPasskey(options: PublicKeyCredentialCreationOptionsJSON): Promise<RegistrationResponseJSON> {
  const ext = options.extensions as Record<string, unknown> | undefined;
  const optionsJSON = ext && 'prf' in ext ? { ...options, extensions: { ...ext, prf: { eval: { first: PRF_SALT } } } as typeof options.extensions } : options;
  const response = await startRegistration({ optionsJSON });
  const results = response.clientExtensionResults as Record<string, unknown>;
  if (results.prf) {
    const enabled = (results.prf as { enabled?: unknown }).enabled;
    response.clientExtensionResults = { ...results, prf: typeof enabled === 'boolean' ? { enabled } : {} } as typeof response.clientExtensionResults;
  }
  return response;
}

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
    const response = await startAuthentication({ optionsJSON: options });
    await call('/signin/finish', { ask, response, shared });
    intoApp();
  });
  const sharedBox = el('input', { type: 'checkbox', id: 'shared', checked: shared, dataset: { testid: 'auth-shared' } });
  sharedBox.onchange = () => {
    shared = sharedBox.checked;
  };
  show(
    el('h1', { textContent: `Sign in to ${server.name}` }),
    el('p', { className: 'muted', textContent: 'Kuraa, on this server: your workspaces here, as on a computer of your own.' }),
    el('label', { className: 'check' }, sharedBox, 'This is a shared or public computer'),
    el('p', { className: 'muted', textContent: 'Nothing of yours is kept in this browser, you are signed out after 30 minutes unused or when the browser closes, and no passkey is left on this computer: use one on your phone or a security key.' }),
    el('div', { className: 'stack' }, signIn, err),
    el('h2', { textContent: 'First time here?' }),
    el('div', { className: 'stack' },
      button('I use the Kuraa app', fromApp, { testid: 'auth-pair' }),
      // An account here (0611, 0643): this server keeps the identity, and approves this browser itself.
      server.accounts ? button('I have an account here', byAccount, { testid: 'auth-account' }) : null,
      button('I have an invite link', join, { testid: 'auth-join' }),
    ),
    el('hr'),
    el('p', { className: 'muted' }, 'Lost your passkey? ', button('Use your recovery key', recover, { link: true, testid: 'auth-recover' })),
  );
}

/** Keys kept for this tab alone (0173: the seat's tab storage), where they cannot be sealed. */
async function keepForTab(keys: Unsealed): Promise<void> {
  const { seat } = await call<{ seat: string }>('/me');
  makeBrowserStorage({ scope: seat, shared: false }).tab.set(TAB_KEYS, JSON.stringify(keys));
}

// --- Accounts here, by passkey (0643) ----------------------------------------
//
// No password anywhere: an account signs in by its passkey, made on this page once its address is proved (a passcode
// mailed, or the owner's invitation); a passkey lost is replaced the same way. The Kuraa app asks this page to approve
// what it does as the account (signing in, an act by the identity kept here, a move, a new address): the page answers
// with a code, given back to the app on this computer by a kuraa:// link, or typed there.

const accountCall = <T>(path: string, body: unknown): Promise<T> => call<T>(`/account${path}`, body);

/** What the page is told of an app's ask: what for, from which device, and whose (an identity's name, where it names one). */
interface AskShown {
  for: 'sign-in' | 'act' | 'move-in' | 'move-out' | 'email';
  device: string;
  name: string | null;
  expires: number;
  /** For an act (0702): what the server signs, named here as your passkey approves it, and nothing else. */
  act?: { kind: 'revoke'; key: string; name: string | null; lost: boolean } | { kind: 'vouch'; key: string; name: string } | { kind: 'name'; name: string; key: string }
    | { kind: 'passkey-remove'; id: string; label: string } | { kind: 'email-passkeys'; on: boolean };
}

/** An app's ask approved: its code, and the identity asking where it named one (so the link opens that person's window). */
interface Approved { code: string; person?: string }

/** What signing a browser in by an account answers: as a pairing approved, signed in with that passkey. */
interface AccountSignedIn { state: 'account' | 'signed-in'; name: string; credential: string }

/** A code as shown to be read and typed: six digits in two groups of three (0694). */
const shownCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** An account's passkey used: `app`, an app's ask approved by it; `pair`, this browser signed in by it. */
async function accountPasskeyUsed<T>(extra: { app?: string; browser?: true; shared?: boolean }): Promise<T> {
  const { challenge, options } = await accountCall<{ challenge: string; options: PublicKeyCredentialRequestOptionsJSON }>('/passkey/use', extra.app ? { ask: extra.app } : {});
  const response = await startAuthentication({ optionsJSON: options });
  return accountCall<T>('/passkey/used', { challenge, response, ...extra });
}

/** An account's passkey made by an address proved: a new account (with its name), a passkey lost, or a move here. */
async function accountPasskeyMade<T>(proof: string, name: string | null, extra: { app?: string; browser?: true; recovery?: string }): Promise<T> {
  const { challenge, options } = await accountCall<{ challenge: string; options: PublicKeyCredentialCreationOptionsJSON }>('/passkey/new', { proof });
  const response = await createPasskey(options);
  return keptOrForgotten(options, response, () => accountCall<T>('/passkey/made', { challenge, response, proof, ...(name ? { name } : {}), ...extra }));
}

/**
 * An account made (0702, principle 1): its recovery key made here, in this browser, and only its public half sent, so
 * the server never has it; shown to save before anything else, then `then` with what the server answered.
 */
async function accountMade<T>(proof: string, name: string, extra: { app?: string }, then: (r: T) => void): Promise<void> {
  const key = await newRecoveryKey();
  const r = await accountPasskeyMade<T & { events: unknown[] }>(proof, name, { ...extra, recovery: key.publicKey });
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
  act: 'make a change with your identity, which this server keeps',
  'move-in': 'move its identity here, to an account of its own',
  'move-out': 'take your identity off this server, into the app',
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
    const r = await accountPasskeyMade<{ name: string; email: string }>(proof, null, {});
    show(
      el('h1', { textContent: 'Passkey added' }),
      el('p', { className: 'muted', textContent: `It signs in to your account on ${server.name} (${r.email}) from now on. You can close this page.` }),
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
    await keptOrForgotten(options, response, () => call('/device/finish', { ask, response }));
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
  if (link) return passkeyByLink(link);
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
    el('h1', { textContent: asked.name ? `Approve Kuraa, ${asked.name}` : 'Approve Kuraa' }),
    el('p', {}, 'Kuraa on ', el('strong', { textContent: asked.device || 'a device' }), ` asks to ${asked.act ? actSaid(asked.act) : ASKED_FOR[asked.for]} on ${server.name}.`),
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
      if (p.account) return handBack(ask, await accountPasskeyMade<Approved>(p.proof, null, { app: ask }));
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
    try {
      handBack(ask, await accountPasskeyUsed<Approved>({ app: ask }));
    } catch (e) {
      // The account has no passkey yet (made with a password before 0643): one is made by its address.
      if ((e as { answer?: { noPasskey?: boolean } }).answer?.noPasskey) byAddress.click();
      else throw e;
    }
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

/** The account made (0642, 0698): Kuraa got, if it is not on this computer yet, then opened to sign in to it. */
function invited(name: string): void {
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
    el('p', { className: 'muted' }, 'This link keeps working: open it again on any computer to come back here. Once a workspace here has you in, you can also sign in to this server in your browser with “I have an account here”.'),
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
    el('p', {}, 'In the Kuraa app, on the device keeping your identity, open ', el('strong', { textContent: 'Settings › You › Add a device… › A browser, on a server' }), ' and give it this server’s address:'),
    el('p', { className: 'key', textContent: location.origin }),
    el('p', {}, el('a', { href: appLink(), textContent: 'Open it in the Kuraa app', dataset: { testid: 'auth-open-app' } }), ' (on this computer).'),
    el('p', { className: 'muted', textContent: 'It makes this server one of your devices, and gives you a link: open it in this browser to make a passkey here. If you run the server, or are one of its admins, it is under Settings › You › Your servers there.' }),
    button('Back', start, { link: true }),
  );
}

// --- An account here (0611) -------------------------------------------------
//
// Where this server keeps accounts, and so the identities of those who made one: the account's passkey (0643), and the
// identity kept here approves this browser as the app would approve its code (its key for changes too); that passkey
// signs in here from then on. No passkey on this device (or one lost): one made by the account's address, proved by a
// passcode. Signed in for this visit alone on a shared computer, where no passkey is made.

function byAccount(): void {
  const err = errorLine();
  const use = button('Sign in with my passkey', () => undefined, { primary: true, testid: 'auth-account-passkey' });
  use.onclick = busy(use, err, () => signedInByAccount(() => accountPasskeyUsed<AccountSignedIn>({ browser: true, shared })));
  const byAddress = button('No passkey on this device? Use your email address', () => byEmail({
    heading: 'A passkey for your account',
    about: `A passcode is mailed to your account’s address, and you make a passkey for it on this device.`,
    back: byAccount,
    then: async (p) => {
      if (!p.account) throw new Error(`There is no account at this address on ${server.name}. Make one in the Kuraa app, or with the link in your invitation.`);
      await signedInByAccount(() => accountPasskeyMade<AccountSignedIn>(p.proof, null, { browser: true }));
    },
  }), { link: true, testid: 'auth-account-email' });
  show(
    el('h1', { textContent: `Sign in to ${server.name}` }),
    el('p', { className: 'muted', textContent: `With the passkey of your account on ${server.name}, which keeps your identity.` }),
    el('div', { className: 'stack' }, use, err),
    // A passkey made on a shared computer would stay there for the next person.
    shared ? el('p', { className: 'muted', textContent: 'On a shared computer, use a passkey on your phone or a security key.' }) : byAddress,
    button('Back', start, { link: true }),
  );
}

/** This browser signed in by its account's passkey, used or made in `by` (0702: no code, no keys of its own). */
async function signedInByAccount(by: () => Promise<AccountSignedIn>): Promise<void> {
  await by();
  intoApp();
}

// --- Joining from an invite link (someone who only uses a browser) -----------
//
// Their identity is made here (0174, step 2): its key, a recovery key kept by them, and a present key that signs
// changes to the workspace; the server is given only their public halves and what they sign, and keeps the keys
// only as this browser seals them with the passkey.

function join(): void {
  const err = errorLine();
  const link = el('textarea', { id: 'invitation', placeholder: 'kuraa-invite:…', spellcheck: false, dataset: { testid: 'auth-invitation' } });
  const name = el('input', { id: 'name', autocomplete: 'name', dataset: { testid: 'auth-name' } });
  const go = button('Continue', () => undefined, { primary: true, testid: 'auth-join-continue' });
  go.onclick = busy(go, err, async () => {
    const who = name.value.trim();
    if (!link.value.trim() || !who) throw new Error('Your invite link and your name, please.');
    const { ask, options, seatKey } = await call<{ ask: string; options: PublicKeyCredentialCreationOptionsJSON; seatKey: string }>('/join', { invitation: link.value.trim(), name: who, shared });
    const response = await createPasskey(options);
    // Made here, kept by you: only their public halves, and what they sign, go to the server.
    const identity = await newKey();
    const recovery = await newKey();
    const present = await newKey();
    const icp = await incept(identity, recovery.publicKey);
    const id = await identityId(icp);
    const seatVouch = await vouchFor(identity, id, [icp], who, seatKey, true);
    const pv = await vouchPresent(identity, id, [icp], who, present);
    show(el('h1', { textContent: 'Joining…' }), el('p', { className: 'muted', textContent: 'Copying the workspace to your place on this server. This can take a moment.' }));
    try {
      const done = await keptOrForgotten(options, response, () => call<{ name: string; credential: string }>('/join/finish', { ask, response, events: [icp], seatVouch, present: { key: pv.key, proof: pv.proof, keyProof: pv.keyProof } }));
      // The recovery key first (0473 M5): until the passkey seals them, the keys are in this page alone, and with it
      // a page closed or a sealing refused loses nothing that cannot be recovered.
      const keys: Unsealed = { v: 1, id, identity: identity.secretKey, present: present.secretKey };
      saveRecoveryKey(done.name, recovery, [icp], 'Joined', { label: 'Continue', testid: 'auth-open', run: async () => lockKeys(done.credential, keys, intoApp) });
    } catch (e) {
      join();
      document.querySelector('.error')!.textContent = (e as Error).message;
    }
  });
  show(
    el('h1', { textContent: 'Join with an invite link' }),
    el('p', { className: 'muted', textContent: 'Someone in a workspace on this server gave you a link. Your place here is made for you, with a passkey to sign in by.' }),
    el('label', { htmlFor: 'invitation', textContent: 'Invite link' }), link,
    el('label', { htmlFor: 'name', textContent: 'Your name, as others will see it' }), name,
    el('div', { className: 'stack' }, go, err),
    button('Back', start, { link: true }),
  );
}

/**
 * Your keys sealed by the passkey just made (0174, step 2): its PRF secret, given with one more touch, so the
 * server keeps them only as it cannot read them. A passkey without PRF cannot: then changes to who is in the
 * workspace and who reads what wait for one that can (or the Kuraa app).
 */
function lockKeys(credential: string, keys: Unsealed, then: () => void): void {
  const err = errorLine();
  const go = button('Keep my keys with this passkey', () => undefined, { primary: true, testid: 'auth-lock-keys' });
  go.onclick = busy(go, err, async () => {
    const got = await unlock([credential]);
    if (!got) {
      err.textContent = 'This passkey cannot keep keys here (it has no PRF). Your key is kept in this tab until you close it; after that, changing who is in the workspace or who reads what needs a passkey that can, or the Kuraa app.';
      skip.hidden = false;
      return;
    }
    await call('/vault', { credential: got.credential, sealed: await seal(await sealingKey(got.prf), keys) });
    then();
  });
  const skip = button('Go on', () => void keepForTab(keys).then(then), { link: true, testid: 'auth-lock-skip' });
  skip.hidden = true;
  show(
    el('h1', { textContent: 'Keep your keys with your passkey' }),
    el('p', { textContent: 'Changes to who is in a workspace and who reads what are signed by a key of yours, made in this browser. Your passkey locks it, so this server keeps it without being able to use it.' }),
    el('div', { className: 'stack' }, go, err, skip),
  );
}

/**
 * The recovery key, shown once: kept by the person, never sent. `then`: what its button does once it is saved (a
 * recovery's passkey, made only after: 0453, H3); none, it opens Kuraa.
 */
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
    el('p', {}, el('strong', { textContent: 'Save your recovery key.' }), ' If you lose your passkey, it gets you back in, here or in the Kuraa app. It is shown only now: this server never had it.'),
    el('p', { className: 'key', textContent: line, dataset: { testid: 'auth-recovery-key' } }),
    el('div', { className: 'row' }, copy, download),
    el('p', { className: 'muted', textContent: 'Keep it somewhere safe, such as a password manager or a printout. Anyone who has it can take over your identity.' }),
    el('label', { className: 'check' }, saved, 'I’ve saved it somewhere safe'),
    el('div', { className: 'stack' }, open, err),
  );
}

// --- A lost passkey, replaced with the recovery key --------------------------
//
// Recovered here (0174, step 2): the recovery key, which never leaves this browser, becomes the identity's key, a
// new recovery key and present key are made, and the server is given the identity's log and what they sign. An
// identity the server kept before (0170) leaves it so.

function recover(o: { heading?: string; about?: string } = {}): void {
  const err = errorLine();
  // Made once for this page (0453, H3): a recovery begun again (a passkey refused) keeps the recovery key already shown
  // to save, as nothing is taken until its passkey is made.
  let made: { next: RecoveryKey; present: Awaited<ReturnType<typeof newKey>> } | null = null;
  const line = el('textarea', { id: 'line', placeholder: 'kuraa-recovery:…', spellcheck: false, dataset: { testid: 'auth-recovery-line' } });
  const go = button('Continue', () => undefined, { primary: true, testid: 'auth-recover-continue' });
  go.onclick = busy(go, err, async () => {
    const was = parseRecoveryLine(line.value);
    const key = await keyFromSecret(was.secretKey);
    const id = await identityId(was.events[0] as Extract<KeyEvent, { t: 'icp' }>);
    const { seatKey } = await call<{ seatKey: string }>('/recover/seat', { id });
    // The next recovery key, and a new present key, made here like the first: only their public halves are sent.
    made ??= { next: await newKey(), present: await newKey() };
    const { next, present } = made;
    const events = [...was.events, await rotate(was.events, key, next.publicKey, [seatKey])];
    const seatVouch = await vouchFor(key, id, events, was.name, seatKey, true);
    const pv = await vouchPresent(key, id, events, was.name, present);
    const r = await call<{ ask: string; options: PublicKeyCredentialCreationOptionsJSON; name: string }>('/recover', { events, seatVouch, present: { key: pv.key, proof: pv.proof, keyProof: pv.keyProof }, shared });
    // The new recovery key saved first (0453, H3): once the passkey is made the recovery is taken, and the key used is
    // spent, so the next must already be kept wherever this page goes after.
    saveRecoveryKey(r.name, next, events, 'Almost there', {
      label: 'Make a passkey',
      testid: 'auth-make-passkey',
      run: async () => {
        const response = await createPasskey(r.options);
        const done = await keptOrForgotten(r.options, response, () => call<{ credential: string }>('/recover/finish', { ask: r.ask, response }));
        lockKeys(done.credential, { v: 1, id, identity: key.secretKey, present: present.secretKey }, intoApp);
      },
    });
  });
  show(
    el('h1', { textContent: o.heading ?? 'Use your recovery key' }),
    el('p', { className: 'muted', textContent: o.about ?? 'For someone who joined this server from an invite link. It stays in this browser: the server never sees it. If you use the Kuraa app, recover your identity there, then sign in from it.' }),
    el('label', { htmlFor: 'line', textContent: 'Recovery key' }), line,
    el('div', { className: 'stack' }, go, err),
    button('Back', start, { link: true }),
  );
}

// --- Signed in: your sign-in here ------------------------------------------

interface Me { name: string; kind: string; passkeys: { id: string; label: string; created: number; lastUsed: number | null }[]; sessions: number; server: string; seat: string; shared: boolean; confirmed: boolean }

/** Give a new passkey this browser's keys (0174): opened (kept for this tab, or with a passkey that has them), sealed anew. */
async function keysFor(credential: string, seat: string, err: HTMLElement): Promise<void> {
  const keys = await openKeys(makeBrowserStorage({ scope: seat, shared: false }).tab).catch(() => null);
  if (!keys) return;
  const fresh = await unlock([credential]);
  if (!fresh) {
    err.textContent = 'The new passkey signs you in, but cannot keep keys here (it has no PRF).';
    return;
  }
  await call('/vault', { credential, sealed: await seal(await sealingKey(fresh.prf), keys) });
}

async function account(note = ''): Promise<void> {
  const me = await call<Me>('/me');
  const err = errorLine();
  err.textContent = note;
  const day = (t: number | null) => (t ? new Date(t).toLocaleDateString() : 'never');
  // What changes how they sign in here (a passkey added or removed, a browser approved): never on a shared computer,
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
    const response = await startAuthentication({ optionsJSON: options });
    await call('/confirm/finish', { ask, response });
    await account();
  });
  const add = button('Add a passkey', () => undefined, { testid: 'auth-add-passkey' });
  add.onclick = busy(add, err, async () => {
    const asked = await call<{ ask: string; options: PublicKeyCredentialCreationOptionsJSON }>('/passkeys', {}).catch(unconfirmed);
    if (!asked) return;
    const response = await createPasskey(asked.options);
    const { credential } = await keptOrForgotten(asked.options, response, () => call<{ credential: string }>('/passkeys/finish', { ask: asked.ask, response }));
    // Your keys in this browser (0174): the new passkey given them too, opened first with one that has them.
    if (me.kind !== 'held') await keysFor(credential, me.seat, err);
    await account();
  });
  // What was kept in this browser for them goes too (0173).
  // A present key kept for this tab alone revoked by its own word as it goes, as the app's Sign out does (0473 L8).
  const out = button('Sign out', () => void retired(makeBrowserStorage({ scope: me.seat, shared: false }).tab)
    .then((present) => call('/signout', present ? { present } : {}))
    .then(() => forgetSignedOut(me.seat)).then(() => location.replace('/auth/')), { testid: 'auth-signout' });
  const others = button('Sign out everywhere else', () => void call('/signout-others', {}).then(() => account()));
  show(
    el('h1', { textContent: me.name }),
    el('p', { className: 'muted', textContent: `Signed in to ${me.server}${me.sessions > 1 ? `, in ${me.sessions} places` : ''}.` }),
    el('h2', { textContent: 'Passkeys' }),
    el('ul', { className: 'list' }, ...me.passkeys.map((p) => el('li', {},
      el('span', {}, p.label, el('br'), el('span', { className: 'muted', textContent: `Made ${day(p.created)}, last used ${day(p.lastUsed)}` })),
      open && me.passkeys.length > 1 ? button('Remove', () => void call(`/passkeys/${encodeURIComponent(p.id)}`, undefined, 'DELETE').then(() => account(), unconfirmed).catch((e: Error) => { err.textContent = e.message; })) : null,
    ))),
    // Not on a shared computer, where the next person at it could add theirs, or approve their own browser: the server
    // refuses them there too.
    me.shared ? el('p', { className: 'muted', textContent: 'Signed in as on a shared computer: add or remove passkeys from a computer or phone of your own.' })
      : open ? add
        : el('div', { className: 'stack' }, el('p', { className: 'muted', textContent: 'To add or remove a passkey, confirm it’s you with your passkey.' }), confirm),
    // An identity this server kept (0170), taken into the browser with the recovery key (0174, step 2).
    ...(me.kind === 'held' ? [
      el('h2', { textContent: 'Your identity' }),
      el('p', { className: 'muted', textContent: 'This server keeps your identity, so whoever runs it could change who is in your workspaces in your name. Take it into your browser with your recovery key: it never comes here.' }),
      button('Take it into my browser', () => recover({ heading: 'Take your identity into your browser', about: 'Your recovery key stays in this browser. Afterwards your keys are locked by your passkey, and this server cannot change who is in a workspace in your name. You are signed out everywhere, and make a new passkey.' }), { testid: 'auth-take-identity' }),
    ] : []),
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
