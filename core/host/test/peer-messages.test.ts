// What another device says on a link, checked once for its shape as it arrives (0613 2D): each kind of message, and
// each of a room's, taken as sent by a device of this release, and dropped where a field is not of its shape.
import { describe, expect, it } from 'vitest';
import { checkMessage, STATE_VECTOR_MOST } from '../src/peers/messages.js';

const KEY = 'ab'.repeat(32);
const COMMIT = 'c0'.repeat(20);
const SIG = 'ef'.repeat(64);
const bytes = new Uint8Array([1, 2, 3]);
const room = (op: string, more: Record<string, unknown>) => ({ type: 'room', op, key: `main\0notes.md\0pandoc@1`, ...more });

/** Each kind: a message of its shape, as this release sends it, and what makes one not so. */
const kinds: [string, Record<string, unknown>, Record<string, unknown>][] = [
  ['hello', { type: 'hello', workspace: 'w', forkedFrom: null, merges: '', digest: '', protocol: 18, minProtocol: 15, rooms: 2, heads: { main: COMMIT }, offers: [{ work: 'a kind not known yet' }], wake: 'any' }, { digest: 5 }],
  ['hello (protocol)', { type: 'hello', workspace: 'w', merges: '', digest: '' }, { protocol: 1.5 }],
  ['welcome', { type: 'welcome', name: 'Ada', members: [{ key: KEY, name: 'Ada' }], branch: 'main', records: [], secret: 'aa'.repeat(32), parts: 2 }, { members: [{ key: 'not a key', name: 'Ada' }] }],
  ['welcome (secret)', { type: 'welcome', name: 'Ada', members: [], branch: 'main', records: [] }, { secret: 'not hex' }],
  ['refs', { type: 'refs', heads: { main: COMMIT }, data: {}, spaces: {} }, { heads: { main: 5 } }],
  ['records', { type: 'records', records: [{ any: 'record' }], unheld: [KEY] }, { records: 'x' }],
  ['ops', { type: 'ops', ids: [KEY] }, { ids: ['not hex'] }],
  ['want', { type: 'want', have: ['0123456789abcdef'], reply: true }, { have: 'x' }],
  ['also', { type: 'also', entries: [{ t: '0f'.repeat(16), k: KEY }] }, { entries: [{ t: 1, k: KEY }] }],
  ['present', { type: 'present', keys: [KEY] }, { keys: ['x'] }],
  ['health', { type: 'health', freeBytes: 1024, lastFetch: Date.now(), lowOnSpace: false, web: 'https://example.org' }, { freeBytes: -1 }],
  ['work', { type: 'work', id: 'a1', run: { path: 'a.qmd' } }, { id: 'x'.repeat(65) }],
  ['worked', { type: 'worked', id: 'a1', ok: true, record: { id: 'r1' } }, { ok: 'yes' }],
  ['work-stop', { type: 'work-stop', path: 'a.qmd' }, { path: 3 }],
  ['work-unwanted', { type: 'work-unwanted', id: 'a1' }, { id: 3 }],
  ['yours', { type: 'yours', id: 'a1', ask: { op: 'list' } }, { id: 7 }],
  ['yours-answer', { type: 'yours-answer', id: 'a1', ok: false, why: 'no' }, { ok: undefined }],
  ['bye', { type: 'bye', reason: 'another workspace' }, { reason: null }],
  ['data', { type: 'data', shelf: 'code', frame: { meta: { op: 'run' }, data: [bytes] } }, { frame: { meta: { op: 'run' }, data: ['not bytes'] } }],
  ['room open', room('open', { session: 's1', sv: bytes, base: COMMIT, people: [], leader: KEY, was: 's0' }), { session: '' }],
  ['room open (key)', room('open', { session: 's1', sv: bytes }), { key: 'k'.repeat(16 * 1024 + 1) }],
  ['room sync', room('sync', { session: 's1', sv: bytes, update: bytes, base: null, leader: null }), { leader: 'not a key' }],
  ['room update', room('update', { update: bytes, by: null, origin: KEY }), { update: 'AAEC' }],
  ['room update (signed, 0807)', room('update', { update: bytes, origin: KEY, sig: new Uint8Array(64) }), { sig: new Uint8Array(63) }],
  ['room update (a sync passed on, 0807)', room('update', { update: bytes, sync: true }), { sync: false }],
  ['room awareness', room('awareness', { update: bytes }), { update: undefined }],
  ['room close', room('close', { base: COMMIT, at: bytes }), { base: 'not a commit' }],
  ['room base', room('base', { session: 's1', commit: COMMIT, sv: bytes, at: bytes, by: KEY, id: 'b1' }), { commit: 'x' }],
  // 0807 (0136's open item): a state vector of any size was kept, from each writer and in each commit said.
  ['room base (state vector)', room('base', { session: 's1', commit: COMMIT, sv: new Uint8Array(STATE_VECTOR_MOST), id: 'b1' }), { sv: new Uint8Array(STATE_VECTOR_MOST + 1) }],
  ['room base (at)', room('base', { session: 's1', commit: COMMIT, at: bytes }), { at: new Uint8Array(STATE_VECTOR_MOST + 1) }],
  ['room open (state vector)', room('open', { session: 's1', sv: bytes }), { sv: new Uint8Array(STATE_VECTOR_MOST + 1) }],
  ['room want', room('want', { id: '' }), { id: 'x'.repeat(65) }],
  ['room state', room('state', { id: 'q1', session: null }), { base: 5 }],
  ['room version', room('version', { id: 'q1', message: 'Draft', to: KEY, from: KEY }), { message: 'x'.repeat(2001) }],
  ['room versioned', room('versioned', { id: 'q1', commit: null }), { commit: 5 }],
  ['room view', room('view', { session: 's1', device: KEY, seq: 1, sees: [KEY], holds: true, leader: KEY }), { device: 'x' }],
  ['room views', room('views', { session: 's1', views: [{ device: KEY, seq: 1, sees: [], holds: false }] }), { views: 'x' }],
  ['room lead', room('lead', { session: 's1', id: 'l1', from: KEY, to: KEY, base: COMMIT, at: bytes, sig: SIG }), { sig: 'not a signature' }],
  ['room pass', room('pass', { session: 's1', id: 'p1', over: KEY, to: KEY, sig: SIG }), { over: 'x' }],
];

