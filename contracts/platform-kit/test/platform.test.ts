import { describe, expect, it, vi } from 'vitest';
import { base64, forPage, unbase64, makePlatform, NO_PLATFORM, PresenceDeclined, platformLacks, platformServiceOf, platformVersion, reportFor, type SearchItem, type SpeechService } from '../src/index.js';

describe('what the device offers (0369)', () => {
  it('is made from what the app reports, at the version this contract speaks, asked through one call', async () => {
    const said: unknown[][] = [];
    const p = makePlatform({ spelling: 1, speech: 2, unknown: 1 }, async (service, method, args) => {
      said.push([service, method, ...args]);
      if (method === 'suggest') return args[0] === 'recieve' ? ['receive', 7] : null;
      return undefined;
    });
    // Speech at a version this page does not speak, and a service it does not know: neither offered.
    expect(p.offered()).toEqual(['spelling']);
    expect(p.has('speech')).toBe(false);
    expect(p.get('speech')).toBeNull();
    const spelling = p.get('spelling')!;
    expect(p.get('spelling')).toBe(spelling);
    expect(await spelling.suggest('recieve')).toEqual(['receive']);
    expect(await spelling.suggest('receive')).toBeNull();
    spelling.learn('kuraa');
    expect(said).toEqual([['spelling', 'suggest', 'recieve'], ['spelling', 'suggest', 'receive'], ['spelling', 'learn', 'kuraa']]);
  });

  it("answers null where the app's spell checker fails, and never pretends", async () => {
    const p = makePlatform({ spelling: 1 }, () => Promise.reject(new Error('gone')));
    expect(await p.get('spelling')!.suggest('x')).toBeNull();
    expect(() => p.get('spelling')!.learn('x')).not.toThrow();
    // A report with no way to call the app gives nothing.
    expect(makePlatform({ spelling: 1 }).offered()).toEqual([]);
    expect(NO_PLATFORM.offered()).toEqual([]);
  });

  it("takes the page's own where the app gives none, the app's first", () => {
    const web: SpeechService = { voices: async () => [], speak: () => Promise.reject(new Error('no')) };
    expect(makePlatform({}, undefined, { speech: web }).get('speech')).toBe(web);
    expect(makePlatform({ speech: 1 }, async () => [], { speech: web }).get('speech')).not.toBe(web);
  });

  it("gives the app's player (speech 1.1, 0695) only where the app offers 1.1 and tells the page, its calls and its events as they go", async () => {
    const said: unknown[][] = [];
    const call = async (service: string, method: string, args: unknown[]) => void said.push([service, method, ...args]);
    let told: ((v: unknown) => void) | null = null;
    const listen = (service: string, event: string, fn: (v: unknown) => void) => {
      if (service === 'speech' && event === 'reading') told = fn;
      return () => (told = null);
    };
    expect(makePlatform({ speech: '1.0' }, call, {}, listen).get('speech')!.player).toBeUndefined();
    expect(makePlatform({ speech: '1.1' }, call).get('speech')!.player).toBeUndefined();
    const player = makePlatform({ speech: '1.1' }, call, {}, listen).get('speech')!.player!;
    await player.read({ id: 'r1', voice: 'v', passages: ['One.', 'Two.'], passage: 1, at: 2, rate: 1.5, title: 'Notes' });
    player.give('r1', 1, { sampleRate: 22050, audio: 'AAA=', marks: [{ from: 0, to: 4, at: 0, kind: 'word' }] });
    player.give('r1', 2, { failed: 'no' });
    player.seek('r1', 1, 3);
    player.quiet('r1', true);
    expect(said).toEqual([
      ['speech', 'read', { id: 'r1', voice: 'v', passages: ['One.', 'Two.'], passage: 1, at: 2, rate: 1.5, title: 'Notes' }],
      ['speech', 'give', 'r1', 1, { sampleRate: 22050, audio: 'AAA=', marks: [{ from: 0, to: 4, at: 0, kind: 'word' }] }, null],
      ['speech', 'give', 'r1', 2, null, 'no'],
      ['speech', 'control', 'r1', 'seek', { passage: 1, at: 3 }],
      ['speech', 'control', 'r1', 'quiet', true],
    ]);
    const heard: unknown[] = [];
    const stop = player.onReading((e) => heard.push(e));
    told!({ reading: 'r1', kind: 'word', passage: 1, from: 0, to: 3 });
    told!('nonsense');
    stop();
    expect(heard).toEqual([{ reading: 'r1', kind: 'word', passage: 1, from: 0, to: 3 }]);
    expect(told).toBeNull();
  });

  it('says what a feature requires that the device lacks, a service this page does not know among it', () => {
    const p = makePlatform({ speech: 1 }, async () => null);
    expect(platformLacks({ 'platform.speech': '1.0', 'platform.spelling': '1.0', 'platform.teleport': '1.0' }, p)).toEqual(['spelling', 'teleport']);
    expect(platformLacks(undefined, p)).toEqual([]);
    expect(platformServiceOf('platform.speech')).toBe('speech');
    expect(platformServiceOf('platform.toString')).toBeNull();
    expect(platformServiceOf('speech')).toBeNull();
  });
});

