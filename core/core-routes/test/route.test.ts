// A core route's definition as the host matches it and the page asks it (0831 R10e): one path, the same request.
import { describe, expect, it } from 'vitest';
import { addressOf, coreQuery, coreRoute, matcherOf, paramNames, wire } from '../src/index.js';

describe('a core route', () => {
  it('is matched by its path where it has no params, else by a pattern of each param’s', () => {
    expect(matcherOf(coreRoute({ method: 'GET', path: '/api/tree' }))).toBe('/api/tree');
    const history = coreRoute({ method: 'GET', path: '/api/history/:commit', params: { commit: '[0-9a-f]{4,40}' }, reply: wire<string>() });
    const m = matcherOf(history) as RegExp;
    expect(m.exec('/api/history/abc123')?.slice(1)).toEqual(['abc123']);
    expect(m.test('/api/history/xyz')).toBe(false);
    expect(m.test('/api/history/abc1/more')).toBe(false);
    expect(m.test('/api/historyX/abc1')).toBe(false);
    const two = coreRoute({ method: 'POST', path: '/api/peers/people/:id/changes' });
    expect((matcherOf(two) as RegExp).exec('/api/peers/people/a%2Fb/changes')?.slice(1)).toEqual(['a%2Fb']);
    expect(paramNames('/api/themes/:id/fonts/:n')).toEqual(['id', 'n']);
  });

  it('may be a hub’s own, under /hub/api/, matched and asked as a host’s is', () => {
    expect(matcherOf(coreRoute({ method: 'GET', path: '/hub/api/workspaces' }))).toBe('/hub/api/workspaces');
    const people = coreRoute({ method: 'DELETE', path: '/hub/api/servers/:key/people/:id', params: { key: '[0-9a-f]{64}', id: '[0-9a-f]{64}' } });
    const m = matcherOf(people) as RegExp;
    const key = 'a'.repeat(64);
    expect(m.exec(`/hub/api/servers/${key}/people/${'b'.repeat(64)}`)?.slice(1)).toEqual([key, 'b'.repeat(64)]);
    expect(m.test(`/api/servers/${key}/people/${'b'.repeat(64)}`)).toBe(false);
    const act = coreRoute({ method: 'POST', path: '/hub/api/servers/:key/invitations/:act', params: { key: '[0-9a-f]{64}', act: 'resend|cancel' } });
    expect((matcherOf(act) as RegExp).exec(`/hub/api/servers/${key}/invitations/cancel`)?.slice(1)).toEqual([key, 'cancel']);
    expect((matcherOf(act) as RegExp).test(`/hub/api/servers/${key}/invitations/resendx`)).toBe(false);
    expect(addressOf(people, { params: { key, id: 'b/c' } })).toBe(`/hub/api/servers/${key}/people/b%2Fc`);
  });

  it('is asked at its path, each param one encoded segment, its query encoded as before', () => {
    const def = coreRoute({ method: 'GET', path: '/api/history/:commit', query: wire<{ path: string }>() });
    expect(addressOf(def, { params: { commit: 'abc/def' }, query: { path: 'notes & more.md' } })).toBe('/api/history/abc%2Fdef?path=notes%20%26%20more.md');
    expect(coreQuery({ path: 'a b', unwritten: '1', none: undefined })).toBe('?path=a%20b&unwritten=1');
    expect(coreQuery({})).toBe('');
    expect(() => addressOf(def, { params: {} })).toThrow(/needs its :commit/);
  });

  it('says its path under /api/ or a hub’s /hub/api/, and a GET takes no body', () => {
    expect(() => coreRoute({ method: 'GET', path: '/hub/x' })).toThrow(/\/hub\/api\//);
    expect(() => coreRoute({ method: 'GET', path: '/w/api/x' })).toThrow(/\/api\//);
    expect(() => coreRoute({ method: 'GET', path: '/hub/api/' })).toThrow();
    expect(() => coreRoute({ method: 'GET', path: '/hub/api//x' })).toThrow();
    expect(() => coreRoute({ method: 'GET', path: '/api/a b' })).toThrow();
    expect(() => coreRoute({ method: 'GET', path: '/api/x', body: wire<object>() })).toThrow(/takes no body/);
  });
});
