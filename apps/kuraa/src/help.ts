// The help of the server's commands (cli.ts here) and of a release's own (release.ts: install, update, --version), as
// the host's help.ts gives its own (@kuraa-writer/host's cli-topics.ts). Each says what the command's code does: a
// change to a command changes its topic here (help.test.ts checks every command has one, and every option is in it).

import type { HelpTopic } from '@kuraa-writer/host';

const DATA: [string, string] = ['--data <folder>', 'The server’s folder (default ~/.kuraa/server-data).'];

/**
 * The server's topics. `run`: how the server is run, in what they say (`kuraa server`, or `kuraa-server` from the
 * repository); `base`: the word before each command in the help's own index (`server`, or none).
 */
export function serverTopics(run = 'kuraa server', base = 'server'): HelpTopic[] {
  const cmd = (c: string) => [base, c].filter(Boolean).join(' ');
  const by = (c: string) => `${run} ${c}`;
  return [
    {
      command: cmd(''),
      // `help run`, as the host's (its run with no command); `kuraa-server help server` too, from the repository.
      ...(base ? {} : { aliases: ['run', 'server'] }),
      group: 'Running',
      summary: 'Run as a server: always on, headless, holding workspaces for their members',
      usage: [
        `${cmd('')} [--data <folder>] [--public-address <host[:port]>] [--peer-port 5872] [--dht-port 5872] [options]`,
        `${cmd('<command>')} [--data <folder>]`,
      ].map((u) => u.trim()),
      about: [
        'A server is in a workspace as itself, not as anyone’s computer: always on, it keeps everyone’s work and passes it on while people are apart. It reads everything in the workspaces it holds and changes nothing. A workspace’s owner adds one (People › Add a server…), or pairs it once to have it take their new workspaces.',
        `Run with no command, it starts and runs until stopped. It says what it is (its key, its folder, its ports), opens the workspaces it holds a few at a time, saying each, and from then on says each member device that connects and goes, the work it brings in, and once an hour how it stands. Ctrl+C (or the service stopping it) saves everything first.`,
        `Members reach it on 5872: TCP for their connections, UDP for its DHT node. Open both in its firewall. With --public-address, members are told where it is, so devices on networks that block UDP reach it too. Its own API (--port 4322) stays on this computer: the commands below use it, reading its address and access code from its folder.`,
        `With --web-domain, people in its workspaces sign in from a browser, each to a server device of their own; HTTPS from Let’s Encrypt, certificates of your own, or a proxy in front. Without it, it is headless.`,
        `Its commands ask the one running, or read its folder: join, list, status, remove, key, pair, people, owner, unadmin and new-key (${run} help <command> says how each works).`,
        'Its owner, paired from the app, can set its name, accounts and their mail, what server devices keep, how long a removed workspace is kept, and whether it updates itself (Settings › You › Your servers › Settings…), kept in settings.json in its folder. A flag given here wins over what is set there.',
      ],
      options: [
        {
          heading: 'Its folder and its API',
          flags: [
            DATA,
            ['--port <number>', 'Its API’s port, for its commands (default 4322; 0: any free port).'],
            ['--host <address>', 'Where its API listens (default 127.0.0.1, this computer alone).'],
            ['--token-file <file>', 'Its API’s access code, from a file only you may read (- for standard input). Or set KURAA_TOKEN.'],
            ['--token <code>', 'Its API’s access code (default: a new one each start). Other users of this computer can see it in its list of processes: KURAA_TOKEN or --token-file keep it out of sight.'],
          ],
        },
        {
          heading: 'How members reach it',
          flags: [
            ['--public-address <host[:port]>', 'Where members reach it over TCP: told to them, and put in invite links.'],
            ['--peer-port <number>', 'Take members’ connections over TCP on this port (default 5872; 0: any).'],
            ['--dht-port <number>', 'Its DHT node on this UDP port, for members to start from (default 5872; 0: any).'],
            ['--no-serve-dht', 'Never serve the public DHT.'],
            ['--bootstrap <host:port>', 'A private network’s DHT nodes. Repeatable.'],
            ['--relay <key>', 'Relays to go through. Repeatable.'],
            ['--keep-removed-days <days>', 'How long it keeps a workspace’s copy once its owner takes it out (default 7).'],
            ['--no-look-for-updates', 'Never ask GitHub for a newer release on its own, nor update itself. Its owner can still update it from the app.'],
          ],
        },
        {
          heading: 'Its web side: signing in from a browser',
          flags: [
            ['--web-domain <domain>', 'Turn it on, at this domain (docs.example.org).'],
            ['--acme-email <email>', 'Your address for Let’s Encrypt, which gives its certificates (asking on port 80).'],
            ['--acme-staging', 'Let’s Encrypt’s service for trying it out.'],
            ['--http-port <number>', 'Where Let’s Encrypt asks (default 80).'],
            ['--tls-cert <file>, --tls-key <file>', 'Certificates of your own instead (read again when they change).'],
            ['--behind-proxy', 'Plain HTTP on 127.0.0.1:4323, behind a proxy that does HTTPS.'],
            ['--trust-proxy <address or range>', 'A proxy on another computer, whose word for the browser’s address it takes. Repeatable.'],
            ['--web-port <number>, --web-host <address>', 'Where it listens (default 443 on every address; behind a proxy 4323 on 127.0.0.1).'],
            ['--web-origin <https://…>', 'Where its pages are, if not https://<web-domain>.'],
            ['--name <name>', 'What it is called to people (default: the domain).'],
            ['--source <https://…>', 'If you changed Kuraa’s code: where your source is. Its pages link there in place of Kuraa’s repository, as the AGPL asks.'],
            ['--static <folder>', 'The web client (default: the one it came with).'],
            ['--device-memory <MB>', 'The memory each person’s server device, a process of its own, may take for its work (default: a quarter of the computer’s, between 512 and 2048).'],
            ['--push-key <file.p8>, --push-key-id <id>, --push-team <team>', `The wake relay, for whoever holds the app’s push key: phones woken by the devices they sync with. All three together: its component’s options (server-push), which they win over; ${by('components server-push')} sets them too, kept.`],
            ['--push-topic <topic>', 'The app’s push topic (default org.kuraa.ios).'],
            ['--accounts', 'Keep accounts: people may keep their identity here, in this server’s control, and sign in with a passkey made on its page (an email address proved by a passcode makes or replaces one). Takes --smtp and --mail-from.'],
            ['--smtp-file <file>', 'The mail server’s address, password and all, from a file only you may read (- for standard input). Or set KURAA_SMTP.'],
            ['--smtp <smtp://user:password@host:587>', 'The mail server accounts’ passcodes are sent by. Other users of this computer can see it, password and all, in its list of processes: KURAA_SMTP or --smtp-file keep it out of sight.'],
            ['--mail-from <address>', 'What accounts’ mail comes from (kuraa@example.org).'],
            ['--account-domains <example.org,…>', 'Accounts only for addresses at these domains. Repeatable.'],
            ['--accounts-by-invitation', 'Accounts only for those its owner invites, from the app (Your servers › the server › Add a person…).'],
            ['--accounts-key-file <file>', 'Where the key the accounts’ identity keys are sealed with is kept, apart from the data folder (default: ~/.config/kuraa-server/, made with the first account). Without it, the accounts open nowhere: back it up apart from the data.'],
            ['--accounts-recovery-key-file <file>', 'The server’s recovery key for its accounts (or KURAA_ACCOUNTS_RECOVERY_KEY, hex), outside the data folder and what backs it up; made by `accounts new-recovery-key <file>`. With it, a passcode mailed to an account’s address restores everything, and a passkey needs no PRF: the server, whoever runs it and whoever reads that mail can open an account’s key then, a copy of the disk or a backup alone cannot. Without it, a passkey added by mail only signs in.'],
            ['--accounts-keep-workspaces', 'Each person with an account here has the workspaces they own kept here too, as its owner’s and admins’ are: their app hands it each one.'],
          ],
        },
        {
          heading: 'Running code and rendering for members',
          flags: [
            ['--engine r', 'Run code for the members’ devices, sandboxed (with --env podman).'],
            ['--env <name>', 'Where code runs (podman).'],
            ['--run-for members|own', 'For every member (default), or none of them.'],
            ['--max-run <minutes>', 'The longest a run may take (default 60; 0: no limit).'],
            ['--option <component>.<option>=<value>', 'An option of what runs code: engine-r.images=<image>, env-podman.podman=<path>. Repeatable.'],
            ['--podman <path>', 'The Podman program to use (the same as --option env-podman.podman=<path>).'],
            ['--render-for members', 'Render for the members’ devices what needs no code run.'],
          ],
        },
        {
          heading: 'Updating (a release, installed)',
          flags: [['--auto-update', 'Take each release as it comes out, restarting into it, saving everything first.']],
        },
      ],
      examples: [
        [by('--public-address kuraa.example.org'), 'A server members reach at kuraa.example.org (TCP and UDP 5872 open)'],
        [by('--public-address kuraa.example.org --web-domain kuraa.example.org --acme-email you@example.org'), 'The same, with people signing in from a browser, HTTPS from Let’s Encrypt'],
        [by('--web-domain kuraa.example.org --behind-proxy'), 'Behind a proxy that does HTTPS (Caddy: reverse_proxy 127.0.0.1:4323)'],
      ],
      see: [cmd('join'), cmd('pair'), cmd('status')],
    },
    {
      command: cmd('join'),
      group: 'Server',
      summary: 'Bring a workspace onto the running server, by an invite link for a server',
      usage: [`${cmd('join')} <invite link | -> [--data <folder>]`],
      about: [
        'The workspace’s owner makes the link (Workspace settings › People › Add a server…). The server must be running: this asks it to join, and says each step as it goes (looking for a device of the workspace, being let in, copying, opening), however long the copy takes.',
        'Put the link in quotes. Give - to read it from standard input instead, so it is not on the command line, where others on this computer could see it.',
      ],
      options: [{ flags: [DATA] }],
      examples: [
        [by("join 'kuraa-invite:…'"), 'Hold the workspace this link is for'],
        [`pbpaste | ${by('join -')}`, 'The same, the link from the clipboard'],
      ],
      see: [cmd('list'), cmd('pair')],
    },
    {
      command: cmd('list'),
      group: 'Server',
      summary: 'The workspaces it holds, and whether each has taken it in',
      usage: [`${cmd('list')} [--data <folder>]`],
      about: ['Each workspace’s id and name, and how it stands: in, not taken in yet, opening, taken out or blocked by its owner, or not open (saying why).'],
      options: [{ flags: [DATA] }],
      see: [cmd('status')],
    },
    {
      command: cmd('status'),
      group: 'Server',
      summary: 'How it stands: its release, since when, how it updates, each workspace’s members, work and size',
      usage: [`${cmd('status')} [--data <folder>]`],
      about: ['Its release and process, since when it runs, whether it updates itself, its key and git; then for each workspace, its members’ devices online of those it knows, when work last came in from one, and the room its copy takes.'],
      options: [{ flags: [DATA] }],
      see: [cmd('list')],
    },
    {
      command: cmd('remove'),
      group: 'Server',
      summary: 'Let go of a workspace: its copy here taken away',
      usage: [`${cmd('remove')} <id> [--data <folder>]`],
      about: [`The id as ${by('list')} says it. The server stays in the workspace until its owner takes it out (Workspace settings › People › the server › Remove from workspace…).`],
      options: [{ flags: [DATA] }],
      see: [cmd('list')],
    },
    {
      command: cmd('key'),
      group: 'Server',
      summary: 'Its key: what workspaces know it by',
      usage: [`${cmd('key')} [--data <folder>]`],
      about: ['One key for all its workspaces. It is made when the server first starts.'],
      options: [{ flags: [DATA] }],
      see: [cmd('new-key')],
    },
    {
      command: cmd('reports'),
      group: 'Server',
      summary: 'Reports of what went wrong, sent by people’s devices',
      usage: [`${cmd('reports')} [--data <folder>]`, `${cmd('reports')} on | off`, `${cmd('reports')} <id>`, `${cmd('reports')} remove <id>`, `${cmd('reports')} new-key <file>`, `${cmd('reports')} key <key> | -`, `${cmd('reports')} sealed [<id>]`, `${cmd('reports')} open <file> [<id>]`],
      about: [
        'With on, its web side takes reports: people’s devices send them, encrypted to a key made here, when they choose Send a report… or each day where they turned that on (Settings › You › Error logging, with this server’s address). Off takes no more; those kept still open. Its owner can do the same in the app (the server’s settings, Collect error logs and crash reports from users).',
        'With nothing, it lists those kept, each for 30 days; with an id, it writes that one out: what its person said, the page’s console and the device’s logs.',
        'The key is kept in the data folder, beside the reports, unless you give one of your own: whoever reads the folder then reads them.',
        'To have them open on your computer alone, make a key there with new-key, which writes it to a file and says its public half; give that half to the server with key. From then on, sealed (on the server) gives the reports as they are kept, and open (on your computer, given them on its standard input) lists them, or with an id writes one out.',
      ],
      options: [{ flags: [DATA] }],
    },
    {
      command: cmd('components'),
      group: 'Server',
      summary: 'Its own components: on or off, and their options',
      usage: [`${cmd('components')} [--data <folder>]`, `${cmd('components')} <id> on | off | default`, `${cmd('components')} <id> <option>=<value>… | <option>=`],
      about: [
        'With nothing, it lists the server’s own components (the wake relay, the reports inbox, those given it), whether each is on, and its options: what each is, as set, or its default. Then what runs code (R, Podman), with its options.',
        'With an id and on or off, that component is turned on or off as the server next starts (default: as it comes). With <option>=<value>, its option is set (<option>= unsets it); a part reads its options as it works, so some are in effect at once, the rest as the server next starts. A secret is never typed here: its option is the path of a file holding it.',
        `For what runs code, only options are set here, in effect as the server next starts: ${cmd('components')} engine-r images=docker.io/rocker/r-ver:4.4.2 names a base image workspaces may use, besides the default (several, with commas between).`,
        'Options given on the server’s command line (the wake relay’s --push-key …, --option) win over those set here.',
      ],
      options: [{ flags: [DATA] }],
    },
    {
      command: cmd('pair'),
      group: 'Server',
      summary: 'Pair it with a person, by four words typed in the app',
      usage: [`${cmd('pair')} [--owner] [--data <folder>]`],
      about: [
        'Shows four words, for ten minutes and three tries, to type in the app under Settings › You › Your servers › Pair a server…. Whoever types them becomes its owner if it has none, else an admin; they can then hand it workspaces from any computer of theirs, and it takes their new workspaces by itself.',
        'It announces the words on the network first (a minute at most): with no network, or UDP blocked, it shows none and says why. It says when the words are typed, and paired once the app has claimed its role. A server no one paired is run from its command line alone.',
      ],
      options: [{ flags: [['--owner', 'Words making whoever types them the owner (the owner before stays an admin).'], DATA] }],
      see: [cmd('people'), cmd('join')],
    },
    {
      command: cmd('accounts'),
      group: 'Server',
      summary: 'The accounts it keeps, and the identities in its control',
      usage: [`${cmd('accounts')} [--data <folder>]`],
      about: ['Each by its email address, its person’s name, the first characters of their identity’s id, how many devices it vouched for and passkeys it keeps, and since when. Never a key or a passkey. Kept only where it runs with --accounts.'],
      options: [{ flags: [DATA] }],
      see: [cmd('people')],
    },
    {
      command: cmd('people'),
      group: 'Server',
      summary: 'Its owner and admins, by identity',
      usage: [`${cmd('people')} [--data <folder>]`],
      about: [`Each by id and name, with their role. No one paired: it is run from here alone (${by('pair')} makes words for its owner).`],
      options: [{ flags: [DATA] }],
      see: [cmd('pair'), cmd('owner'), cmd('unadmin')],
    },
    {
      command: cmd('owner'),
      group: 'Server',
      summary: 'Make an admin the owner (the owner before stays an admin)',
      usage: [`${cmd('owner')} <id> [--data <folder>]`],
      about: [`Their identity’s id, or its first 8 characters or more, as ${by('people')} says it.`],
      options: [{ flags: [DATA] }],
      see: [cmd('people')],
    },
    {
      command: cmd('unadmin'),
      group: 'Server',
      summary: 'Take an admin, or the owner, off',
      usage: [`${cmd('unadmin')} <id> [--data <folder>]`],
      about: [`Their identity’s id, or its first 8 characters or more, as ${by('people')} says it. What their devices could do ends at once.`],
      options: [{ flags: [DATA] }],
      see: [cmd('people')],
    },
    {
      command: cmd('new-key'),
      group: 'Server',
      summary: 'Give up its key and start afresh with a new one, in two steps',
      usage: [`${cmd('new-key')} [--force] [--data <folder>]`],
      about: [
        'First, run it while the server runs: it blocks its own key in every workspace it holds, so no owner need. Then stop the server and run it again: it puts the old key aside and deletes every workspace’s copy. The server makes a new key when it starts, and each owner invites it again (its owner and admins pair it again).',
        'Run once stopped without the first step, it refuses, unless --force: then each owner must block the old key themselves.',
      ],
      options: [{ flags: [['--force', 'Start afresh though the key was not given up first.'], DATA] }],
      see: [cmd('key')],
    },
  ];
}

