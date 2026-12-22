#!/usr/bin/env bash
# Run a command for this game on the build host (mirror the repo, run, pull the repo-level out/ back).
#   tools/on-host.sh "npm run verify"
#   tools/on-host.sh "node tools/sheet.ts"        # anything written under ../out/ comes back to this machine
# Every call shares one ssh connection, so several workers can use it at the same moment.
# Needs the repo's `.remote` file (see ../tools/remote.sh).
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
root="$(cd "$here/.." && pwd)"
mkdir -p "$root/out"
if [ -z "${RG_REMOTE_SSH_OPTS:-}" ]; then
  RG_REMOTE_SSH_OPTS="-o BatchMode=yes -o ConnectTimeout=8"
  # A Unix socket path is limited to about 104 bytes and ssh appends 17 more while it connects.
  sock="$root/out/.cm-%C"
  if [ "$(( ${#root} + 9 + 40 + 17 ))" -lt 104 ]; then
    RG_REMOTE_SSH_OPTS="$RG_REMOTE_SSH_OPTS -o ControlMaster=auto -o ControlPath=$sock -o ControlPersist=300"
  fi
  export RG_REMOTE_SSH_OPTS
fi
exec "$root/tools/remote.sh" "cd '$(basename "$here")' && $*"
