// What a copy of Kuraa is given out with (0965): dev/scripts/third-party-licences.mjs, which each distribution's build
// writes LICENSES.txt with. Which licences go with Kuraa's, and the list as a checkout makes it (the packages from npm:
// pnpm's own account; the crates are cargo's, at a build).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error a build script, in plain JavaScript
import { agplTakes as takes, licenceByText as byText, licencesText as text } from '../../../dev/scripts/third-party-licences.mjs';

const agplTakes = takes as (expression: string | undefined) => { ok: boolean; unknown: string[] };
const licencesText = text as (o: { for: string; platform?: string; triple?: string; carried?: { name: string; licence?: string; about?: string; where?: string }[] }) => { text: string; npm: number; crates: number; notKnown: string[] };

describe('which licences go with the AGPL', () => {
  it('takes the permissive ones, and the copyleft ones the GPL’s version 3 takes', () => {
    for (const l of ['MIT', 'Apache-2.0', 'ISC', 'BSD-3-Clause', 'MPL-2.0', 'GPL-3.0-or-later', 'AGPL-3.0-or-later', 'Unicode-3.0']) expect(agplTakes(l), l).toEqual({ ok: true, unknown: [] });
  });

  it('takes a choice when one of it goes, and a sum only when all of it does', () => {
    expect(agplTakes('EPL-2.0 OR GPL-3.0-or-later').ok).toBe(true);
    expect(agplTakes('(BSD-3-Clause OR GPL-2.0)').ok).toBe(true);
    expect(agplTakes('(MIT OR Apache-2.0) AND Unicode-3.0').ok).toBe(true);
    expect(agplTakes('MIT AND OpenSSL')).toEqual({ ok: false, unknown: ['OpenSSL'] });
    expect(agplTakes('EPL-2.0 OR CDDL-1.0')).toEqual({ ok: false, unknown: ['EPL-2.0', 'CDDL-1.0'] });
    expect(agplTakes('MIT OR (EPL-2.0 AND CDDL-1.0)').ok).toBe(true);
  });

  it('reads Cargo’s older A/B as a choice, and an exception as its licence', () => {
    expect(agplTakes('MIT/Apache-2.0').ok).toBe(true);
    expect(agplTakes('Apache-2.0 / MIT').ok).toBe(true);
    expect(agplTakes('Apache-2.0 WITH LLVM-exception').ok).toBe(true);
    expect(agplTakes('GPL-2.0-only WITH Classpath-exception-2.0')).toEqual({ ok: false, unknown: ['GPL-2.0-only WITH Classpath-exception-2.0'] });
  });

  it('does not know a licence that is not one, or not said', () => {
    expect(agplTakes('GPL-2.0-only')).toEqual({ ok: false, unknown: ['GPL-2.0-only'] });
    expect(agplTakes('SEE LICENSE IN LICENSE.txt').ok).toBe(false);
    expect(agplTakes('UNLICENSED')).toEqual({ ok: false, unknown: ['UNLICENSED'] });
    expect(agplTakes(undefined)).toEqual({ ok: false, unknown: ['not said'] });
    expect(agplTakes('MIT OR')).toEqual({ ok: false, unknown: ['MIT OR'] });
    expect(agplTakes('(MIT')).toEqual({ ok: false, unknown: ['(MIT'] });
  });
});

describe('a package whose package.json says no licence', () => {
  const licenceByText = byText as (files: string[]) => string | undefined;
  const at = mkdtempSync(join(tmpdir(), 'kuraa-licence-'));
  afterAll(() => rmSync(at, { recursive: true, force: true }));
  const MIT = readFileSync(join(import.meta.dirname, '../../../dev/scripts/licences/MIT.txt'), 'utf8');
  const file = (name: string, text: string) => (writeFileSync(join(at, name), text), join(at, name));

  it('has the one its own file is, whoever’s it is and however its lines are broken', () => {
    const body = MIT.slice(MIT.indexOf('Permission is hereby'));
    expect(licenceByText([file('license', `The MIT License (MIT)\n\nCopyright (c) 2019-present Someone, Another\n\n${body.replace(/\n(?=\S)/g, ' ')}`)])).toBe('MIT');
  });

  it('has none where the file says more, or something else, or there is none', () => {
    expect(licenceByText([file('more', `${MIT}\nNot for use on Sundays.\n`)])).toBeUndefined();
    expect(licenceByText([file('other', 'All rights reserved.\n')])).toBeUndefined();
    expect(licenceByText([])).toBeUndefined();
  });
});

describe('the list a copy carries', () => {
  it('has Kuraa’s licence, what the build says it carries, the page’s faces and the packages from npm', () => {
    const made = licencesText({ for: 'server', platform: 'linux-x64', carried: [{ name: 'A program', licence: 'MIT', about: 'Carried as built.', where: 'native/a-program.LICENSE' }] });
    expect(made.text.startsWith('Kuraa ')).toBe(true);
    expect(made.text).toContain('the server for linux-x64');
    // Kuraa's own: the permission for app stores, and the AGPL's text.
    expect(made.text).toContain('Additional permission under GNU AGPL version 3 section 7');
    expect(made.text).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
    expect(made.text).toContain('A program (MIT)\n');
    expect(made.text).toContain('Its licences are in this copy: native/a-program.LICENSE.');
    expect(made.text).toContain('SIL OPEN FONT LICENSE');
    // What the editor and sync rest on, each with its licence's text.
    expect(made.npm).toBeGreaterThan(100);
    expect(made.text).toMatch(/\nprosemirror-model \d[^\n]* \(MIT\)/);
    expect(made.text).toMatch(/\nyjs \d[^\n]* \(MIT\)/);
    // Not what only builds or tests Kuraa.
    expect(made.text).not.toMatch(/\n(vitest|eslint|typescript|@playwright\/test) \d/);
    // No program of its own named: no crates.
    expect(made.crates).toBe(0);
    // A text given once is named where it would come again.
    expect(made.text).toMatch(/: the same text as .+'s LICEN[CS]E/);
    // The same each time it is made.
    expect(licencesText({ for: 'server', platform: 'linux-x64', carried: [{ name: 'A program', licence: 'MIT', about: 'Carried as built.', where: 'native/a-program.LICENSE' }] }).text).toBe(made.text);
  });
});
