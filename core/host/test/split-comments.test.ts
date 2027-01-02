// Comments follow a split (docs/decisions/1159-…): yours go with the text taken to the new document, from your own
// device, while the document split is open or not; and come back where the text does.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annotationsFeature, readPage, selectorsFor, writePage, type Item } from '@kuraa-writer/annotations';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { standardManifests } from '@kuraa-writer/own-components';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { subdocumentsFeature } from '@kuraa-writer/subdocuments';
import { createPerson } from '../src/peers/person.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const BO = 'b'.repeat(64);
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

const KEPT = '---\ntitle: Arrival\n---\n\nWe came by night.\n';
const TAKEN = 'The tide was out at the harbour.\n\nNobody met us.\n';
const WHOLE = `${KEPT}\n${TAKEN}`;

describe('comments on a document split', () => {
  let dir: string;
  let running: RunningHost;
  let me = '';
  let client: HeadlessClient | null = null;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  const comment = (n: number, person: string, text: string, quote: string): Item => {
    const at = text.indexOf(quote);
    return { id: id(n), type: 'Annotation', motivation: 'commenting', creator: { id: `urn:kuraa:${person}` }, created: '2027-01-01T10:00:00Z', modified: '2027-01-01T10:00:00Z', body: [{ type: 'TextualBody', value: `On ${quote}`, format: 'text/markdown' }], target: { source: '../arrival.md', selector: selectorsFor(text, at, at + quote.length) } } as unknown as Item;
  };
  const id = (n: number) => `urn:uuid:00000000-0000-4000-8000-00000000000${n}`;
  const on = (doc: string, person = me) => {
    const p = join(dir, `${doc}.annotations/@${person}.jsonld`);
    return existsSync(p) ? readPage(readFileSync(p, 'utf8')).map((i) => String(i.id)).sort() : [];
  };
  const split = async () => {
    const r = await api('/api/features/subdocuments/split', { method: 'POST', headers: { [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) }, body: JSON.stringify({ path: 'arrival.md', title: 'Harbour', text: `---\ntitle: Harbour\n---\n\n${TAKEN}` }) });
    expect(r.status).toBe(200);
  };

  beforeAll(async () => {
    process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-split-person-')), 'person.json');
    me = (await createPerson('Ana Lima')).id;
  });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-split-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'arrival.md'), WHOLE);
    mkdirSync(join(dir, 'arrival.md.annotations'));
    // Yours on what stays and on what goes, and your reply to Bo's on what goes, which is Bo's own to move.
    const reply = { ...comment(4, me, WHOLE, 'night'), motivation: 'replying', target: id(3) } as Item;
    writeFileSync(join(dir, `arrival.md.annotations/@${me}.jsonld`), writePage([comment(1, me, WHOLE, 'by night'), comment(2, me, WHOLE, 'the harbour'), reply], me)!);
    writeFileSync(join(dir, `arrival.md.annotations/@${BO}.jsonld`), writePage([comment(3, BO, WHOLE, 'Nobody met us')], BO)!);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [annotationsFeature, subdocumentsFeature] });
    expect((await api('/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on: true, by: ANA }) })).status).toBe(200);
  });

  afterEach(async () => {
    client?.destroy();
    client = null;
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('go with the text taken, yours alone, while it is open; and back where it is put back', async () => {
    const { room } = (await (await api('/api/rooms?path=arrival.md')).json()) as { room: string };
    client = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ANA, schema: pandocMarkdown.schema });
    await client.ready;
    await split();
    expect(on('arrival.md')).toEqual([id(1), id(2), id(4)]);
    client.write(pandocMarkdown.parse(KEPT).doc);
    await expect.poll(() => on('harbour.md'), { timeout: 15_000 }).toEqual([id(2), id(4)]);
    await expect.poll(() => on('arrival.md'), { timeout: 15_000 }).toEqual([id(1)]);
    expect(Object.keys(client.feature('annotations', me).entries())).toEqual([id(1)]);
    expect(on('arrival.md', BO)).toEqual([id(3)]);

    client.write(pandocMarkdown.parse(WHOLE).doc);
    await expect.poll(() => on('arrival.md'), { timeout: 15_000 }).toEqual([id(1), id(2), id(4)]);
    await expect.poll(() => git(dir, 'status', '--porcelain'), { timeout: 15_000 }).toBe('');
  });
});
