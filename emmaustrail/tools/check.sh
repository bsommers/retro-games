#!/usr/bin/env bash
# Typecheck on the build host and print only the errors under the given path prefixes.
#   tools/check.sh src/content/events.ts src/content/ailments.ts
#   tools/check.sh                # every error in the project
# Prints "OK <prefixes>" when none of the errors touch those paths. Other modules may be half-written by
# someone else at the same moment, so errors outside your prefixes are not shown and are not your concern.
# Needs the repo's `.remote` file (see ../tools/remote.sh). Set CHECK_LOCAL=1 to run tsc on this machine instead.
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ "${CHECK_LOCAL:-0}" = "1" ]; then
  if [ ! -x "$here/node_modules/.bin/tsc" ]; then
    echo "check.sh: no local TypeScript (run 'npm ci' here first); nothing was checked" >&2; exit 2
  fi
  out="$(cd "$here" && node_modules/.bin/tsc --noEmit --pretty false 2>&1)"
else
  out="$("$here/tools/on-host.sh" "npx tsc --noEmit --pretty false" 2>&1)"
fi
case "$out" in *"rsync error"*|*"ssh: "*|*"remote.sh:"*|*"npm error"*|*"command not found"*)
  printf 'check.sh: could not run the typecheck; nothing was checked:\n%s\n' "$out" >&2; exit 2;; esac
if [ "$#" -eq 0 ]; then
  if [ -z "$out" ]; then echo "OK (whole project)"; exit 0; fi
  printf '%s\n' "$out"; exit 1
fi
pat="$(printf '^%s|' "$@")"; pat="${pat%|}"
hits="$(printf '%s\n' "$out" | grep -E "$pat" || true)"
if [ -z "$hits" ]; then echo "OK $*"; exit 0; fi
printf '%s\n' "$hits"; exit 1