/** A release's own commands (release.ts), for `program` (`kuraa`). */
export function releaseTopics(program = 'kuraa'): HelpTopic[] {
  return [
    {
      command: 'install',
      group: 'Installing',
      summary: 'Put this release in a folder of its own, from which it updates itself, with a service if asked',
      usage: ['install [--to ~/.kuraa/server] [--service [--no-auto-update]] [-- <flags for the service to run it with>]'],
      about: [
        'Copies this release into a folder of its own (~/.kuraa/server unless --to says otherwise), from which it updates itself, and gives it its command, kuraa there. Installed in ~/.kuraa/server on Linux or macOS, it links ~/.local/bin/kuraa to it (unless something of that name is there), so a shell with that folder on its PATH runs it as kuraa; elsewhere it says how. With --service, also writes a service that runs it (systemd on Linux, launchd on macOS), with --auto-update and the flags after --, restarting it when it stops, and with an access code of its own. It says what to run to start the service.',
        'The flags after -- are the host’s, or for a server, server and the server’s. One service per computer: installing one replaces the one there.',
      ],
      options: [{
        flags: [
          ['--to <folder>', 'Where to install it (default ~/.kuraa/server).'],
          ['--service', 'Also write a service that runs it.'],
          ['--no-auto-update', 'The service does not update itself (update does), for one kept on a version.'],
        ],
      }],
      examples: [
        [`node kuraa-host.mjs install --service -- --workspaces ~/kuraa`, 'A host serving ~/kuraa, as a service'],
        [`node kuraa-host.mjs install --service -- server --public-address kuraa.example.org`, 'A server, as a service'],
      ],
      see: ['update', 'server'],
    },
    {
      command: 'update',
      group: 'Installing',
      summary: 'Put the latest release in place, for the next start',
      usage: ['update'],
      about: [`For a copy installed with ${program} install. It takes a release only if it is signed with the release key, and says if it changes how devices sync, so that devices on older versions will not sync with it until they update. Restart it to use it.`],
      see: ['install'],
    },
    {
      command: 'version',
      aliases: ['--version', '-v'],
      group: 'Installing',
      summary: 'Which release this is',
      usage: ['--version'],
      about: ['Prints the release’s version.'],
    },
  ];
}
