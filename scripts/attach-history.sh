#!/usr/bin/env bash
# Attach the delivered history in place, keeping all working tree files.
set -euo pipefail
cd "$(dirname "$0")/.."
bundle="$PWD/paper-digest-history.bundle"
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  echo '已有 Git 历史，请用 git fetch ./paper-digest-history.bundle main 导入并检查。' >&2
  exit 1
fi
if [[ -e .git ]] && ! git rev-parse --git-dir >/dev/null 2>&1 && [[ -n "$(ls -A .git)" ]]; then
  echo '请先检查现有 .git 目录。' >&2
  exit 1
fi
git bundle list-heads "$bundle" refs/heads/main | grep -q ' refs/heads/main$'
git init -b main
if ! git diff --cached --quiet; then
  echo '索引已有暂存改动，请先检查。' >&2
  exit 1
fi
git bundle verify "$bundle"
git fetch "$bundle" refs/heads/main
git reset --mixed FETCH_HEAD
git status --short --branch
