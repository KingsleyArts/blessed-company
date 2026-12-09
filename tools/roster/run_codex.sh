#!/usr/bin/env bash
# Usage: tools/roster/run_codex.sh <kind> <parallel> id...   Runs Codex for art/roster/assets/<id>/prompt_<kind>.txt, N at a time.
# Skips an id whose <kind>_raw.png already exists. One retry on failure. Logs: art/roster/assets/<id>/codex_<kind>.log
kind=$1; par=$2; shift 2
CODEX="$(ls -t /c/Users/*/AppData/Local/OpenAI/Codex/bin/*/codex.exe | head -1)"
root="$(cd "$(dirname "$0")/../.." && pwd)"
one() {
  local id=$1 d="$root/art/roster/assets/$1"
  [ -f "$d/${kind}_raw.png" ] && { echo "$id skip"; return; }
  for try in 1 2; do
    (cd "$d" && timeout 900 "$CODEX" exec -s workspace-write --skip-git-repo-check $(cat attach_$kind.txt) -- - < prompt_$kind.txt > codex_$kind.log 2>&1)
    [ -f "$d/${kind}_raw.png" ] && { echo "$id $kind ok (try $try)"; return; }
  done
  echo "$id $kind FAILED"
}
export -f one; export kind CODEX root
printf '%s\n' "$@" | xargs -P "$par" -I{} bash -c 'one {}'