describe('a message from another device', () => {
  it.each(kinds)('%s: taken as sent, dropped where a field is not of its shape', (_kind, good, bad) => {
    expect(checkMessage(good)).toEqual({ m: good });
    const broken = { ...good, ...bad };
    for (const [k, v] of Object.entries(bad)) if (v === undefined) delete broken[k];
    const checked = checkMessage(broken);
    expect(checked).toHaveProperty('why');
    // Which field, in a few words, for the log.
    expect((checked as { why: string }).why).toMatch(new RegExp(`^${Object.keys(bad)[0]}`));
  });

  it('keeps what it does not know of: a later release may say more, and what is passed on goes on whole', () => {
    const m = room('lead', { session: 's1', id: 'l1', from: KEY, to: KEY, sig: SIG, later: { what: 'a later release says' } });
    expect(checkMessage(m)).toEqual({ m });
  });

  it('of a kind, or a room op, not known here (a later release’s): neither taken nor said to be malformed', () => {
    expect(checkMessage({ type: 'later', x: 1 })).toEqual({ unknown: true });
    expect(checkMessage(room('later', {}))).toEqual({ unknown: true });
    expect(checkMessage({ type: 'toString' })).toEqual({ unknown: true });
    expect(checkMessage(null)).toEqual({ unknown: true });
    expect(checkMessage('hello')).toEqual({ unknown: true });
  });
});
