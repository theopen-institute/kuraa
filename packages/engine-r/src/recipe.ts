// The container image the R engine runs in (for environments that build images).
// Built from: a base (the starter set: rocker/tidyverse by default, or what the
// workspace names), the system libraries ragg needs to draw plots, the driver's
// packages and pak, then what the workspace asks for in .kuraa/run.json and the
// system libraries its package installs added. Names are validated so they
// cannot smuggle in commands.
//
// A workspace may name only a base image the operator allows (the engine's
// option `images`, from --r-image; the default image always): an image is code.
// Its ENTRYPOINT is overridden where it runs, but its ONBUILD instructions run
// when the image is built, with the network, so allow only images you trust.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { APT_UPDATE, type ImageRecipe } from '@kuraa-writer/run-kit';
import { readWorkspaceFileSync } from '@kuraa-writer/run-kit/node';
import { MANIFEST, readManifest } from './packages.js';
import { checkedLock } from './renv-lock.js';
import { INSTALL_PAK, pakSums } from './pak.js';
import pins from './pins.json' with { type: 'json' };

/**
 * The starter set: R with the tidyverse (and the system libraries most packages
 * need), pinned by the digest of its multi-architecture index (pins.json), so
 * that what is published under its tag next is not taken unseen (0136).
 */
export const DEFAULT_IMAGE = pins.image;
/** Its name without the digest: a workspace naming it so (as before it had one) is given the pinned image. */
const DEFAULT_NAME = DEFAULT_IMAGE.slice(0, DEFAULT_IMAGE.indexOf('@'));
// Never starting with '-', so a name cannot pass for an option to apt-get or install2.r.
const NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
const IMAGE = /^[A-Za-z0-9./:@_-]+$/;

interface Requirements { image?: unknown; packages?: unknown; system?: unknown; renv?: unknown }

/** The operator's options for the R engine. */
export interface ROptions {
  /** Base images a workspace may name in .kuraa/run.json, besides the default. */
  images?: string[];
}

/**
 * Typst, for PDFs without a TeX installation of several gigabytes: the one
 * RStudio's Quarto brings (rocker/tidyverse has it), else a pinned release,
 * checked against its checksum.
 */
const TYPST_VERSION = '0.14.2';
const TYPST_SHA256: Record<string, string> = {
  x86_64: 'a6044cbad2a954deb921167e257e120ac0a16b20339ec01121194ff9d394996d',
  aarch64: '491b101aa40a3a7ea82a3f8a6232cabb4e6a7e233810082e5ac812d43fdcd47a',
};
const TYPST = [
  'RUN arch=$(uname -m); quarto=/usr/lib/rstudio-server/bin/quarto/bin/tools/$arch/typst; \\',
  '  if command -v typst >/dev/null; then :; \\',
  '  elif [ -x "$quarto" ]; then ln -s "$quarto" /usr/local/bin/typst; \\',
  '  else case "$arch" in ' + Object.entries(TYPST_SHA256).map(([a, sum]) => `${a}) sum=${sum};;`).join(' ') + ' *) echo "No Typst for $arch: PDFs need LaTeX"; exit 0;; esac; \\',
  `    curl -fsSL -o /tmp/typst.tar.xz https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-$arch-unknown-linux-musl.tar.xz \\`,
  '    && echo "$sum  /tmp/typst.tar.xz" | sha256sum -c - \\',
  '    && tar -xJf /tmp/typst.tar.xz -C /tmp && mv /tmp/typst-$arch-unknown-linux-musl/typst /usr/local/bin/typst \\',
  '    && rm -rf /tmp/typst.tar.xz /tmp/typst-$arch-unknown-linux-musl; fi',
].join('\n');

const names = (v: unknown, what: string): string[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && NAME.test(x))) throw new Error(`${what} must be a list of plain package names.`);
  return v as string[];
};

/**
 * A container image with R, the driver's packages, and what the workspace asks for.
 *
 * What the workspace asks to have installed (r.packages, r.system, r.renv) is
 * fetched from the network as the image is built, so it is taken only where
 * people may install packages (`allowInstalls`: the host's --allow-installs);
 * elsewhere a workspace that asks is refused, saying why, rather than run
 * without what it asked for (0136). The system libraries its package manifest
 * lists are left out there too, as its packages are: the manifest is a file of
 * the workspace's like any other.
 */
