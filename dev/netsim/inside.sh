#!/bin/bash
# Inside the sim's container (netsim.mjs puts the checkout in /work/src first): the checkout's dependencies, for
# Linux, kept in the volume between runs; then the runner, with the arguments given.
set -euo pipefail
cd /work/src
echo "netsim: installing dependencies for Linux (quick once they are)…"
if ! pnpm install --frozen-lockfile --prefer-offline > /out/install.log 2>&1; then
  tail -20 /out/install.log
  exit 1
fi
exec node --import tsx dev/netsim/run.ts "$@"