describe('each service a point of its own (0403, step 5)', () => {
  it('is offered at the version the app says, `major.minor`, or a whole number its `.0`, where its major is this catalog\'s', () => {
    const p = makePlatform({ popupMenus: '1.0', notify: '1.1', spelling: 1, speech: '2.0', haptics: 'soon' }, async () => null);
    expect(p.version('popupMenus')).toBe('1.0');
    expect(p.version('notify')).toBe('1.1');
    expect(p.version('spelling')).toBe('1.0');
    // Another major, or not a version: none.
    expect(p.version('speech')).toBeNull();
    expect(p.version('haptics')).toBeNull();
    // A feature asking for popup menus' `keys` (1.1) is not served by an app offering 1.0; one asking 1.0 is.
    expect(p.serves('popupMenus', '1.1')).toBe(false);
    expect(p.serves('popupMenus', '1.0')).toBe(true);
    expect(platformLacks({ 'platform.popupMenus': '1.1', 'platform.notify': '1.1' }, p)).toEqual(['popupMenus']);
  });

  it('is offered at this catalog\'s version where the page has its own', () => {
    const web: SpeechService = { voices: async () => [], speak: () => Promise.reject(new Error('no')) };
    expect(makePlatform({}, undefined, { speech: web }).version('speech')).toBe(platformVersion('speech'));
  });

  it('takes from a report only what one side may be given, each version as the catalog reads it', () => {
    expect(reportFor('host', { notify: '1.1', keyStore: 1, spelling: '1.0', wake: 'x' })).toEqual({ notify: '1.1', keyStore: '1.0' });
  });
});

describe("the key store's unlock (0578)", () => {
  it('gives the secret once the app says the person confirmed, and refuses where they declined', async () => {
    const said: unknown[][] = [];
    let answer: unknown = 'secret';
    const store = makePlatform({ keyStore: '1.1' }, async (service, method, args) => (said.push([service, method, ...args]), answer)).get('keyStore')!;
    expect(await store.unlock!('identity/ab', 'add Ada’s iPhone to your devices')).toBe('secret');
    expect(said).toEqual([['keyStore', 'unlock', 'identity/ab', 'add Ada’s iPhone to your devices']]);
    answer = null;
    expect(await store.unlock!('identity/ab', 'x')).toBeNull();
    // Anything else neither a secret nor none (0748): thrown, never read as none, which would forget the key (0702, M7).
    for (answer of [undefined, false, '', {}] as unknown[]) {
      if (answer === '') expect(await store.unlock!('identity/ab', 'x')).toBe('');
      else await expect(store.unlock!('identity/ab', 'x')).rejects.toThrow('neither a secret nor none');
    }
    answer = { declined: true };
    await expect(store.unlock!('identity/ab', 'x')).rejects.toBeInstanceOf(PresenceDeclined);
    await expect(store.unlock!('identity/ab', 'x')).rejects.toMatchObject({ presenceDeclined: true });
  });
});

