#!/usr/bin/env bash
# Run a command on the build host when it answers, on this machine when it does not.
#   tools/run.sh "cd santashollow && npm run verify"
# Tries tools/remote.sh once with the default ssh options and once with -6. A failed connection is
# remembered for RG_REMOTE_BACKOFF seconds (default 600) so a flaky host is not hammered; the command then
# runs locally from the repo root and the first line of output says so.
set -uo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
stamp="$root/out/.remote-down"
backoff="${RG_REMOTE_BACKOFF:-600}"
mkdir -p "$root/out"
has_target=0
if [ -n "${RG_REMOTE:-}" ] || [ -f "$root/.remote" ]; then has_target=1; fi
recent_fail=0
if [ -f "$stamp" ]; then
  age=$(( $(date +%s) - $(stat -c %Y "$stamp" 2>/dev/null || stat -f %m "$stamp") ))
  if [ "$age" -lt "$backoff" ]; then recent_fail=1; fi
fi
if [ "$has_target" = 1 ] && [ "$recent_fail" = 0 ] && [ "${RG_LOCAL:-0}" != 1 ]; then
  target="${RG_REMOTE:-$(head -n1 "$root/.remote")}"
  host="${target%%:*}"
  for opts in "-o BatchMode=yes -o ConnectTimeout=8" "-6 -o BatchMode=yes -o ConnectTimeout=8"; do
    # shellcheck disable=SC2086
    if ssh $opts "$host" true 2>/dev/null; then
      rm -f "$stamp"
      RG_REMOTE_SSH_OPTS="$opts" exec "$root/tools/remote.sh" "$@"
    fi
  done
  touch "$stamp"
fi
echo "[run] build host not used (unreachable, backing off, or not configured): running locally" >&2
cd "$root" && bash -c "$*"
