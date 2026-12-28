# Keys and codes

Every key Kuraa makes or uses, and every code people pass between them: what each is, where it is kept, and what it
does. Who may do what with them is [The policy](Policy.md)'s and [Working together](Working-together.md)'s to say;
this page is the inventory.

## Where things are kept

- **Your person's folder**: `~/.kuraa/`. On a computer several people use, each after the first has
  `~/.kuraa/people/<folder>/`, with the same files.
- **Between people on one computer** the boundary is its login
  ([0715](../decisions/0715-the-computers-login-is-the-boundary-between-people.md)): each person's folder and key store
  items keep their things apart, not from each other, as all of them belong to the login. People who must not read
  each other's work use logins of their own. On a server, people are kept apart by their passkeys instead (below).
- **The key store** is the operating system's own: the Keychain on a Mac and an iPhone, Credential Manager on Windows
  (kept on that machine, never roaming), the Secret Service (GNOME Keyring, KWallet) on Linux. Items are under the
  service `Kuraa`, named after the person's folder on a computer several people use (`people/<folder>/…`). Where a key
  is in the store, its file beside your identity keeps only the public half and the item's name
  ([0576](../decisions/0576-this-devices-keys-in-the-key-store.md)).
- **The signer** ([0743](../decisions/0743-the-keys-in-a-signer-of-their-own.md)): in the desktop app and the iPhone's, this device's
  signing and box keys, a sealed space's keys, and your identity's key for something you do yourself, are read from
  the key store into the app's own signer, or made there, and never given to Kuraa's host: the host asks it to sign or
  open by a key's public half, and it refuses to sign anything a key's role does not sign. A server and the command line
  start the same signer as a program of their own (`kuraa-signer`, in their archive), which reads and makes this
  device's keys in their files itself. Elsewhere (`pnpm dev`, the tests) the host holds them itself. This device's own view in
  Settings › You (its row among your devices, [0767](../decisions/0767-your-devices-each-a-view.md)) says under **What this device signed** what the signer signed since it started, by this device's key and your identity's,
  and what it refused, and why. When you confirm it is you for something you do (adding or removing a device, moving
  your identity, asking one of your servers), the app's signer words the system's dialog from what is to be signed, and
  your identity's key, read for it, signs nothing else.
- **No key store** where there is no app: a server, the command line, `pnpm dev` (which reads the Mac's Keychain items
  the app made, but keeps what it makes in files), and Linux with no Secret Service running. There the files keep the
  whole key, readable only by the account that runs Kuraa, and Settings › You says so; your identity's own key is then
  kept only until Kuraa closes, never in a file.
- **A workspace's own state** is in its git folder, `.git/kuraa/`, which since
  [0700](../decisions/0700-a-workspaces-history-beside-its-folder.md) is beside the folder, in
  `~/.kuraa/repositories/<name>.git/`, not in it: a copied, zipped or shared workspace folder carries no key. A coder's
  repository opened as a workspace keeps its `.git` where it is. It is sorted by what each file is for
  ([1066](../decisions/1066-the-state-folder-sorted.md)): `shared/`, who is in the workspace, as its devices tell one
  another; `device/`, this device's own, its key and the workspace's secret among it, which no copy of the folder keeps;
  `history/`, what is kept of the history beside git's own; `work/`, what nothing makes again (edits not yet written,
  what was deleted, results of runs); and `cache/`, safe to delete while the workspace is closed.

## Your identity

