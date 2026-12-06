#!/usr/bin/env bash
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"
head=$(git rev-parse HEAD)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/nmrc-react18.XXXXXXXX")
worktree="$tmp/worktree"
registered=0

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  if [[ "$registered" == 1 ]]; then
    if ! git -C "$root" worktree remove --force "$worktree"; then
      printf '\nCleanup failed; temporary worktree retained: %s\n' "$worktree" >&2
      exit 1
    fi
  fi
  rm -f "$tmp/changes.patch" "$tmp/package.json" "$tmp/package-lock.json"
  if ! rmdir "$tmp"; then
    printf '\nTemporary directory retained: %s\n' "$tmp" >&2
    exit 1
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Snapshot the current working tree, including staged and unstaged changes.
git diff --binary --full-index --no-ext-diff --no-textconv HEAD -- > "$tmp/changes.patch"
git worktree add --detach "$worktree" "$head"
registered=1
if [[ -s "$tmp/changes.patch" ]]; then
  git -C "$worktree" apply --binary "$tmp/changes.patch"
fi

# Include newly created, non-ignored files (including uncommitted tests).
while IFS= read -r -d '' file; do
  mkdir -p "$worktree/$(dirname "$file")"
  cp -pP "$root/$file" "$worktree/$file"
done < <(git ls-files --others --exclude-standard -z)

cp "$worktree/package.json" "$tmp/package.json"
cp "$worktree/package-lock.json" "$tmp/package-lock.json"

run_version() (
  cd "$worktree" || return 1
  export npm_config_ignore_scripts=true
  printf '\n===== React %s =====\n' "$1"

  # Both versions start with the same original package manifest and lockfile.
  cp "$tmp/package.json" package.json &&
  cp "$tmp/package-lock.json" package-lock.json &&
  npm install --package-lock-only --ignore-scripts --save-dev --save-exact \
    "react@$1" "react-dom@$1" '@types/react@18' '@types/react-dom@18' &&
  npm ci --ignore-scripts &&
  node -e '
    const expected = process.argv[1];
    for (const name of ["react", "react-dom", "@types/react", "@types/react-dom"]) {
      const version = require(`${name}/package.json`).version;
      console.log(`${name}: ${version}`);
      if (name.startsWith("@types/") ? !version.startsWith("18.") : version !== expected) {
        process.exitCode = 1;
      }
    }
  ' "$1" &&
  npm ls react react-dom @types/react @types/react-dom &&
  npm run build &&
  ./node_modules/.bin/tsc --noEmit -p tsconfig.react18.json &&
  npm run lint &&
  npm test &&
  npm run test-coverage
)

failed=0
results=()
for version in 18.3.0 18.3.1; do
  if run_version "$version"; then
    results+=("React $version: PASS")
  else
    results+=("React $version: FAIL")
    failed=1
  fi
done

printf '\n===== React 18 validation summary =====\n'
printf '%s\n' "${results[@]}"
exit "$failed"
