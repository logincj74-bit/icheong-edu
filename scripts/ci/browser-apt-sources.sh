#!/usr/bin/env bash
set -euo pipefail
# Browser libraries come from Ubuntu. The unrelated preinstalled Microsoft feed
# intermittently returns 403 and makes apt update fail before tests can start.
# Move only that feed out of the ephemeral runner's apt source directory.
# Ubuntu source signature verification stays enabled.
for source_file in /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources; do
  [[ -f "$source_file" ]] || continue
  if rg -q 'https?://packages\.microsoft\.com/' "$source_file"; then
    sudo mv "$source_file" "${RUNNER_TEMP:?}/$(basename "$source_file").browser-ci-disabled"
  fi
done
