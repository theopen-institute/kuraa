// pak, pinned (0136): installed as the R image is built, the release pins.json
// names, each file checked against its SHA-256 there before it is used. It was
// installed from pak's "stable" repository, which is whatever pak released
// last.
//
// pak's own repository has a build of it for each R version and architecture,
// ready to install (as before); but only of its latest release, so once pak
// has released another, or for an R it has no build for, the source is taken
// from CRAN, which keeps every release (moving it to its Archive when the next
// comes), and built: a minute or two more, with libcurl's headers added where
// the image lacks them. A file whose sum is not the one pinned is never
// installed: a build that is not is passed over for the source, and a source
// that is not stops the image's build.
import { APT_UPDATE } from '@kuraa-writer/run-kit';
import pins from './pins.json' with { type: 'json' };

const pak = pins.pak as { version: string; source: { file: string; sha256: string }; binaries: Record<string, Record<string, string>> };

/** The pak release installed, and its source's file. */
export const PAK_VERSION = pak.version;
export const PAK_SOURCE = pak.source.file;

/** The file pak's repository has for an architecture (as `uname -m` names it) and R version (`4.5`). */
export const pakBuild = (arch: string, r: string): string => `pak_${PAK_VERSION}_R-${r.replace('.', '-')}_${arch}-linux-gnu.tar.gz`;

/** What pins.json pins, as sha256sum checks it: each build, and the source. */
export function pakSums(): string {
  const lines = Object.entries(pak.binaries).flatMap(([arch, builds]) => Object.entries(builds).map(([r, sum]) => `${sum}  ${pakBuild(arch, r)}`));
  return `${[...lines, `${pak.source.sha256}  ${pak.source.file}`].join('\n')}\n`;
}

/** Run in the image's build, beside pak.sha256 (pakSums). */
export const INSTALL_PAK = `# pak ${PAK_VERSION}, as pins.json pins it (0136): see pak.ts.
set -eu
cd "$(dirname "$0")"
r=$(Rscript -e 'cat(R.version$major, sub("[.].*", "", R.version$minor), sep = "-")')
arch=$(uname -m)
build="pak_${PAK_VERSION}_R-\${r}_\${arch}-linux-gnu.tar.gz"
source="${PAK_SOURCE}"
# Whether a file is pinned (its line of pak.sha256) and is what it pins.
pinned() { awk -v f="$1" '$2 == f' pak.sha256 | grep -q .; }
checked() { awk -v f="$1" '$2 == f' pak.sha256 | sha256sum -c -; }
if pinned "$build" \\
  && curl -fsSL -o "$build" "https://r-lib.github.io/p/pak/stable/linux-gnu/$arch/$build" \\
  && checked "$build"; then
  R CMD INSTALL "$build"
else
  echo "No build of pak ${PAK_VERSION} for R $r on $arch to be had: building it from its source"
  pinned "$source"
  curl -fsSL -o "$source" "https://cloud.r-project.org/src/contrib/$source" \\
    || curl -fsSL -o "$source" "https://cloud.r-project.org/src/contrib/Archive/pak/$source"
  checked "$source"
  if ! command -v curl-config >/dev/null; then
    ${APT_UPDATE}
    apt-get install -y --no-install-recommends libcurl4-openssl-dev && rm -rf /var/lib/apt/lists/*
  fi
  R CMD INSTALL "$source"
fi
`;
