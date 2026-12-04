#!/bin/sh
# The Bare investigation's measurements on Linux, in a container (Podman's VM on a Mac: Linux arm64), from the
# branch as archived (git archive HEAD > kuraa.tar):
#   podman run --rm -v <a folder with kuraa.tar and this script>:/in -v kuraa-bare-work:/work docker.io/library/node:24-bookworm sh /in/linux.sh [steps]
# steps: install, measure, micro, start, bench (default: all, in that order).
set -e
steps="${*:-install measure micro start bench}"
say() { echo "== $* ($(date +%T), load $(cut -d' ' -f1 /proc/loadavg), $(nproc) cpus, $(free -m | awk '/Mem:/{print $2}') MB)"; }
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
corepack enable
for step in $steps; do
  case "$step" in
    install)
      say install
      rm -rf /work/kuraa && mkdir -p /work/kuraa && cd /work/kuraa && tar xf /in/kuraa.tar
      export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
      corepack enable
      pnpm install --frozen-lockfile 2>&1 | tail -15
      ls packages/git-native/native packages/git-native/prebuilds
      ;;
    measure) say measure; cd /work/kuraa && pnpm exec tsx packages/host-bare/measure.ts --rounds 3 ;;
    micro) say micro; cd /work/kuraa && pnpm exec tsx packages/host-bare/profile.ts micro --runs 3 ;;
    start) say start; cd /work/kuraa && pnpm exec tsx packages/host-bare/profile.ts start --runs 7 --no-build ;;
    bench) say bench; cd /work/kuraa && pnpm exec tsx packages/host-bare/profile.ts bench --no-build --no-watch && pnpm exec tsx packages/host-bare/profile.ts bench --no-build ;;
  esac
done
say done
