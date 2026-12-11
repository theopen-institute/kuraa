// Links to Kuraa from other apps (0391, step 2): read, and done, asking first where they change something.
import { describe, expect, it, vi } from 'vitest';
import type { BoundCommand } from '../src/commands.js';
import { commandFor, followLink, linkTo, newPath, parseLink, workspaceFor, type LinksContext } from '../src/appLinks.js';

const command = (feature: string, id: string, label: string) => ({ feature, id, label, about: 'workspace', group: '', help: false }) as BoundCommand;

describe('links to Kuraa (0391)', () => {
  it('reads each action, both ways of writing it, and nothing else', () => {
    expect(parseLink('kuraa://open?workspace=Notes&path=%2FBook%2FCh%201.md')).toEqual({ action: 'open', workspace: 'Notes', path: 'Book/Ch 1.md' });
    expect(parseLink('kuraa:open')).toEqual({ action: 'open' });
    expect(parseLink('KUARA://open')).toBeNull();
    expect(parseLink('kuraa://new?folder=/Inbox/&title=Idea&text=Hello')).toEqual({ action: 'new', folder: 'Inbox', title: 'Idea', text: 'Hello' });
    expect(parseLink('kuraa://add?path=Inbox.md&text=Milk')).toEqual({ action: 'add', path: 'Inbox.md', text: 'Milk' });
    expect(parseLink('kuraa://add?path=Inbox.md')).toBeNull();
    expect(parseLink('kuraa://command?id=words:goal&workspace=w1')).toEqual({ action: 'command', workspace: 'w1', id: 'words:goal' });
    expect(parseLink('kuraa://delete?path=a.md')).toBeNull();
    expect(parseLink('https://kuraa.org/open')).toBeNull();
    expect(parseLink('not a link')).toBeNull();
  });

  it('finds the workspace by id, then by name, else the one open; a document a path free of others', () => {
    const list = [{ id: 'w1', name: 'Notes' }, { id: 'w2', name: 'Book' }];
    expect(workspaceFor('w2', list, 'w1')).toBe('w2');
    expect(workspaceFor('book', list, 'w1')).toBe('w2');
    expect(workspaceFor(undefined, list, 'w1')).toBe('w1');
    expect(workspaceFor('Elsewhere', list, 'w1')).toBeNull();
    expect(newPath('Inbox', 'Idea', ['Inbox/idea.md', 'Inbox/idea-2.md'])).toBe('Inbox/idea-3.md');
    expect(newPath(undefined, ' a/b: c ', [])).toBe('a-b-c.md');
    expect(newPath(undefined, '', [])).toBe('untitled.md');
  });

  it('names a new document by the kernel’s rules, as New file does, in a folder inside the workspace (0613 L18)', () => {
    // Never a name Windows reserves; taken whatever its case; a slug of the title.
    expect(newPath(undefined, 'CON', [])).toBe('con-doc.md');
    expect(newPath(undefined, 'Idea', ['IDEA.md'])).toBe('idea-2.md');
    expect(newPath(undefined, 'Tidal energy: a study', [])).toBe('tidal-energy-a-study.md');
    // The folder stays inside the workspace; spelled as the one there is, case aside; its names made safe.
    expect(newPath('../../etc', 'x', [])).toBe('etc/x.md');
    expect(newPath('Inbox/./../Ideas', 'x', [])).toBe('Inbox/Ideas/x.md');
    expect(newPath('inbox', 'x', ['Inbox/a.md'])).toBe('Inbox/x.md');
    expect(newPath('inbox/drafts', 'x', ['Inbox/Drafts/a.md'])).toBe('Inbox/Drafts/x.md');
    expect(newPath('CON/a:b', 'x', [])).toBe('CON folder/a b/x.md');
  });

  it('reads Settings at a place (0502), and a document by its id; never a code or words', () => {
    expect(parseLink('kuraa://settings')).toEqual({ action: 'settings', place: { section: 'you' } });
    expect(parseLink('kuraa://settings?section=you&open=add-device')).toEqual({ action: 'settings', place: { section: 'you', open: 'add-device' } });
    expect(parseLink('kuraa://settings?section=you&open=sign-in&person=p1')).toEqual({ action: 'settings', place: { section: 'you', open: 'sign-in' }, person: 'p1' });
    // A server's address kept as its origin, on http(s) alone; anything else given with it (a code) is not read.
    expect(parseLink('kuraa://settings?open=add-browser&server=https%3A%2F%2Fwrite.example.org%2Fauth%3Fx%3D1&code=maple+guitar')).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'add-browser', server: 'https://write.example.org' },
    });
    expect(parseLink('kuraa://settings?open=add-browser&server=javascript%3Aalert(1)')).toEqual({ action: 'settings', place: { section: 'you', open: 'add-browser' } });
    expect(parseLink('kuraa://settings?open=add-device&server=https%3A%2F%2Fa.org')).toEqual({ action: 'settings', place: { section: 'you', open: 'add-device' } });
    // A server's mail fills in a sign-in (0639): the address, an invitation or a passcode; nothing that signs in.
    const inv = 'AbCdEfGhIjKlMnOpQrStUv';
    expect(parseLink(`kuraa://settings?section=you&open=sign-in&server=https%3A%2F%2Fw.org&email=Ann%40W.org&name=Ann&invite=${inv}`)).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'sign-in', server: 'https://w.org', account: { email: 'ann@w.org', name: 'Ann', invite: inv } },
    });
    expect(parseLink(`kuraa://settings?open=sign-in&server=https%3A%2F%2Fw.org&email=a%40w.org&id=${inv}&passcode=1234-5678&for=reset`)).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'sign-in', server: 'https://w.org', account: { email: 'a@w.org', passcode: { id: inv, code: '12345678', reset: true } } },
    });
    // A token not as the server makes it, or a code not of eight digits, left out; no address, nothing filled in.
    expect(parseLink('kuraa://settings?open=sign-in&server=https%3A%2F%2Fw.org&email=a%40w.org&invite=short')).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'sign-in', server: 'https://w.org', account: { email: 'a@w.org' } },
    });
    expect(parseLink(`kuraa://settings?open=sign-in&server=https%3A%2F%2Fw.org&email=a%40w.org&id=${inv}&passcode=123`)).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'sign-in', server: 'https://w.org', account: { email: 'a@w.org' } },
    });
    expect(parseLink(`kuraa://settings?open=sign-in&server=https%3A%2F%2Fw.org&email=nope&invite=${inv}`)).toEqual({
      action: 'settings',
      place: { section: 'you', open: 'sign-in', server: 'https://w.org' },
    });
    // Without a server, or for another part of You, an account given is not read.
    expect(parseLink(`kuraa://settings?open=sign-in&email=a%40w.org&invite=${inv}`)).toEqual({ action: 'settings', place: { section: 'you', open: 'sign-in' } });
    expect(parseLink('kuraa://settings?section=components&kind=features&id=words')).toEqual({ action: 'settings', place: { section: 'components', kind: 'features', id: 'words' } });
    expect(parseLink('kuraa://settings?section=host')).toEqual({ action: 'settings', place: { section: 'host' } });
    expect(parseLink('kuraa://settings?section=elsewhere')).toBeNull();
    expect(parseLink('kuraa://settings?open=pair')).toBeNull();
    expect(parseLink('kuraa://settings?section=components&kind=nothing')).toBeNull();
    expect(parseLink('kuraa://open?workspace=Notes&doc=k7f3q2%23the-harbour&path=a.md')).toEqual({ action: 'open', workspace: 'Notes', doc: 'k7f3q2#the-harbour' });
    expect(parseLink('kuraa://open?doc=doc:k7f3q2')).toEqual({ action: 'open', doc: 'k7f3q2' });
  });

  it('makes a link to a document: its workspace by name, by its id where it has one, else its path', () => {
    expect(linkTo({ workspace: 'My Book', path: 'Part 1/Ch 1.md', doc: 'k7f3q2' })).toBe('kuraa://open?workspace=My%20Book&doc=k7f3q2');
    expect(linkTo({ workspace: 'My Book', path: 'Part 1/Ch+1.md' })).toBe('kuraa://open?workspace=My%20Book&path=Part%201%2FCh%2B1.md');
    expect(parseLink(linkTo({ workspace: 'My Book', path: 'Part 1/Ch+1.md' }))).toEqual({ action: 'open', workspace: 'My Book', path: 'Part 1/Ch+1.md' });
  });

  it("names a component's command by feature and id, its id, or its label", () => {
    const cs = [command('words', 'goal', 'Set a goal'), command('outline', 'toggle', 'Outline')];
    expect(commandFor('words:goal', cs)?.label).toBe('Set a goal');
    expect(commandFor('toggle', cs)?.feature).toBe('outline');
    expect(commandFor('set a goal', cs)?.id).toBe('goal');
    expect(commandFor('nothing', cs)).toBeNull();
  });

  function context(o: { allow?: boolean; files?: string[]; extension?: string } = {}) {
    const files = new Set(o.files ?? []);
    const ctx = {
      workspaces: () => [{ id: 'w1', name: 'Notes' }],
      current: () => 'w1',
      openIn: vi.fn(async (_ws: string, _path?: string) => true),
      exists: (p: string) => files.has(p),
      paths: () => [...files],
      openDocument: vi.fn((id: string) => id === 'k7f3q2'),
      openSettings: vi.fn(),
      createFile: vi.fn(async (p: string) => void files.add(p)),
      newExtension: () => o.extension ?? '.md',
      appendToFile: vi.fn(async () => undefined),
      commands: () => [command('words', 'goal', 'Set a goal')],
      run: vi.fn(),
      confirm: vi.fn(async () => o.allow ?? true),
      notify: vi.fn(),
    } satisfies LinksContext;
    return ctx;
  }

  it('opens without asking; asks before making, adding or running, and does nothing when told no', async () => {
    const a = context({ files: ['a.md'] });
    await followLink('kuraa://open?path=a.md', a);
    expect(a.confirm).not.toHaveBeenCalled();
    expect(a.openIn).toHaveBeenLastCalledWith('w1', 'a.md');

    const no = context({ allow: false });
    await followLink('kuraa://add?path=Inbox.md&text=Milk', no);
    await followLink('kuraa://new?title=Idea', no);
    await followLink('kuraa://command?id=goal', no);
    expect(no.confirm).toHaveBeenCalledTimes(3);
    expect(no.appendToFile).not.toHaveBeenCalled();
    expect(no.createFile).not.toHaveBeenCalled();
    expect(no.run).not.toHaveBeenCalled();

    const yes = context();
    await followLink('kuraa://add?workspace=notes&path=Inbox.md&text=Milk', yes);
    expect(yes.appendToFile).toHaveBeenCalledWith('Inbox.md', 'Milk');
    await followLink('kuraa://new?title=Idea&text=Hello', yes);
    expect(yes.createFile).toHaveBeenCalledWith('idea.md', 'Hello\n');
    expect(yes.openIn).toHaveBeenLastCalledWith('w1', 'idea.md');
    await followLink('kuraa://command?id=goal', yes);
    expect(yes.run).toHaveBeenCalledWith(expect.objectContaining({ id: 'goal' }));
  });

  it('makes a new document of the kind New file makes', async () => {
    const org = context({ extension: '.org' });
    await followLink('kuraa://new?title=Idea', org);
    expect(org.createFile).toHaveBeenCalledWith('idea.org', '');
    expect(newPath('Inbox', 'Idea', [], '.Rmd')).toBe('Inbox/idea.Rmd');
    // Its title written in as its kind writes one, as New file does: the file's name is the title's slug.
    const titled = { ...context({ files: ['Inbox/a.md'] }), titled: (text: string, title: string) => `# ${title}\n\n${text}` };
    await followLink('kuraa://new?folder=inbox&title=An%20%20idea&text=Hello', titled);
    expect(titled.createFile).toHaveBeenCalledWith('Inbox/an-idea.md', '# An idea\n\nHello\n');
  });

  it('says what it could not follow', async () => {
    const a = context();
    await followLink('kuraa://open?workspace=Elsewhere', a);
    await followLink('kuraa://open?path=gone.md', a);
    await followLink('kuraa://command?id=nothing', a);
    await followLink('kuraa://what', a);
    expect(a.notify.mock.calls.map((c) => c[1])).toEqual(['warn', 'warn', 'warn', 'warn']);
  });

  it('opens one of someone else’s signed in on this device nowhere but theirs, saying whose (0479)', async () => {
    expect(parseLink('kuraa://open?workspace=w1&path=a.md&person=0123456789abcdef')).toEqual({ action: 'open', workspace: 'w1', path: 'a.md', person: '0123456789abcdef' });
    // Grace is signed in beside this window's person, Ada; her workspace w1 has the same id as Ada's.
    const whose = vi.fn(async (o: { workspace?: string; person?: string }) => (o.person === 'first' ? 'mine' : o.person === 'grace' || o.workspace === 'Diary' ? { name: 'Grace' } : o.person ? null : 'mine') as 'mine' | { name: string } | null);
    const a = { ...context({ files: ['a.md'] }), whose };
    await followLink('kuraa://open?workspace=w1&path=a.md&person=grace', a);
    expect(a.openIn).not.toHaveBeenCalled();
    expect(a.notify).toHaveBeenLastCalledWith(expect.stringContaining('Grace’s'), 'warn');
    // Ada's own, said so: opened.
    await followLink('kuraa://open?workspace=w1&path=a.md&person=first', a);
    expect(a.openIn).toHaveBeenLastCalledWith('w1', 'a.md');
    // Someone no longer signed in here: nothing opened in Ada's in its place.
    a.openIn.mockClear();
    await followLink('kuraa://open?workspace=w1&person=fedcba9876543210', a);
    expect(a.openIn).not.toHaveBeenCalled();
    // Saying no one's (Shortcuts): Ada's list first; a workspace only Grace has, said to be hers.
    await followLink('kuraa://add?workspace=Diary&path=a.md&text=x', a);
    expect(a.notify).toHaveBeenLastCalledWith(expect.stringContaining('Grace’s'), 'warn');
    expect(a.appendToFile).not.toHaveBeenCalled();
    await followLink('kuraa://open?workspace=Notes', a);
    expect(a.openIn).toHaveBeenLastCalledWith('w1');
  });

  it('opens Settings without asking, whatever workspace is open or none (0502); a document by its id once its workspace is', async () => {
    const a = { ...context(), current: () => null };
    await followLink('kuraa://settings?section=you&open=add-device', a);
    expect(a.openSettings).toHaveBeenCalledWith({ section: 'you', open: 'add-device' });
    expect(a.confirm).not.toHaveBeenCalled();
    expect(a.notify).not.toHaveBeenCalled();

    const b = context();
    await followLink('kuraa://open?workspace=Notes&doc=k7f3q2', b);
    expect(b.openIn).toHaveBeenCalledWith('w1');
    expect(b.openDocument).toHaveBeenCalledWith('k7f3q2');
    expect(b.notify).not.toHaveBeenCalled();
    await followLink('kuraa://open?doc=gone', b);
    expect(b.notify).toHaveBeenCalledWith(expect.stringContaining('gone'), 'warn');
  });
});