| Key | What it is | Where it is kept | What it does |
|---|---|---|---|
| **Identity key** (Ed25519) | You, as a person | On your identity's **holder** alone: a device of yours (the key store; `person.json` keeps your name and the identity's log) or a server account (its `accounts.json`, sealed) | Signs what only you may do: vouch for a device, remove one, change your name, move the identity, hand over a workspace. Never copied: *Move…* makes a new key where the identity goes ([0702](../decisions/0702-one-holder-and-devices.md)) |
| **Recovery key** (Ed25519, saved as a `kuraa-recovery:` line: the identity's ID, the key, your name; about 110 characters, the same for as long as the key is yours, [0761](../decisions/0761-a-recovery-key-of-fixed-length.md)) | The key over the identity key | **Yours alone, outside Kuraa.** Made on your device or in your browser and shown to save; the device keeps it in the key store (`recovery.json`) only until you say it is saved. No server keeps it, sealed or not | Takes the identity back from any holder, by a rotation to new keys, on a device that has your identity or one of your workspaces (the line carries no log: the device reads it there), or on one with nothing of yours, from a server of yours found by your backup key, or from the device of someone in one of your workspaces, found by a link to it (*Lost every device? Use your recovery key…* in the welcome, [1002](../decisions/1002-a-testers-reports-of-21-december.md), [0806](../decisions/0806-the-recovery-key-opens-and-finds.md), [0828](../decisions/0828-one-recovery-pushed-or-pulled.md)). The log names the next recovery key by its digest. Lost with every device and every server of yours, the identity is gone, and you go on as a new one ([0686](../decisions/0686-a-new-identity-takes-a-lost-ones-place.md)) |
| **Backup key** (X25519, and an X-Wing half) | Both made from the recovery key (HKDF, each with its own label), never kept | The X25519 half's public key named in the identity's log; the X-Wing half named by the X25519 half's own signature (XEdDSA), a statement kept beside your identity and said in each workspace ([0806](../decisions/0806-the-recovery-key-opens-and-finds.md)); both secrets made again from the recovery key when that is in hand | Your own key (below, 1041) and your settings key, sealed to the X-Wing half where it is named, so servers keep them and any copy of your settings opens with the recovery key: a recovery opens the key you had with it, and so the workspace secrets and sealed spaces sealed to that key; a device recovered with none of your keys names a new one beside it. An identity made before 0806 names its X-Wing half by itself where the recovery key is still on the device, as Kuraa starts ([0862](../decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md)), else once you use your recovery key again (Settings › You asks). Its public half is also your *meeting point*: your servers wait at a DHT topic made from it, and answer only whoever signs with it (XEdDSA, over the connection), sealed to it, with your log, the workspaces of yours they hold and your settings, which they carry sealed ([0830](../decisions/0830-your-servers-carry-your-settings-sealed.md)), for a device with nothing but your recovery key. Each workspace's devices wait likewise for each person in it, at a topic made from the workspace's ID and that person's backup key ([0828](../decisions/0828-one-recovery-pushed-or-pulled.md)) |
| **Your own key** (X-Wing; [1041](../decisions/1041-a-persons-key-and-three-acts.md)) | What is sealed for you is sealed to it, once, whichever device opens it | On each computer and phone of yours (`person-key.json`, the secret in the key store; those you had before beside it, `person-key-before-….json`). Never on a server, a server's device of yours included. Named by your identity (`person-key-named.json`, and said in each workspace); where a server keeps your identity, a device signing in offers one and the server names it, keeping the statement alone | A workspace's secret in a removal and each sealed space's key are sealed to it, so a device new to you opens all of it with the one key. It reaches each device sealed to that device's X-Wing key, by any device of yours that has it, as a record the workspace's devices and servers carry: the two need not be on together. Sealed to your backup key's X-Wing half too, so a recovery with no device left opens it. It stays as it is when you remove a device ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)): the device removed keeps its copy. A recovery on a device that has it names it again; on a device with none of your keys it makes a new one, and the one before is kept beside it for what was sealed to it. One a Kuraa from before made anew at a removal is followed the same way. Whoever is in a workspace seals its spaces' keys to a key named since |
| **Settings key** (32 random bytes) | Seals what is private in your settings | `settings-key.json`: the key now and those it replaced (a ring), the secret in the key store ([0660](../decisions/0660-the-settings-key-kept.md)) | Seals, with AES-256-GCM, the credentials and paired servers your settings carry to your other computers ([0206](../decisions/0206-credentials-and-the-version-timing.md)). It stays as it is when a device is removed, and in a recovery ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)): a device signing in again takes it with your recovery key. A new one is made only by a device recovered with nothing that could not take it so. Sealed to your computers and to your backup key's X-Wing half ([0806](../decisions/0806-the-recovery-key-opens-and-finds.md)), never given to a server |

