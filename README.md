# Skills

Skills for coding agents, in the [Agent Skills](https://agentskills.io) format.

## Install

```sh
npx skills add marmer/skills
```

The installer asks which skills you want and for which agents. Skills maintained elsewhere appear in their own groups, named "External …". For a single skill, available in every project:

```sh
npx skills add marmer/skills --skill opencode-project-icon --global
```

`npx skills update` fetches new versions.

## Own skills

| Skill | What it does |
|---|---|
| [opencode-project-icon](skills/opencode-project-icon/SKILL.md) | Proposes icons for your OpenCode Desktop projects, previews them at sidebar size and sets the ones you pick. Draws symbols or uses an official logo. Reaches several OpenCode servers and can frame their icons in a colour per machine. |
| [orchestrate](skills/orchestrate/SKILL.md) | Turns the session into a coordinator that delegates to subagents. On first use you agree, globally or per project, which models may do what: confidentiality, upper limit, effort and when to move to a stronger model. |
| [worktree-only](skills/worktree-only/SKILL.md) | Keeps all changes of a task in its own git worktree and leaves the branch there for you. |

You start them yourself, for example with `/opencode-project-icon`; the agent does not reach for them on its own.

`opencode-project-icon` needs Node.js 22 or newer and OpenCode v2. ImageMagick 7 (`magick`) is needed for images other than SVG, and to tell which colour an existing icon shows. Several servers and frames are optional, see [environments.md](skills/opencode-project-icon/environments.md).

## External skills

These are maintained by other people. This repo carries unmodified copies so that one command offers them all; `SOURCE.json` next to them names the exact origin. Please send issues and changes to the original repos. Installed from here, a skill gets a new version once the update is merged here. For the newest version, install from the original.

<!-- external:start -->
| Maintained by | License | Skills |
|---|---|---|
| [Matt Pocock](https://github.com/mattpocock/skills) | [MIT](external/mattpocock/LICENSE) | `ask-matt`, `code-review`, `codebase-design`, `diagnosing-bugs`, `domain-modeling`, `grill-me`, `grill-with-docs`, `grilling`, `handoff`, `implement`, `implement-spec`, `improve-codebase-architecture`, `pr`, `prototype`, `research`, `retro`, `setup-matt-pocock-skills`, `tdd`, `teach`, `to-questionnaire`, `to-spec`, `to-tickets`, `triage`, `wait-what`, `wayfinder`, `wizard`, `writing-for-agents` |
| [HumanLayer](https://github.com/humanlayer/skills) | [MIT](external/humanlayer/LICENSE) | `show-me` |
| [Julius Brussee](https://github.com/JuliusBrussee/caveman) | [Apache-2.0](external/caveman/LICENSE) | `caveman` |
<!-- external:end -->

## Development

```sh
npm run check
```

This runs the tests of the scripts, compares the external copies with their recorded originals, and installs the repo into an empty project to check that every skill arrives complete. The rules are in [AGENTS.md](AGENTS.md).

[external.json](external.json) lists the external sources. After editing it, run `npm run external sync`. A weekly workflow opens one pull request per source with news.

## License

[Apache-2.0](LICENSE) for everything outside `external/`. The external skills keep the licenses of their authors, included next to each copy.
