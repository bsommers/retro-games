#!/usr/bin/env bash
# The CI gate for this game. The hosted workflow runs this same file, so run it on your machine first:
# green here means green there, and it costs no hosted minutes.
#   tools/ci.sh                  full gate: install, typecheck, test, build, smoke
#   tools/ci.sh --quick          typecheck and unit tests only (no install, no browser)
#   tools/ci.sh --node 24        run under that Node version; a list (22,24,26) runs the gate once for each
#   tools/ci.sh --clean          run in a fresh copy of the files git would commit, as a hosted checkout sees them
#   tools/ci.sh test smoke       only the named stages, in that order
# Stages: install typecheck test build smoke.
# --node uses the node on PATH when it already is that version, and otherwise looks under $NVM_DIR (~/.nvm).
# The hosted workflow uses Node 24 and software rendering, so its closest local copy is
#   SMOKE_GPU=swiftshader tools/ci.sh --clean --node 24
# Output: one line per stage; each stage's full output goes to <repo>/out/<game>-ci/. CI_VERBOSE=1 prints
# everything instead (the hosted run always does).
# Exit codes: 0 every stage passed, 1 a stage failed, 2 the gate could not start (nothing was checked).
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
root="$(cd "$here/.." && pwd)"
game="$(basename "$here")"

die() { echo "ci: $* (nothing was checked)" >&2; exit 2; }

stages="" nodes="" clean=0
while [ $# -gt 0 ]; do
  case "$1" in
    --quick) stages="typecheck test" ;;
    --clean) clean=1 ;;
    --node)
      [ $# -ge 2 ] || die "--node needs a version, for example --node 24"
      nodes="${2//,/ }"
      shift
      ;;
    -h | --help)
      awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
      exit 0
      ;;
    install | typecheck | test | build | smoke) stages="$stages $1" ;;
    *) die "unknown argument '$1', see --help" ;;
  esac
  shift
done
stages="${stages# }"
stages="${stages:-install typecheck test build smoke}"
if [ "$clean" = 1 ]; then
  case " $stages " in *" install "*) ;; *) stages="install $stages" ;; esac
fi

# One PATH prefix per requested Node version. An empty prefix means "the node already on PATH".
prefixes=()
if [ -z "$nodes" ]; then
  command -v node >/dev/null || die "no node on PATH"
  prefixes=("")
else
  for want in $nodes; do
    want="${want#v}"
    if command -v node >/dev/null && [[ "$(node -p 'process.versions.node')." == "$want".* ]]; then
      prefixes+=("")
      continue
    fi
    bin="$(printf '%s\n' "${NVM_DIR:-$HOME/.nvm}"/versions/node/v"$want".*/bin | sort -V | tail -n 1)"
    [ -x "$bin/node" ] || die "Node $want is not on PATH and not under ${NVM_DIR:-$HOME/.nvm}"
    prefixes+=("$bin")
  done
fi

work=""
finish() {
  local rc=$?
  if [ -n "$work" ]; then
    if [ "$rc" = 0 ]; then rm -rf "$work"; else echo "ci: the copy is kept at $work" >&2; fi
  fi
}
trap finish EXIT
if [ "$clean" = 1 ]; then
  git -C "$root" rev-parse --git-dir >/dev/null 2>&1 || die "--clean needs a git checkout"
  work="$(mktemp -d "${TMPDIR:-/tmp}/ci-$game.XXXXXX")"
  # Tracked files plus new ones that are not ignored: what a commit made now would contain.
  (cd "$root" && git ls-files -z --cached --others --exclude-standard -- "$game" tools) |
    while IFS= read -r -d '' f; do
      [ -e "$root/$f" ] || continue
      mkdir -p "$work/$(dirname "$f")"
      cp -p "$root/$f" "$work/$f"
    done
  root="$work"
  here="$work/$game"
else
  case " $stages " in
    *" install "*) ;;
    *) [ -d "$here/node_modules" ] || die "no node_modules in $game, run 'tools/ci.sh install' first" ;;
  esac
fi

hosted=0 stream=0
if [ "${GITHUB_ACTIONS:-}" = true ]; then hosted=1 stream=1; fi
if [ "${CI_VERBOSE:-0}" = 1 ]; then stream=1; fi
logs="$root/out/$game-ci"
mkdir -p "$logs"
cd "$here"

run_stage() {
  case "$1" in
    install) npm ci --no-audit --no-fund ;;
    typecheck) npm run typecheck ;;
    test) npm test ;;
    build) npm run build ;;
    smoke) npm run smoke ;;
  esac
}

gate() { # gate <node version>: every stage in order, stopping at the first failure
  local ver="$1" s start rc log
  for s in $stages; do
    start=$SECONDS
    if [ "$stream" = 1 ]; then
      if [ "$hosted" = 1 ]; then echo "::group::$s"; fi
      if run_stage "$s"; then rc=0; else rc=$?; fi
      if [ "$hosted" = 1 ]; then echo "::endgroup::"; fi
    else
      log="$logs/$ver-$s.log"
      if run_stage "$s" >"$log" 2>&1; then rc=0; else rc=$?; fi
      if [ "$rc" != 0 ]; then
        tail -n 40 "$log"
        echo "ci: full output in $log"
      fi
    fi
    if [ "$rc" != 0 ]; then
      echo "ci: FAIL $game: $s on node $ver (exit $rc)"
      return 1
    fi
    printf 'ci: ok   %-9s node %s  %ss\n' "$s" "$ver" "$((SECONDS - start))"
  done
}

where="this checkout"
if [ "$clean" = 1 ]; then where="a clean copy"; fi
for prefix in "${prefixes[@]}"; do
  if ! (
    if [ -n "$prefix" ]; then PATH="$prefix:$PATH"; fi
    gate "$(node -v)"
  ); then exit 1; fi
done
echo "ci: PASS $game: $stages in $where, ${SECONDS}s"
