// `kuraa components` (1147): the components added to this computer's host, from its command line, for one with no page
// open on it: listed, added (0925: a git repository's branch, a folder, a zip file), looked at for newer versions,
// updated, taken out. What is done is what Settings › Components does (hub-components.ts), in the same Components folder,
// whether the host runs or not: a host running goes on as it is, and what was done is in use as it next starts.
//
// Each component named is loaded here to be checked, as the host loads it.
import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseOrExplain, type HelpTopic } from './cli-help.js';
import { withComponents, type ComponentInfo, type ComponentOptions } from './component-packages.js';
import { readSource } from './component-sources.js';
import { HubComponents } from './hub-components.js';
import { absent } from './base/files.js';
import { serialQueue } from './base/serial.js';
import { backupSignIn } from './shared-credentials.js';
import type { SettingsView } from './settings.js';

const USAGE = 'components [add <address, folder or zip file> | check | update [<id> [<zip file>]] [--branch <branch or version>] | remove <id>]';

/** Run `kuraa components …` (`argv` after the word): what it says goes to `say`. An error says why it was not done. */
export async function componentsCommand(argv: string[], o: {
  program: string;
  topics: HelpTopic[];
  /** The host's settings file where none is named; the Components folder is beside it. */
  settingsFile: string;
  /** What the host brings itself: a component taking an id of its is refused. */
  hosts: ComponentOptions;
  /** Whose kept sign-ins a private repository is asked with: their identity's file. */
  person: string;
  say(line: string): void;
}): Promise<void> {
  const { values, positionals } = parseOrExplain({
    args: argv,
    allowPositionals: true,
    options: { settings: { type: 'string' }, branch: { type: 'string' }, folder: { type: 'string' } },
  }, { program: o.program, command: 'components', topics: o.topics, say: o.say });
  const [what, first, second, ...more] = positionals;
  const usage = () => new Error(`Usage: ${o.program} ${USAGE}`);
  if (more.length) throw usage();

  const dir = join(dirname(resolve(values.settings ?? o.settingsFile)), 'components');
  const options = { hosts: await withComponents(o.hosts, { folder: dir }), componentsDir: dir };
  const added = () => (options.hosts.components ?? []).filter((c) => c.from === 'folder' && !c.removed);
  const components = new HubComponents({
    o: options,
    serial: serialQueue(),
    mayOwn: () => undefined,
    runsHere: () => false,
    // Nothing looked for but what is asked.
    looks: () => false,
    budget: { budget: () => ({ battery: 'spend', data: 'spend', online: true }), onBudget: () => () => undefined },
    signIn: (url) => backupSignIn(o.person, null, url),
    // No workspace is open here, nor a page that shows what is done.
    reconfigure: async () => undefined,
    settingsView: async () => ({}) as SettingsView,
    log: () => undefined,
  });
  const next = 'In use when the host next starts.';
  const line = (c: ComponentInfo) => {
    const s = c.source;
    const from = s?.kind === 'git' ? `${s.url} (${s.tag ?? s.branch})` : s?.kind === 'zip' ? s.name : s?.path;
    return [
      `${c.id ?? basename(c.path)}  ${c.version ?? '?'}  ${c.label}${from ? `, from ${from}` : ''}`,
      ...(c.problem ? [`  not in use: ${c.problem}`] : []),
      ...(c.updated !== undefined ? [`  version ${c.updated || '?'} is in use when the host next starts`] : []),
      ...(c.update ? ['version' in c.update ? `  version ${c.update.version || '?'} is available: ${o.program} components update ${c.id}` : `  no newer version to take: ${c.update.problem}`] : []),
    ];
  };
  const list = async () => {
    const all = await components.shown(added());
    for (const c of all) for (const l of line(c)) o.say(l);
    return all;
  };
  const isFile = async (path: string) => !!(await stat(path).catch((e) => absent(e, null)))?.isFile();
  const zip = async (path: string) => ({ zip: { name: basename(path), data: (await readFile(path)).toString('base64') } });

  switch (what) {
    case undefined:
      if (!(await list()).length) o.say(`No components added in ${dir}`);
      return;
    case 'add': {
      if (!first || second) throw usage();
      const path = resolve(first);
      // An address, unless it is a folder or a file here.
      const here = !/^[a-z][a-z0-9+.-]*:\/\//i.test(first) && !!(await stat(path).catch((e) => absent(e, null)));
      if (here && (values.branch ?? values.folder) !== undefined) throw new Error('--branch and --folder are for a git repository');
      const before = new Set(added().map((c) => c.id));
      await components.addComponent(!here ? { git: { url: first, branch: values.branch, folder: values.folder } } : (await isFile(path)) ? await zip(path) : { path });
      const c = added().find((x) => !before.has(x.id));
      o.say(`Added ${c?.label ?? first} (${c?.id}) ${c?.version ?? ''}`.trimEnd());
      o.say(next);
      return;
    }
    case 'check':
      if (first) throw usage();
      await components.checkAdded();
      if (!(await list()).length) o.say(`No components added in ${dir}`);
      return;
    case 'update': {
      if (first && second) {
        if (values.branch !== undefined) throw new Error('--branch is for a git repository');
        await components.addComponent({ ...(await zip(resolve(second))), replace: first });
        o.say(`Updated ${first}`);
        o.say(next);
        return;
      }
      // A branch or a version named: that one's from now on (1155).
      if (values.branch !== undefined) {
        if (!first) throw usage();
        const s = await readSource(dir, first);
        await components.updateComponent(first, s?.kind === 'git' && values.branch === s.branch ? null : values.branch);
        o.say(`${first} is taken from ${values.branch} from now on`);
        o.say(next);
        return;
      }
      if (!first) await components.checkAdded();
      // With none named, every one a newer version of which was found.
      const these = first ? [first] : (await components.shown(added())).flatMap((c) => (c.id && c.update && 'version' in c.update ? [c.id] : []));
      for (const id of these) {
        await components.updateComponent(id);
        o.say(`Updated ${id}`);
      }
      o.say(these.length ? next : 'Nothing newer.');
      return;
    }
    case 'remove':
      if (!first || second) throw usage();
      await components.removeComponent(first);
      o.say(`Removed ${first}`);
      o.say('A host running keeps it until it next starts.');
      return;
    default:
      throw usage();
  }
}
