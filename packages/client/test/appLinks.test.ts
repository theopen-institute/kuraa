// Links to Kuraa from other apps (0391, step 2): read, and done, asking first where they change something.
import { describe, expect, it, vi } from 'vitest';
import type { BoundCommand } from '../src/commands.js';
import { commandFor, followLink, newPath, parseLink, workspaceFor, type LinksContext } from '../src/appLinks.js';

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
    const taken = new Set(['Inbox/Idea.md', 'Inbox/Idea 2.md']);
    expect(newPath('Inbox', 'Idea', (p) => taken.has(p))).toBe('Inbox/Idea 3.md');
    expect(newPath(undefined, ' a/b: c ', () => false)).toBe('a b c.md');
    expect(newPath(undefined, '', () => false)).toBe('Untitled.md');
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
    expect(yes.createFile).toHaveBeenCalledWith('Idea.md', 'Hello\n');
    expect(yes.openIn).toHaveBeenLastCalledWith('w1', 'Idea.md');
    await followLink('kuraa://command?id=goal', yes);
    expect(yes.run).toHaveBeenCalledWith(expect.objectContaining({ id: 'goal' }));
  });

  it('makes a new document of the kind New file makes', async () => {
    const org = context({ extension: '.org' });
    await followLink('kuraa://new?title=Idea', org);
    expect(org.createFile).toHaveBeenCalledWith('Idea.org', '');
    expect(newPath('Inbox', 'Idea', () => false, '.Rmd')).toBe('Inbox/Idea.Rmd');
  });

  it('says what it could not follow', async () => {
    const a = context();
    await followLink('kuraa://open?workspace=Elsewhere', a);
    await followLink('kuraa://open?path=gone.md', a);
    await followLink('kuraa://command?id=nothing', a);
    await followLink('kuraa://what', a);
    expect(a.notify.mock.calls.map((c) => c[1])).toEqual(['warn', 'warn', 'warn', 'warn']);
  });
});
