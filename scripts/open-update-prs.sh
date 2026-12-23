#!/usr/bin/env bash
# Opens or refreshes one pull request per external source with new versions. Runs in CI, see
# .github/workflows/update-external.yml. Never merges: a person reads the diff first.
set -euo pipefail

# origin <source> <field>: a field of its SOURCE.json
origin() { node -p 'JSON.parse(fs.readFileSync(`external/${process.argv[1]}/SOURCE.json`))[process.argv[2]]' "$1" "$2"; }

for name in $(node scripts/external.mjs names); do
  branch="external/$name"
  git switch --quiet --force-create "$branch" origin/main
  old=$(origin "$name" commit)
  node scripts/external.mjs sync "$name"
  if [ -z "$(git status --porcelain)" ]; then continue; fi

  new=$(origin "$name" commit)
  repo=$(origin "$name" repo)
  git add --all
  git commit --quiet --message "Update external skills from $name to ${new:0:7}"
  if git fetch --quiet origin "$branch" 2>/dev/null && git diff --quiet FETCH_HEAD HEAD; then
    echo "$name: pull request is current"
    continue
  fi
  git push --quiet --force origin "$branch"

  body="New versions from [$repo]($repo/compare/$old...$new).

Read the diff before merging: skills are instructions that agents follow with your permissions."
  if [ "$(gh pr list --head "$branch" --state open --json number --jq length)" = 0 ]; then
    gh pr create --base main --head "$branch" --title "Update external skills from $name" --body "$body"
  else
    gh pr edit "$branch" --body "$body"
  fi
  # A pull request opened with GITHUB_TOKEN starts no workflow, so start the check by hand.
  gh workflow run check.yml --ref "$branch"
done
