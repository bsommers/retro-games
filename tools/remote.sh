#!/usr/bin/env bash
# Mirror this repo to a build host and run a command there, then pull `out/` back.
#   tools/remote.sh "cd santashollow && npm run verify"
# The target comes from $RG_REMOTE or the first line of an untracked `.remote` file at the repo root,
# in rsync form: user@host:path/to/mirror . Nothing host-specific is stored in the repo.
# RG_REMOTE_SSH_OPTS adds ssh options (default: batch mode, 8 s connect timeout).
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="${RG_REMOTE:-$( [ -f "$root/.remote" ] && head -n1 "$root/.remote" || true )}"
if [ -z "$target" ]; then echo "remote.sh: set RG_REMOTE=user@host:path or write it to .remote" >&2; exit 2; fi
host="${target%%:*}"; dir="${target#*:}"
ssh_opts="${RG_REMOTE_SSH_OPTS:--o BatchMode=yes -o ConnectTimeout=8}"
# shellcheck disable=SC2086
rsync -a --delete -e "ssh $ssh_opts" \
  --exclude .git --exclude node_modules --exclude dist --exclude out --exclude .remote \
  "$root/" "$host:$dir/"
set +e
# shellcheck disable=SC2086,SC2029
ssh $ssh_opts "$host" "cd '$dir' && $*"
code=$?
set -e
mkdir -p "$root/out"
# shellcheck disable=SC2086
rsync -a -e "ssh $ssh_opts" --exclude '.shot-profiles' "$host:$dir/out/" "$root/out/" 2>/dev/null || true
exit $code
