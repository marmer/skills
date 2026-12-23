import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { test } from "node:test"

const SCRIPTS = resolve(import.meta.dirname, "../../scripts")

test("one pull request per source with news, refreshed instead of repeated, never merged", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "update-prs-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, "root")
  const log = join(dir, "gh.log")
  const env = {
    ...process.env,
    PATH: `${join(dir, "bin")}:${process.env.PATH}`,
    EXTERNAL_BASE_URL: `file://${join(dir, "github")}`,
    GIT_CONFIG_GLOBAL: join(dir, "gitconfig"),
  }
  const run = (cwd, command, ...args) => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd, env, encoding: "utf8" })
    assert.equal(status, 0, `${command} ${args.join(" ")}\n${stderr}`)
    return stdout.trim()
  }
  const commit = (cwd) => {
    run(cwd, "git", "add", "-A")
    run(cwd, "git", "commit", "-qm", "x")
  }
  const gh = () => {
    const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []
    rmSync(log, { force: true })
    return calls.filter((c) => !c.startsWith("pr list"))
  }

  writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\nname = t\nemail = t@example.org\n[init]\ndefaultBranch = main\n")
  mkdirSync(join(dir, "bin"))
  // Knows one open pull request as soon as one was created.
  writeFileSync(
    join(dir, "bin/gh"),
    `#!/bin/sh\necho "$1 $2 $*" | head -n 1 | cut -d' ' -f1-2,5- >> "${log}"\n[ "$1 $2" = "pr create" ] && touch "${dir}/open"\n[ "$1 $2" = "pr list" ] && { [ -e "${dir}/open" ] && echo 1 || echo 0; }\nexit 0\n`,
  )
  chmodSync(join(dir, "bin/gh"), 0o755)

  const upstream = (name) => join(dir, "github", name, "skills")
  for (const name of ["ann", "bob"]) {
    mkdirSync(join(upstream(name), `${name}s-skill`), { recursive: true })
    writeFileSync(join(upstream(name), "LICENSE"), "MIT")
    writeFileSync(join(upstream(name), `${name}s-skill/SKILL.md`), "one\n")
    run(upstream(name), "git", "init", "-q")
    commit(upstream(name))
  }
  mkdirSync(root)
  cpSync(SCRIPTS, join(root, "scripts"), { recursive: true })
  writeFileSync(join(root, "README.md"), "<!-- external:start -->\n<!-- external:end -->\n")
  const source = (name) => ({ name, author: name, repo: `${name}/skills`, license: "MIT", licenseFiles: ["LICENSE"], skills: [`${name}s-skill`] })
  writeFileSync(join(root, "external.json"), JSON.stringify([source("ann"), source("bob")]))
  run(root, "git", "init", "-q")
  run(root, "node", "scripts/external.mjs", "sync")
  commit(root)
  run(dir, "git", "clone", "-q", "--bare", root, "origin.git")
  run(root, "git", "remote", "add", "origin", join(dir, "origin.git"))
  run(root, "git", "fetch", "-q", "origin")
  const main = run(root, "git", "rev-parse", "origin/main")
  const update = () => run(root, "scripts/open-update-prs.sh")

  update()
  assert.deepEqual(gh(), [], "nothing new")

  appendFileSync(join(upstream("ann"), "anns-skill/SKILL.md"), "two\n")
  commit(upstream("ann"))
  update()
  assert.deepEqual(gh().map((c) => c.split(" ").slice(0, 2).join(" ")).filter((c) => /^(pr|workflow) /.test(c)), ["pr create", "workflow run"])
  assert.equal(run(root, "git", "ls-remote", "origin", "refs/heads/external/bob"), "")
  assert.equal(run(join(dir, "origin.git"), "git", "show", "external/ann:external/ann/anns-skill/SKILL.md"), "one\ntwo")

  update()
  assert.deepEqual(gh(), [], "the open pull request is current")

  appendFileSync(join(upstream("ann"), "anns-skill/SKILL.md"), "three\n")
  commit(upstream("ann"))
  update()
  assert.deepEqual(gh().map((c) => c.split(" ").slice(0, 2).join(" ")).filter((c) => /^(pr|workflow) /.test(c)), ["pr edit", "workflow run"])
  assert.equal(run(join(dir, "origin.git"), "git", "rev-parse", "main"), main)
})
