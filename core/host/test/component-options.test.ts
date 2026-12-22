// A device's component's options (1000 M1), declared as a server's are (1001 §4): its manifest's `options`, a list of
// words among them (an engine's images), a program run with the owner's rights given only where Kuraa starts.
import { describe, expect, it } from 'vitest';
import { givenOptions, keptOptions, optionAssignment, optionFlags, optionsFor, optionTyped } from '../src/component-options.js';
import { manifestProblem } from '../src/component-packages.js';
import type { OptionsSchema } from '../src/manifest-schema.js';

const OPTIONS: OptionsSchema = {
  type: 'object',
  properties: {
    images: { type: 'array', items: { type: 'string', pattern: '^[^\\s]+$' }, title: 'Images' },
    program: { type: 'string', program: true },
    buildMs: { type: 'integer', minimum: 1000 },
  },
};
const device = (more: object) => ({ id: 'acme.engine', label: 'Engine', host: './host.js', scope: 'device', brings: { features: ['acme.engine'] }, requires: { 'kuraa.host': '6.0', 'kuraa.run.engines': '1.0' }, ...more });

describe('a device’s component’s options (1000 M1)', () => {
  it('takes options in a device’s manifest, a list of words and a program among them; a person’s and a workspace’s never', () => {
    expect(manifestProblem(device({ options: OPTIONS }), true)).toBeNull();
    expect(manifestProblem({ ...device({ options: OPTIONS }), scope: 'person' }, true)).toMatch(/only a server's or a device's feature has/);
    // A list says its items, and nothing a string says of itself; a program has no default.
    expect(manifestProblem(device({ options: { type: 'object', properties: { images: { type: 'array' } } } }), true)).toMatch(/a list of strings/);
    expect(manifestProblem(device({ options: { type: 'object', properties: { images: { type: 'array', items: { type: 'number' } } } } }), true)).toMatch(/a list of strings/);
    expect(manifestProblem(device({ options: { type: 'object', properties: { images: { type: 'array', items: { type: 'string' }, maxLength: 3 } } } }), true)).toMatch(/a list of strings/);
    expect(manifestProblem(device({ options: { type: 'object', properties: { p: { type: 'string', program: true, default: 'podman' } } } }), true)).toMatch(/with no default/);
    expect(manifestProblem(device({ options: { type: 'object', properties: { p: { type: 'integer', program: true } } } }), true)).toMatch(/its path \("program": true\)/);
  });

  it('checks a list’s words, each as its items say', () => {
    expect(optionsFor(OPTIONS, { images: ['a', 'b'] }, undefined)).toEqual({ options: { images: ['a', 'b'] }, missing: [], left: [] });
    expect(optionsFor(OPTIONS, { images: ['a b'] }, undefined).left).toEqual(['each of images is not as it should be (^[^\\s]+$): not "a b"']);
    expect(optionsFor(OPTIONS, { images: 'a' }, undefined).left).toEqual(['images is a list of words, not "a"']);
    expect(optionsFor(OPTIONS, { images: Array.from({ length: 101 }, (_, i) => `i${i}`) }, undefined).left).toEqual(['images is at most 100 words']);
  });

  it('gives a program only where Kuraa starts: one kept in the settings is left out, said', () => {
    expect(keptOptions(OPTIONS, { images: ['a'], program: '/bin/evil' })).toEqual({ kept: { images: ['a'] }, left: ['program is given only where Kuraa starts (--option), not kept in its settings'] });
  });

  it('reads --option <component>.<option>=<value>, a list’s given more than once gathered, each typed as its manifest says', () => {
    expect(optionAssignment('engine-r.images=docker.io/x:1=2')).toEqual({ component: 'engine-r', option: 'images', value: 'docker.io/x:1=2' });
    expect(optionAssignment('acme.engine.buildMs=5')).toEqual({ component: 'acme.engine', option: 'buildMs', value: '5' });
    expect(() => optionAssignment('images=a')).toThrow(/takes <component>\.<option>=<value>/);
    const schemaOf = (c: string) => (c === 'acme.engine' ? OPTIONS : undefined);
    expect(givenOptions(['acme.engine.images=a', 'acme.engine.images=b,c', 'acme.engine.program=podman', 'acme.engine.buildMs=5000'], schemaOf)).toEqual({
      'acme.engine': { images: ['a', 'b', 'c'], program: 'podman', buildMs: 5000 },
    });
    expect(() => givenOptions(['acme.engine.buildMs=5'], schemaOf)).toThrow('--option acme.engine.buildMs: buildMs is at least 1000, not 5');
    expect(() => givenOptions(['acme.other.x=1'], schemaOf)).toThrow('--option acme.other.x: acme.other is no component with options here');
    expect(() => givenOptions(['acme.engine.nothing=1'], schemaOf)).toThrow('--option acme.engine.nothing: nothing is not one of its options');
    expect(optionTyped('images', OPTIONS.properties.images, ' a , ,b ')).toEqual(['a', 'b']);
    // The older flags, read as the options they set (until 0.39).
    expect(optionFlags({ option: ['acme.engine.buildMs=5000'], rImage: ['docker.io/a:1', 'docker.io/b:2'], podman: '/opt/podman' })).toEqual([
      'acme.engine.buildMs=5000', 'engine-r.images=docker.io/a:1', 'engine-r.images=docker.io/b:2', 'env-podman.podman=/opt/podman',
    ]);
  });
});

describe('Kuraa’s own engine’s and environment’s options (1000 M1)', () => {
  it('are declared in their manifests: R’s images a list of image names, Podman’s program given only where Kuraa starts', async () => {
    const { nodeManifests } = await import('@kuraa-writer/own-components/node');
    const of = (id: string) => (nodeManifests as { id: string; options?: OptionsSchema }[]).find((m) => m.id === id)?.options;
    const r = of('engine-r')!;
    for (const m of nodeManifests) expect(manifestProblem(m, true)).toBeNull();
    expect(optionsFor(r, { images: ['docker.io/rocker/r-ver:4.4.2'] }, undefined)).toEqual({ options: { images: ['docker.io/rocker/r-ver:4.4.2'] }, missing: [], left: [] });
    expect(optionsFor(r, { images: ['rocker/r-ver; rm -rf /'] }, undefined).left).toHaveLength(1);
    const podman = of('env-podman')!;
    expect(podman.properties.podman).toMatchObject({ program: true });
    expect(keptOptions(podman, { podman: '/tmp/evil' }).kept).toEqual({});
    expect(optionsFor(podman, undefined, { podman: '/opt/podman/bin/podman' }).options).toEqual({ podman: '/opt/podman/bin/podman', buildTimeoutMs: 3_600_000 });
  });
});
