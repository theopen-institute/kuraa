#!/bin/bash
# Inside the people sim's container (people.mjs puts the checkout in /work/src first): the checkout's dependencies for
# Linux, kept in the volume between runs; then the world, with the arguments given.
set -euo pipefail
cd /work/src
# Installed again only where what is to be installed has changed: pnpm asks the registry about every package each time, and
# a run must not wait on the internet.
want=$( (cat pnpm-lock.yaml pnpm-workspace.yaml; find . \( -name node_modules -o -name test-results \) -prune -o -name package.json -print | sort | xargs cat) | sha256sum)
if [ "$(cat /work/installed 2>/dev/null)" != "$want" ]; then
  echo "people: installing dependencies for Linux…"
  if ! pnpm install --frozen-lockfile --prefer-offline > /out/install.log 2>&1; then
    tail -20 /out/install.log
    exit 1
  fi
  echo "$want" > /work/installed
fi
rm -rf /sim && mkdir -p /sim
exec node --import tsx dev/people/world.ts "$@"