export function imageRecipe(requirements: unknown, workspace: string, options?: unknown, allowInstalls = false): ImageRecipe {
  const req = (requirements ?? {}) as Requirements;
  const named = req.image === undefined ? DEFAULT_IMAGE : String(req.image);
  if (!IMAGE.test(named)) throw new Error('.kuraa/run.json: r.image is not an image name.');
  // Any other name, with a digest or without, is taken as it is, where the host allows it.
  const image = named === DEFAULT_NAME ? DEFAULT_IMAGE : named;
  const allowed = [DEFAULT_IMAGE, ...((options as ROptions | undefined)?.images ?? [])];
  if (!allowed.includes(image)) {
    throw new Error(`.kuraa/run.json asks for the image ${image}, which this host does not allow. It allows ${allowed.join(', ')}; whoever runs the host can allow more with --r-image.`);
  }
  const packages = names(req.packages, '.kuraa/run.json: r.packages');
  const asked = names(req.system, '.kuraa/run.json: r.system');
  const renv = req.renv === true && existsSync(join(workspace, 'renv.lock'));
  if (!allowInstalls) {
    const wants = [...(packages.length ? ['packages (r.packages)'] : []), ...(asked.length ? ['system libraries (r.system)'] : []), ...(renv ? ['the packages of renv.lock (r.renv)'] : [])];
    if (wants.length) {
      throw new Error(`.kuraa/run.json asks for ${wants.join(' and ')} to be installed where code runs, and installing packages is turned off in this host’s Settings (Let documents install packages and download tools). Turn it on, or take that out of .kuraa/run.json, to run code here.`);
    }
  }
  // System libraries: what the workspace asks for, and what package installs added (its manifest).
  const system = allowInstalls ? [...new Set([...asked, ...names(readManifest(workspace).system, `${MANIFEST}: system`)])] : [];
  // System libraries ragg needs to draw plots, then the driver's packages.
  const lines = [
    `FROM ${image}`,
    // The package lists fetched whole, or tried again (APT_UPDATE, 0188): a mirror not reached left some old.
    `RUN ${APT_UPDATE} \\`,
    ' && apt-get install -y --no-install-recommends \\',
    `    ${['libfontconfig1-dev', 'libfreetype6-dev', 'libharfbuzz-dev', 'libfribidi-dev', 'libpng-dev', 'libtiff5-dev', 'libjpeg-dev', 'libwebp-dev', 'curl', 'xz-utils', ...system].join(' ')} \\`,
    ' && rm -rf /var/lib/apt/lists/*',
    `RUN install2.r --error --skipinstalled evaluate jsonlite knitr ragg rmarkdown ${packages.join(' ')}`.trimEnd(),
    // pak installs packages for the workspace (see packages.ts), with their system requirements known:
    // the release pins.json names, checked against its SHA-256 (pak.ts; 0136).
    'COPY pak.sha256 install-pak.sh /tmp/kuraa-pak/',
    'RUN sh /tmp/kuraa-pak/install-pak.sh && rm -rf /tmp/kuraa-pak',
    // Rendering documents (render.ts): pandoc (rocker's images other than r-ver have it), and Typst for PDFs.
    'RUN command -v pandoc >/dev/null || /rocker_scripts/install_pandoc.sh',
    TYPST,
  ];
  const context: Record<string, string> = { 'pak.sha256': pakSums(), 'install-pak.sh': INSTALL_PAK };
  if (renv) {
    // Its content, not a placeholder: sessions and the installer must build the same image. Never through a link (0037).
    // Not the file as it is, but what of it says which packages, from where a package may come (renv-lock.ts):
    // a lockfile can name any repository or remote, and the build has the network.
    context['renv.lock'] = checkedLock(readWorkspaceFileSync(workspace, 'renv.lock').toString('utf8'));
    lines.push(
      'COPY renv.lock /tmp/renv.lock',
      // From the image's own repositories, whatever a lockfile says of them.
      `RUN R -q -e 'install.packages("renv"); renv::restore(lockfile = "/tmp/renv.lock", library = .libPaths()[1], repos = getOption("repos"), prompt = FALSE)'`,
    );
  }
  return { containerfile: `${lines.join('\n')}\n`, context };
}
