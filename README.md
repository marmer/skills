# Skills

Skills for coding agents, in the [Agent Skills](https://agentskills.io) format.

## Install

```sh
npx skills add marmer/skills
```

The installer asks which skills you want and for which agents. For a single skill, available in every project:

```sh
npx skills add marmer/skills --skill opencode-project-icon --global
```

`npx skills update` fetches new versions.

## Skills

| Skill | What it does |
|---|---|
| [opencode-project-icon](skills/opencode-project-icon/SKILL.md) | Proposes icons for your OpenCode Desktop projects, previews them at sidebar size and sets the ones you pick. Draws symbols or uses an official logo. |
| [worktree-only](skills/worktree-only/SKILL.md) | Keeps all changes of a task in its own git worktree and leaves the branch there for you. Written in German. |

You start both yourself, for example with `/opencode-project-icon`; the agent does not reach for them on its own.

`opencode-project-icon` needs Node.js 22 or newer and OpenCode v2. ImageMagick 7 (`magick`) is needed for images other than SVG, and to tell which colour an existing icon shows.

## Development

```sh
npm run check
```

This runs the tests of the scripts and installs the repo into an empty project to check that every skill arrives complete. The rules are in [AGENTS.md](AGENTS.md).

## License

[Apache-2.0](LICENSE)