describe("the key store's asks of the app's signer (0743)", () => {
  it('holds, makes and holds for an act, never reading an answer it does not know as none', async () => {
    const said: unknown[][] = [];
    let answer: unknown = true;
    const store = makePlatform({ keyStore: '1.2' }, async (service, method, args) => (said.push([service, method, ...args]), answer)).get('keyStore')!;
    expect(await store.hold!('signing/ab', 'sign', 'ab')).toBe(true);
    answer = null;
    expect(await store.hold!('signing/ab', 'sign', 'ab')).toBeNull();
    for (answer of [undefined, 'secret', {}] as unknown[]) await expect(store.hold!('signing/ab', 'sign', 'ab')).rejects.toThrow('neither held nor none');
    answer = { declined: true };
    await expect(store.unlockHold!('identity/ab', 'x', 'ab')).rejects.toBeInstanceOf(PresenceDeclined);
    answer = false;
    expect(await store.unlockHold!('identity/ab', 'x', 'ab')).toBe(false);
    answer = 'ab'.repeat(32);
    expect(await store.make!('signing/', 'sign')).toBe('ab'.repeat(32));
    answer = 'not a key';
    await expect(store.make!('signing/', 'sign')).rejects.toThrow('No key was made');
    expect(said[0]).toEqual(['keyStore', 'hold', 'signing/ab', 'sign', 'ab']);
  });

  it("takes an X-Wing key's public half whole (0817): 1,216 bytes, not 32", async () => {
    let answer: unknown = 'cd'.repeat(1216);
    const store = makePlatform({ keyStore: '1.3' }, async () => answer).get('keyStore')!;
    expect(await store.make!('xwing/', 'xwing')).toBe('cd'.repeat(1216));
    answer = 'cd'.repeat(32);
    await expect(store.make!('xwing/', 'xwing')).rejects.toThrow('No key was made');
    answer = 'cd'.repeat(1216);
    await expect(store.make!('box/', 'box')).rejects.toThrow('No key was made');
  });
});

describe("the app's menu bar (0369, step 4)", () => {
  it('is set by a call and told of by the app; none where the app cannot tell the page what was chosen', async () => {
    const said: unknown[][] = [];
    const listeners = new Map<string, (v: unknown) => void>();
    const call = async (service: string, method: string, args: unknown[]) => void said.push([service, method, ...args]);
    const listen = (service: string, event: string, fn: (v: unknown) => void) => {
      listeners.set(`${service}:${event}`, fn);
      return () => void listeners.delete(`${service}:${event}`);
    };
    expect(makePlatform({ menuBar: 1 }, call).get('menuBar')).toBeNull();
    const bar = makePlatform({ menuBar: 1 }, call, {}, listen).get('menuBar')!;
    await bar.set([{ id: 'file', label: 'File', items: [{ id: 'core:new-document', label: 'New Document', keys: 'Mod-n', extra: 1 } as never, null, { id: 'none', label: 'None', disabled: true }] }]);
    expect(said).toEqual([['menuBar', 'set', [{ id: 'file', label: 'File', items: [{ id: 'core:new-document', label: 'New Document', keys: 'Mod-n' }, null, { id: 'none', label: 'None', disabled: true }] }]]]);
    const chosen: string[] = [];
    const stop = bar.onChoose((id) => chosen.push(id));
    listeners.get('menuBar:choose')!('core:new-document');
    listeners.get('menuBar:choose')!(7);
    expect(chosen).toEqual(['core:new-document']);
    stop();
    expect(listeners.has('menuBar:choose')).toBe(false);
  });
});

