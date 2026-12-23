# Skills

Agent skills, installable with `npx skills add marmer/skills`. One folder per skill: `skills/<name>/SKILL.md`.

## Rules

- Write and change own skills and agent documents (`AGENTS.md`, `docs/agents/`) with the `writing-for-agents` skill; `external/` is exempt.
- Every script a skill uses has tests, in `tests/<skill>/`. A changed script changes its test first. Tests replace external services (`opencode api`, network) with fakes.
- `npm run check` runs the tests and checks that `npx skills add` finds every skill. CI runs the same command.
- `external/` holds copies maintained elsewhere: change them upstream only. `external.json` lists the sources, `npm run external sync` fetches them. After adding, renaming or removing an own skill, run `npm run external generate`.
- An update of `external/` is merged by the user, after reading the diff: skills are instructions that run with the user's permissions.
- Opening a PR with the `pr` skill includes turning on automerge: `gh pr merge <number> --auto --squash`. Updates of `external/` are the exception, see above.
- Once a PR is merged, update each skill it changed in the user's global install: `npx skills update <name> --global --yes`. Done when the installed folder equals the one on `main`. Skills that are not installed globally stay that way.
- The repo is public: customer names, private paths and third-party logos stay out.
- Commits, issues and PRs are in English. Talk to the user in German.

## Agent skills

### Issue tracker

GitHub Issues in `marmer/skills`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
