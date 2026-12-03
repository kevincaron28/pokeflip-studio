#!/usr/bin/env bash
# One shop-checker pass. Started by cardstead-checker.service (user cardstead). At most once an hour, moves the code to
# the newest checker release tag (checker-vX.Y.Z; never a branch, so a push to main does not run here), in a shallow,
# sparse copy (only the checker files), then runs one pass. Secrets come from the EnvironmentFile and are never printed.
set -euo pipefail
APP=/opt/cardstead-checker/app
stamp="$APP/.git/cardstead-update-check"
if [ ! -f "$stamp" ] || [ $(( $(date +%s) - $(stat -c %Y "$stamp") )) -gt 3600 ]; then
  touch "$stamp"
  tag=$(git -C "$APP" ls-remote --tags origin 'checker-v*' 2>/dev/null | sed -n 's#^[0-9a-f]\{40\}[[:space:]]*refs/tags/\(checker-v[0-9]*\.[0-9]*\.[0-9]*\)$#\1#p' | sort -V | tail -n 1 || true)
  if [ -z "$tag" ]; then echo "code update skipped (no checker release tag yet)"
  elif git -C "$APP" fetch -q --depth 1 origin "+refs/tags/$tag:refs/tags/$tag"; then git -C "$APP" reset -q --hard "refs/tags/$tag^{commit}"
  else echo "code update skipped (fetch failed)"; fi
fi
exec node "$APP/deploy/shop-checker/run.mjs"