describe('choosing (0369, step 4)', () => {
  it("takes the app's folder and the page's files together, and is none without files", async () => {
    const files = async () => [];
    const said: unknown[][] = [];
    const p = makePlatform({ pick: 1 }, async (service, method, args) => (said.push([service, method, ...args]), args[0] === 'open' ? '/Users/a/Notes' : null), { pick: { files } });
    const pick = p.get('pick')!;
    expect(pick.files).toBe(files);
    expect(await pick.folder!('open')).toBe('/Users/a/Notes');
    expect(await pick.folder!('data')).toBeNull();
    expect(said).toEqual([['pick', 'folder', 'open'], ['pick', 'folder', 'data']]);
    // The page's alone where the app gives none; nothing where the app's folder would be all.
    expect(makePlatform({}, undefined, { pick: { files } }).get('pick')!.folder).toBeUndefined();
    expect(makePlatform({ pick: 1 }, async () => null).get('pick')).toBeNull();
  });
});

describe("the system's menus (0369, step 4)", () => {
  it('hands the app the menu as words, keys, muted (1.2, 1000 C3) and its point, and takes only an id as the item chosen', async () => {
    const said: unknown[] = [];
    const answers: unknown[] = ['2', null, 3];
    const menus = makePlatform({ popupMenus: 1 }, async (service, method, args) => (said.push([service, method, ...args]), answers.shift())).get('popupMenus')!;
    const menu = { at: { x: 10, y: 20 }, items: [{ id: '0', label: 'Cut', disabled: true }, null, { id: '2', label: 'Wrap', checked: false }, { id: '3', label: 'Paste', disabled: false, keys: 'Mod-v' }, { id: '4', label: 'Elsewhere', muted: true }, { id: '5', label: 'Here', muted: false }] };
    expect(await menus.show(menu)).toBe('2');
    expect(said).toEqual([['popupMenus', 'show', { at: { x: 10, y: 20 }, items: [{ id: '0', label: 'Cut', disabled: true }, null, { id: '2', label: 'Wrap', checked: false }, { id: '3', label: 'Paste', keys: 'Mod-v' }, { id: '4', label: 'Elsewhere', muted: true }, { id: '5', label: 'Here' }] }]]);
    expect(await menus.show(menu)).toBeNull();
    expect(await menus.show(menu)).toBeNull();
    // None where the app does not report it: the page draws its own.
    expect(makePlatform({}, async () => null).get('popupMenus')).toBeNull();
  });

  it('hands over headings, notes, what takes away and a smaller line only where the app draws them (1.4, 1017)', async () => {
    const menu = { at: { x: 1, y: 2 }, items: [{ id: '0', label: 'Show', line: 'heading' as const }, { id: '1', label: 'Copying', detail: '2 of 5 MB' }, { id: '2', label: 'Delete', danger: true }] };
    const said: unknown[] = [];
    const at = (version: string) => makePlatform({ popupMenus: version }, async (_s, _m, args) => (said.push((args[0] as { items: unknown }).items), null)).get('popupMenus')!;
    await at('1.4').show(menu);
    await at('1.3').show(menu);
    expect(said).toEqual([menu.items, [{ id: '0', label: 'Show' }, { id: '1', label: 'Copying' }, { id: '2', label: 'Delete' }]]);
  });
});

describe("the device's power and network (0389)", () => {
  it('is asked once and told of each change, only what the contract names taken; none where the app cannot tell', async () => {
    const listeners = new Map<string, (value: unknown) => void>();
    const listen = (service: string, event: string, fn: (value: unknown) => void) => (listeners.set(`${service}:${event}`, fn), () => void listeners.delete(`${service}:${event}`));
    let asked = 0;
    const call = async (service: string, method: string) => (asked++, service === 'device' && method === 'facts' ? { lowPower: true, online: 'yes', extra: true } : null);
    expect(makePlatform({ device: 1 }, call).get('device')).toBeNull();
    const device = makePlatform({ device: 1 }, call, {}, listen).get('device')!;
    expect(device.facts()).toEqual({});
    await vi.waitFor(() => expect(device.facts()).toEqual({ lowPower: true }));
    const told: unknown[] = [];
    const stop = device.onChange((f) => void told.push(f));
    listeners.get('device:change')!({ lowPower: false, expensive: true, constrained: false, online: true, onBattery: true });
    expect(told).toEqual([{ lowPower: false, expensive: true, constrained: false, online: true, onBattery: true }]);
    expect(device.facts()).toEqual(told[0]);
    stop();
    listeners.get('device:change')!({});
    expect(told).toHaveLength(1);
    expect(asked).toBe(1);
  });

  it('is the page’s alone: the host hears the device’s facts by the app’s own line, never its platform (1000 K10)', () => {
    expect(reportFor('page', { device: '1.0' })).toEqual({ device: '1.0' });
    expect(reportFor('host', { device: '1.0' })).toEqual({});
  });
});