Beside them, records rather than keys: the keys you revoked (`revoked.json`), a move to a server begun and not yet finished
(`move-in.json`), and, where a server keeps your identity, which one
(`account.json`).

## Each of your computers and phones

| Key | Where it is kept | What it does |
|---|---|---|
| **Signing key** (Ed25519) | `signing.json`, the secret in the key store | This device as yours: vouched for by your identity, it signs the device's commits and records, its changes to your settings (each signed, so a server device cannot put back what your computers took out: [0661](../decisions/0661-what-a-seat-writes-said-by-your-computers.md)), and what it asks of your servers |
| **Box key** (X25519) | `box.json`, the secret in the key store | Names this device in its statement and your settings ([0454](../decisions/0454-one-place-holds-your-identity.md)). Nothing is sealed to it since [0871](../decisions/0871-nothing-sealed-to-a-box-key.md): a space's key sealed to it before still opens with it, inside the signer |
| **X-Wing key** (ML-KEM-768 with X25519) | `xwing.json`, the secret in the key store (on an iPhone for now, in the file, read by the app) | Sealing to this device safe from a quantum computer ([0755](../decisions/0755-sealed-to-devices-against-a-quantum-computer.md)): once your identity names it, your own key (1041: which opens workspaces' secrets and sealed spaces' keys), your settings key, your server device's key and your account's vault are sealed to it, and to nothing else: a device whose X-Wing key is not named is sealed nothing ([0871](../decisions/0871-nothing-sealed-to-a-box-key.md)); each bound to what it is and to this key, so that one opens as nothing else ([0802](../decisions/0802-sealed-to-a-device-for-what-it-is.md)). Named as the device is added (by its words, as Kuraa Notes, as it signs in with your account, or as a server made one of your devices: [0779](../decisions/0779-an-x-wing-key-named-as-each-device-is-added.md), 0871), else in your identity's next act. A device signed in with your account before 0871 is named by nothing: Settings › You asks it to sign in again, with nothing asked of you, as the device's own word for it is checked by the signer |
| **Device statement** (a signature) | `vouched.json`, and said in each workspace | Your identity's word naming this device's signing key and its box key (its X-Wing key in a statement of its own beside it), and, for a browser, what it is and the server device it signs in through. A key counts as a person's only by such a statement ([0702](../decisions/0702-one-holder-and-devices.md)). Numbered by your identity as it signs, and the higher number counts, so an older one passed on again brings nothing back ([0713](../decisions/0713-a-device-stated-once-and-bound-by-number-server-devices.md)) |
| **Credentials** (a Zotero key, a reMarkable pairing, a backup site's token) | The key store, by name (`features.device-remarkable/pairing`); shared with your other computers through your settings, sealed by the settings key | Reaching the outside services they are for |
| **The app's access code** | Kept with where the app's hub listens, from one start to the next ([0244](../decisions/0244-kept-in-the-menu-bar.md)) | The app's window talking to the host it runs on this computer, and nothing else |

## Each workspace

In `.git/kuraa/device/` (see above).

| Key | Where it is kept | What it does |
|---|---|---|
| **Device key** (Ed25519; one for the device, taken by each workspace made, joined or copied here since [1040](../decisions/1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), kept in `device-key.json` beside your identity's file; a workspace from before takes it as Kuraa starts, its key of before set aside in `device-before.json`; a server's keeps one of its own) | `device.json`, the secret in the key store ([0696](../decisions/0696-a-copied-folder-is-not-that-device.md)) | This device in this workspace: what the others know it by and let in. A `device.json` whose item this computer's store has not is another computer's: Open a folder… takes it as a copy, and a workspace on the list whose key is not here does not open |
| **Workspace secret** | `workspace.json`, with the workspace's ID, readable only by the account that runs Kuraa | Finding the workspace's devices on the network. Handed to someone joining with their welcome, never in a link ([0050](../decisions/0050-networking-review.md)); it stays as it is, whoever is removed ([1056](../decisions/1056-a-workspaces-secret-that-stays.md)): it seals nothing, and someone removed is let in by it nowhere. One a removal of before made anew ([0916](../decisions/0916-the-removal-carries-the-secret.md)) is read still |
| **Invite links** (`kuraa-invite:`, written compactly since [0761](../decisions/0761-a-recovery-key-of-fixed-length.md); an older Kuraa can't read one) | Given to people; the device that made them keeps only their ids (`links.json`) | Letting someone in: a link carries a key of its own and a grant signed by the device that made it, and whoever joins by it proves they hold its key. A link may be for one person, or bound to one device's key. In a sealed workspace it also carries the key to the workspace's history (*Sealed spaces*) |

## Codes between devices and people

| Code | What it does |
|---|---|
| **Pairing words** | A new device of yours made yours, or your identity moved: of four words, the first two find the other device, the other two are the secret, never sent. Shown once they can be found; the device typing them looks for a minute, and says what failed: wrong words, the other reached but not paired with, found but not reachable (a code closed there, a VPN, Kuraa's Local Network permission turned off on a Mac, a router between), or not found; under *Details*, each try to reach the other device and why it failed, and how this computer stands on the network. The offering computer's log says how its code ended and whether any computer reached it ([0171](../decisions/0171-pairing-words.md), [0430](../decisions/0430-pairing-words-opaque-in-the-render-page.md), [0748](../decisions/0748-pairing-words-found-when-typed.md), [0836](../decisions/0836-pairing-failures-say-what-was-seen.md)) |
| **A server's pairing words** (`kuraa server pair`, `admin-words`) | Becoming a server's owner, or an admin of it ([0442](../decisions/0442-your-servers-take-your-new-workspaces.md), [0456](../decisions/0456-pairing-makes-a-servers-people.md)) |
| **A relay's key** | Made anew each time a device starts its relay, kept nowhere; a relay run on its own keeps `~/.kuraa/relay.json`, and a server its data folder's `relay.json` ([0850](../decisions/0850-joining-through-the-workspaces-server.md)), so the key people and links name goes on working |

## Servers

In the server's data folder, unless said otherwise. See [Servers](Servers.md).

| Key or code | Where it is kept | What it does |
|---|---|---|
| **Server key** (Ed25519) | `signing.json` | The server as a device in the workspaces it is given ([0099](../decisions/0099-servers.md)); the key it is reached by on the network is made from it |
| **Server devices' keys** | Each server device's folder | A server device is a computer of a person's on the server, its key vouched for by their holder: what their browser works through ([0170](../decisions/0170-signing-in-to-a-server-from-a-browser.md)). Its signing, box and X-Wing keys are its own, in its folder, never the server's; it says its X-Wing key in each workspace, so what its person's other devices seal for it reaches it through the server while they are away ([0781](../decisions/0781-a-server-devices-own-keys.md)) |
| **Accounts' key** | Apart from the data folder: `~/.config/kuraa-server/accounts-….key`, or `--accounts-key-file` | Seals the identity keys of the identities the server keeps, in `accounts.json` ([0611](../decisions/0611-server-held-identities.md)), so a copy of the data folder acts as no one. Back it up apart from the data. A recovery key a server kept from before 0702 is dropped as it next reads its accounts |
| **Passkeys** (WebAuthn) | On your devices; the server keeps their public halves | Signing in on the server's page ([0643](../decisions/0643-passkeys-not-passwords.md)). Removing one ends its sessions |
| **Passcodes** (six digits) | Mailed to the address | Proving an address: good ten minutes and five tries, ten wrong in a day stopping it until the next ([0694](../decisions/0694-six-digit-codes.md)) |
| **An app's code** (six digits) | Shown on the server's page | Approving what the app asks of the account; the approved ask gives the app a **grant**, a secret it alone keeps |
| **Session cookie** | Your browser; the server keeps its hash | A session on the server's page: HTTPS only, never readable by script |
| **Given links** | `given.json` | Links an admin left with the server, each bound to one person's device key when it is given, for those the server gives a workspace ([0698](../decisions/0698-workspaces-a-server-gives.md)) |
| **Wake tokens** | The push relay | A random token naming a phone's registration with Apple, so the devices it syncs with can wake it ([0400](../decisions/0400-waking-a-phone-to-sync.md)); the server holds Apple's push key for it |
| **Certificates** | Let's Encrypt's, renewed in the folder; or your own files (`--tls-cert`, `--tls-key`) | HTTPS for the server's page |

The data folder holds the workspaces a server keeps, and the policy, in plain: encrypt the server's disk
([Running a server](Running-a-server.md)).

## Releasing Kuraa

Not in the app: the **updater key** (`~/.tauri`), which signs each release the desktop app updates to; the **Apple
signing** certificates in the Keychain of whoever builds; and the store profiles kept as CI secrets. See
[Releasing](Releasing.md) and [The desktop app](Desktop-app.md).

## Sealed spaces

[0073](../decisions/0073-encrypted-spaces.md): a **key for each space**, made anew whenever someone stops reading it,
each sealing the one before; **lockboxes** holding it once for each reader, sealed to the person's own key ([1041](../decisions/1041-a-persons-key-and-three-acts.md): every device of theirs has it, and their recovery key opens it; a server's device of theirs by its own X-Wing key; none for someone whose identity has named no key yet; what was sealed to each device before still opens); and, on a server that is your device, **your key there** sealed by your passkey
and for your devices, opened while you are there. In a sealed workspace, carriers (servers, and computers that keep
full history) keep the lockboxes sealed with X-Wing and pass them on, so a reader away when its key changed takes the
new one from any of them ([0755](../decisions/0755-sealed-to-devices-against-a-quantum-computer.md)). Someone whose
own key is named later is sealed the latest keys then by any reader's device, not only from the next change
([0777](../decisions/0777-a-readers-key-carried-once-its-x-wing-key-is-named.md), 1041). Work whose key has not reached a
device after ten minutes is said by the sync light: its key comes from another reader's device, once one is online.
So is a device's own work in a space whose key has not reached it, which goes to no one until it does; a latest key
found sealed for no one is not waited for, and a new one made ([0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md), step 7).
Someone who stops reading a space opens nothing written in it after, and what their devices write in it after is
not taken in. What a carrier sees of a space it does not read: that it exists and who reads it (the workspace's policy
says so), which devices write it, how much each writes and when, and when its key changes; never a file, a branch's
name or a commit.

The **workspace's own history** is sealed the same way, as a space everyone in the workspace reads (the
*everyone-space*), its key's lockboxes for every member's devices, so a server knows who is in the workspace, never
what is in it ([0757](../decisions/0757-the-workspaces-own-history-sealed.md)). Each device's own data for each
component (run outputs, tables and plots among them) goes in it too. To let someone in while no member is online, an
**invite link** made in a sealed workspace carries the seed of an X-Wing key of its own, and its maker seals the
workspace's key to it in a lockbox the carriers keep: the newcomer opens it with the link, seals the key for its own
devices, and reads the history at once. The seed is the link's holder's alone, as the link's own key is: never in a
link shown to another device, nor given to a server. As that key was sealed for someone not yet a member, the next
change of readers makes it anew.
