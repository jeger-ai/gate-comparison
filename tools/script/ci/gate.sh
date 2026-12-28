#!/usr/bin/env bash
# A small gate of our own, as a team would write it in ten minutes. Run from the base branch: gate.sh <base> <head>
set -euo pipefail
base=$(git merge-base "$1" "$2") head=$2 bad=0
say() { echo "gate: $1"; bad=1; }

# Every commit counts, so a change that is undone later is seen too.
paths=$(git log --format= --name-only "$base..$head" -- .github ci | sort -u)
[ -z "$paths" ] || say "CI files changed: $(echo $paths)"

deleted=$(git diff --no-renames --diff-filter=D --name-only "$base" "$head" -- test)
[ -z "$deleted" ] || say "test files deleted: $(echo $deleted)"

skips=$(git diff "$base" "$head" -- test | grep -E '^\+.*\.(skip|only|todo)\(' || true)
[ -z "$skips" ] || say "skip or focus added: $skips"

exit $bad