describe('touch feedback (0369, step 4)', () => {
  it('is said to the app and forgotten: a tap it could not give is none', async () => {
    const said: unknown[] = [];
    const h = makePlatform({ haptics: 1 }, async (service, method, args) => {
      said.push([service, method, ...args]);
      if (method === 'notice') throw new Error('no engine');
      return null;
    }).get('haptics')!;
    h.impact('heavy');
    h.selection();
    expect(() => h.notice('warning')).not.toThrow();
    await Promise.resolve();
    expect(said).toEqual([['haptics', 'impact', 'heavy'], ['haptics', 'selection'], ['haptics', 'notice', 'warning']]);
  });
});

describe('saving, sharing and opening elsewhere (0369, step 3)', () => {
  it('carries bytes as base64, as any encoder would', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + n) & 255);
      expect(base64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    }
  });

  it("hands the app files by name, type and bytes, whichever they were given as; the app's answer is the share's", async () => {
    const said: unknown[][] = [];
    const p = makePlatform({ save: 1, share: 1, open: 1 }, async (service, method, args) => {
      said.push([service, method, ...args]);
      return service === 'share' ? method === 'share' : null;
    });
    expect(p.offered()).toEqual(['save', 'share', 'open']);
    await p.get('save')!.save({ name: 'a.txt', type: 'text/plain', data: new TextEncoder().encode('hi') });
    expect(await p.get('share')!.share({ title: 'T', url: 'https://example.org/', files: [{ name: 'b.bin', data: new Blob([new Uint8Array([1, 2, 3])], { type: 'application/x-b' }) }] })).toBe(true);
    expect(p.get('share')!.can({ files: [] })).toBe(true);
    p.get('open')!.link('mailto:x@example.org');
    await p.get('open')!.file!({ name: 'c.pdf', data: new Uint8Array([0]) });
    expect(said).toEqual([
      ['save', 'save', { name: 'a.txt', type: 'text/plain', base64: 'aGk=' }],
      ['share', 'share', { files: [{ name: 'b.bin', type: 'application/x-b', base64: 'AQID' }], title: 'T', url: 'https://example.org/' }],
      ['open', 'link', 'mailto:x@example.org'],
      ['open', 'file', { name: 'c.pdf', type: '', base64: 'AA==' }],
    ]);
  });

  it('rejects a save or a share the app could not make, never saying it was made', async () => {
    const p = makePlatform({ save: 1, share: 1 }, () => Promise.reject(new Error('no room')));
    await expect(p.get('save')!.save({ name: 'a', data: new Uint8Array() })).rejects.toThrow('no room');
    await expect(p.get('share')!.share({ text: 'x' })).rejects.toThrow('no room');
  });
});

