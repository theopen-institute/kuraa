// pak, pinned (0136): the sums pins.json has, and the script the image's build
// runs, here with stand-ins for R, curl and the rest, so that what it is handed
// can be wrong. Nothing is downloaded.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INSTALL_PAK, PAK_SOURCE, PAK_VERSION, pakBuild, pakSums } from '../src/pak.js';
import { imageRecipe } from '../src/index.js';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

describe('pak as pinned', () => {
  it('pins a release, its source and a build for the default image on both architectures', () => {
    expect(PAK_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(PAK_SOURCE).toBe(`pak_${PAK_VERSION}.tar.gz`);
    const lines = pakSums().trimEnd().split('\n');
    for (const line of lines) expect(line).toMatch(/^[0-9a-f]{64} {2}pak_[0-9.]+(_R-\d+-\d+_(x86_64|aarch64)-linux-gnu)?\.tar\.gz$/);
    expect(lines.some((l) => l.endsWith(`  ${PAK_SOURCE}`))).toBe(true);
    // rocker/tidyverse:4.5 is R 4.5.
    for (const arch of ['x86_64', 'aarch64']) expect(lines.some((l) => l.endsWith(`  ${pakBuild(arch, '4.5')}`)), arch).toBe(true);
  });

  it('is installed by the image as pinned, not from a repository whatever it holds', () => {
    const { containerfile, context } = imageRecipe(undefined, mkdtempSync(join(tmpdir(), 'kuraa-pak-')));
    expect(containerfile).toContain('COPY pak.sha256 install-pak.sh /tmp/kuraa-pak/\nRUN sh /tmp/kuraa-pak/install-pak.sh && rm -rf /tmp/kuraa-pak\n');
    expect(containerfile).not.toContain('install.packages("pak"');
    expect(context).toEqual({ 'pak.sha256': pakSums(), 'install-pak.sh': INSTALL_PAK });
  });
});

/**
 * The build's script, run with stand-ins: R says it is `r`, the machine `arch`;
 * curl hands over `build`, `source` or `archive` as the address is pak's
 * repository, CRAN's or CRAN's Archive (none given: it fails). What R CMD
 * INSTALL was given, and the exit status.
 */
function install(o: { r?: string; arch?: string; build?: string; source?: string; archive?: string }): { status: number | null; installed: string[]; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-pak-'));
  const bin = join(dir, 'bin');
  const work = join(dir, 'work');
  mkdirSync(bin);
  mkdirSync(work);
  const tool = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  tool('Rscript', `printf %s '${o.r ?? '4-5'}'`);
  tool('uname', `echo '${o.arch ?? 'aarch64'}'`);
  tool('R', `echo "$3" >> '${join(dir, 'installed')}'`);
  // libcurl's headers are there: nothing is installed on this computer.
  tool('curl-config', 'exit 0');
  tool('apt-get', 'exit 1');
  // curl -fsSL -o <file> <url>
  tool('curl', [
    'out=$3; url=$4',
    'case "$url" in',
    `  https://r-lib.github.io/p/pak/stable/linux-gnu/*) body='${o.build ?? ''}';;`,
    `  https://cloud.r-project.org/src/contrib/Archive/pak/*) body='${o.archive ?? ''}';;`,
    `  https://cloud.r-project.org/src/contrib/*) body='${o.source ?? ''}';;`,
    '  *) exit 3;;',
    'esac',
    '[ -n "$body" ] || exit 22',
    'printf %s "$body" > "$out"',
  ].join('\n'));
  writeFileSync(join(work, 'install-pak.sh'), INSTALL_PAK);
  writeFileSync(join(work, 'pak.sha256'), `${sha256('the build')}  ${pakBuild('aarch64', '4.5')}\n${sha256('the source')}  ${PAK_SOURCE}\n`);
  const run = spawnSync('sh', [join(work, 'install-pak.sh')], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' });
  const installed = existsSync(join(dir, 'installed')) ? readFileSync(join(dir, 'installed'), 'utf8').trim().split('\n') : [];
  return { status: run.status, installed, out: run.stdout + run.stderr };
}

describe("the image's pak install", () => {
  it("installs pak's own build for this R and architecture, its sum checked", () => {
    expect(install({ build: 'the build', source: 'the source' })).toMatchObject({ status: 0, installed: [pakBuild('aarch64', '4.5')] });
  });

  it('builds the source where the build is gone, or is not what was pinned, or there is none for this R', () => {
    expect(install({ source: 'the source' })).toMatchObject({ status: 0, installed: [PAK_SOURCE] });
    expect(install({ build: 'another build', source: 'the source' })).toMatchObject({ status: 0, installed: [PAK_SOURCE] });
    expect(install({ r: '4-9', build: 'the build', source: 'the source' })).toMatchObject({ status: 0, installed: [PAK_SOURCE] });
    // Once CRAN has moved it to its Archive.
    expect(install({ archive: 'the source' })).toMatchObject({ status: 0, installed: [PAK_SOURCE] });
  });

  it('installs nothing that is not what was pinned, and stops the build', () => {
    const wrong = install({ build: 'another build', source: 'another source' });
    expect(wrong.status).not.toBe(0);
    expect(wrong.installed).toEqual([]);
    expect(install({}).installed).toEqual([]);
    expect(install({}).status).not.toBe(0);
  });
});
