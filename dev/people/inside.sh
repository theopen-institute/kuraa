#!/bin/bash
# Inside the people sim's container (people.mjs puts the checkout in /work/src first): the checkout's dependencies for
# Linux, kept in the volume between runs; then the world, with the arguments given.
set -euo pipefail
cd /work/src
# Installed again only where what is to be installed has changed: pnpm asks the registry about every package each time, and
# a run must not wait on the internet. The libgit2 an install puts in place is what sources.json pins.
want=$( (cat pnpm-lock.yaml pnpm-workspace.yaml core/git-native/build/sources.json; find . \( -name node_modules -o -name test-results \) -prune -o -name package.json -print | sort | xargs cat) | sha256sum)
if [ "$(cat /work/installed 2>/dev/null)" != "$want" ]; then
  echo "people: installing dependencies for Linux…"
  if ! pnpm install --frozen-lockfile --prefer-offline > /out/install.log 2>&1; then
    tail -20 /out/install.log
    exit 1
  fi
  # Put in place here: pnpm runs no script of ours where no package has changed.
  node core/git-native/build/use-pin.mjs
  echo "$want" > /work/installed
fi
rm -rf /sim && mkdir -p /sim
# What uses the machine's memory, every ten seconds: a machine with none left stands still and can say nothing by then.
(while sleep 10; do
  echo "$(date -u +%T) $(free -m | awk '/^Mem/ { print "free " $7 " of " $2 " MB" } /^Swap/ { print "swapped " $3 " MB" }' | paste -sd ' ')"
  ps -eo rss,etimes,args --sort=-rss | awk 'NR > 1 && NR < 10 { printf "  %5d MB %6d s  ", $1 / 1024, $2; for (i = 3; i < 12 && i <= NF; i++) printf "%s ", substr($i, 1, 60); print "" }'
done) > /out/memory.log 2>&1 &
exec node --import tsx dev/people/world.ts "$@"