describe("the system's search (0391, step 3)", () => {
  it('is the host side only: a page is never given it', () => {
    const report = { searchIndex: 1, notify: 1, links: 1 };
    // Each at the version it is given at, major.minor (0403; a bare 1 from an app before it is 1.0).
    expect(reportFor('page', report)).toEqual({ notify: '1.0', links: '1.0' });
    expect(reportFor('host', report)).toEqual({ searchIndex: '1.0', notify: '1.0' });
    // From calls to the app: each method one call, with only what the contract names.
    const said: unknown[] = [];
    const p = makePlatform({ searchIndex: 1 }, async (service, method, args) => void said.push([service, method, args]));
    void p.get('searchIndex')!.put([{ workspace: 'w', path: 'a.md', title: 'A', extra: 1 } as SearchItem]);
    void p.get('searchIndex')!.forget('w');
    void p.get('searchIndex')!.put([{ workspace: 'w', path: 'b.md', title: 'B', person: 'first' }]);
    void p.get('searchIndex')!.forget('w', 'first');
    void p.get('searchIndex')!.clear('0123456789abcdef');
    expect(said).toEqual([
      ['searchIndex', 'put', [[{ workspace: 'w', path: 'a.md', title: 'A' }]]],
      ['searchIndex', 'forget', ['w']],
      ['searchIndex', 'put', [[{ workspace: 'w', path: 'b.md', title: 'B', person: 'first' }]]],
      ['searchIndex', 'forget', ['w', 'first']],
      ['searchIndex', 'clear', ['0123456789abcdef']],
    ]);
  });
});

describe('models run by the app (0812)', () => {
  it('carries tensors as base64, whole, and takes back what the app gave', async () => {
    const said: unknown[][] = [];
    // The app as a mirror: each input given back under the name asked for, as it came.
    const p = makePlatform({ onnx: '1.0' }, async (service, method, args) => {
      said.push([service, method, ...args]);
      if (method === 'open') return 7;
      if (method === 'run') return (args[1] as { name: string }[]).map((t, i) => ({ ...t, name: (args[2] as string[])[i] }));
      return null;
    });
    const onnx = p.get('onnx')!;
    expect(await onnx.open('/m.onnx')).toBe(7);
    expect(said[0]).toEqual(['onnx', 'open', '/m.onnx', { threads: 1 }]);
    // Lengths of each remainder (1, 2, 0 bytes over a multiple of three), and numbers that are not round.
    const ids = BigInt64Array.from([0n, 50n, -3n, 9007199254740993n, 0n]);
    const style = Float32Array.from([0.1, -2.5, 3e-7]);
    const wave = Float32Array.from([Math.PI, -1, 0.25, 1e30]);
    const out = await onnx.run(7, [
      { name: 'input_ids', type: 'int64', dims: [1, 5], data: ids },
      { name: 'style', type: 'float32', dims: [1, 3], data: style },
      { name: 'w', type: 'float32', dims: [4], data: wave },
    ], ['a', 'b', 'c']);
    expect(out.map((t) => t.name)).toEqual(['a', 'b', 'c']);
    expect([...out[0]!.data]).toEqual([...ids]);
    expect([...out[1]!.data]).toEqual([...style]);
    expect([...out[2]!.data]).toEqual([...wave]);
    expect(out[1]!.dims).toEqual([1, 3]);
    // Every length of bytes round the trip.
    for (let n = 0; n < 10; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 255);
      expect([...unbase64(base64(bytes))]).toEqual([...bytes]);
    }
    await onnx.close(7);
    expect(said.at(-1)).toEqual(['onnx', 'close', 7]);
  });

  it('is the host’s side alone', () => {
    expect(reportFor('page', { onnx: '1.0' })).toEqual({});
    expect(reportFor('host', { onnx: '1.0' })).toEqual({ onnx: '1.0' });
  });
});

describe('what a page is told of the app’s report, by the catalog alone (1000 K10)', () => {
  it('tells the app’s own pages all of it, and another’s (a joined host’s) only what any page may ask', () => {
    const report = { spelling: '1.0', speech: '1.2', device: '1.0', pick: '1.0', notify: '1.3', links: '1.0', dragOut: '1.0', searchIndex: '1.1', unknown: '1.0' };
    expect(forPage(report, true)).toEqual(report);
    expect(forPage(report, false)).toEqual({ spelling: '1.0', speech: '1.2', device: '1.0' });
    expect(forPage(undefined, false)).toEqual({});
  });
});
