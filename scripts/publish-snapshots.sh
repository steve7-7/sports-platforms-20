#!/usr/bin/env bash
#
# Publish the fetched mirror files to the `sports-snapshots` branch.
#
# Two rules shape this:
#
#   1. Files this run did not fetch must survive. A news feed that returned
#      nothing today keeps yesterday's stories, and the mirror keeps files from
#      runs that were interrupted. The refresh job only writes what the provider
#      answered for, so wholesale replacement would quietly shred the mirror.
#
#   2. The branch holds data, nothing else. It previously carried a full copy of
#      the app (client/, server/, supabase/, package.json and .env) because the
#      old publish action laid files into the repo instead of replacing it. The
#      repository is public, so that copy was readable by anyone. Every run now
#      rebuilds the branch from JSON data files only, which cleans it up as a
#      side effect and keeps it clean.
#
# Usage: publish-snapshots.sh <message> [--force]
#   Reads $GITHUB_TOKEN and $GITHUB_REPOSITORY, writes from ./.snapshots.
set -euo pipefail

MSG="${1:-snapshot: refresh}"
MODE="${2:-}"

if [ -z "${GITHUB_TOKEN:-}" ] || [ -z "${GITHUB_REPOSITORY:-}" ]; then
  echo "GITHUB_TOKEN / GITHUB_REPOSITORY not set — nothing to publish"
  exit 0
fi

if [ -z "$(ls -A .snapshots 2>/dev/null)" ]; then
  echo "nothing fetched — leaving the mirror untouched"
  exit 0
fi

git config --global user.name  'snapshot-bot'
git config --global user.email 'snapshot-bot@users.noreply.github.com'
remote="${SNAPSHOT_PUSH_REMOTE:-https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git}"

WORK=/tmp/mirror
rm -rf "$WORK"
# A re-run (or a previous failure) leaves this worktree registered, which makes
# `worktree add` refuse the path. Prune before reusing it.
git worktree prune 2>/dev/null || true

# Start from the current mirror if it exists, so untouched files carry forward.
if git fetch --depth=1 origin sports-snapshots 2>/dev/null; then
  git worktree add --detach "$WORK" FETCH_HEAD >/dev/null
else
  mkdir -p "$WORK"
  echo "no mirror yet — creating it"
fi

# Keep every JSON file at the branch root — that namespace is the app's mirror
# (`live-matches`, `leagues`, `news-<feed>`, `standings-<id>-<season>`,
# `basketball-*`, `box-score-*`, `events-*`, and so on; every feed reads its own
# file and nothing else). Drop everything else, which is the app source the
# branch should never have had. JSON this run does not fetch is still kept: the
# refresh job only writes what the provider answered for, and a fetch of one
# feed must never delete another feed's fallback.
# Repository manifests are JSON too, and they are not data. Keeping them would
# leave the branch half-cleaned and still carrying build config.
PRESERVE=/tmp/mirror-preserve
rm -rf "$PRESERVE" && mkdir -p "$PRESERVE"
find "$WORK" -maxdepth 1 -type f -name '*.json' \
  ! -name 'package.json' \
  ! -name 'package-lock.json' \
  ! -name 'tsconfig.json' \
  ! -name 'components.json' \
  -exec cp {} "$PRESERVE/" \;
echo "carried forward $(ls -1 "$PRESERVE" | wc -l) existing data files"

find "$WORK" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp "$PRESERVE"/*.json "$WORK"/ 2>/dev/null || true

# Overlay this run's files. `write()` only ever produces root-level *.json, so
# this cannot reintroduce a stray directory.
cp .snapshots/*.json "$WORK"/

cd "$WORK"
git add -A
if git diff --cached --quiet; then
  echo "mirror unchanged — nothing to publish"
  exit 0
fi

git commit -q -m "$MSG"
if [ "$MODE" = "--force" ]; then
  # The full refresh rebuilds the whole tree, so a rewritten history is fine.
  git checkout -q --orphan mirror-update
  git commit -q -m "$MSG" --allow-empty
  git push --force "$remote" mirror-update:sports-snapshots
else
  git push "$remote" HEAD:refs/heads/sports-snapshots
fi
echo "published: $MSG"
