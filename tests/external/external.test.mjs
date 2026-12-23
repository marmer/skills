import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { test } from "node:test"

const SCRIPT = resolve(import.meta.dirname, "../../scripts/external.mjs")
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "init.defaultBranch=main", ...args], { cwd, encoding: "utf8" }).trim()

const skill = (name) => `---\nname: ${name}\ndescription: d\n---\n\n# ${name}\n`

/** A repo with one own skill, and "GitHub" as a directory with the upstream repo ann/skills. */
function sandbox(t, source = {}) {
  const dir = mkdtempSync(join(tmpdir(), "external-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, "root")
  const upstream = join(dir, "github/ann/skills")
  const put = (base) => (file, content) => {
    mkdirSync(dirname(join(base, file)), { recursive: true })
    writeFileSync(join(base, file), content)
  }
  const box = {
    root,
    upstream,
    own: put(root),
    theirs: put(upstream),
    read: (file) => readFileSync(join(root, file), "utf8"),
    has: (file) => existsSync(join(root, file)),
    publish: () => {
      git(upstream, "add", "-A")
      git(upstream, "commit", "-qm", "x")
      return git(upstream, "rev-parse", "HEAD")
    },
    run: (...args) => {
      const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, EXTERNAL_BASE_URL: `file://${join(dir, "github")}` },
      })
      return { code: status, stdout, stderr }
    },
  }
  box.own("skills/mine/SKILL.md", skill("mine"))
  box.own("README.md", "# Skills\n\n<!-- external:start -->\n<!-- external:end -->\n\nEnd\n")
  box.own(
    "external.json",
    JSON.stringify([{ name: "ann", author: "Ann", repo: "ann/skills", license: "MIT", licenseFiles: ["LICENSE"], skills: ["deep/one"], ...source }]),
  )
  mkdirSync(upstream, { recursive: true })
  git(upstream, "init", "-q")
  box.theirs("LICENSE", "MIT of Ann")
  box.theirs("deep/one/SKILL.md", skill("one"))
  box.theirs("deep/one/ref/more.md", "more")
  box.theirs("deep/two/SKILL.md", skill("two"))
  box.first = box.publish()
  return box
}

test("sync copies the listed skills unchanged, with licence and origin", (t) => {
  const box = sandbox(t)
  const { code, stderr } = box.run("sync")
  assert.equal(code, 0, stderr)
  assert.equal(box.read("external/ann/one/SKILL.md"), skill("one"))
  assert.equal(box.read("external/ann/one/ref/more.md"), "more")
  assert.equal(box.read("external/ann/LICENSE"), "MIT of Ann")
  assert.ok(!box.has("external/ann/two"))
  const origin = JSON.parse(box.read("external/ann/SOURCE.json"))
  assert.equal(origin.repo, "https://github.com/ann/skills")
  assert.equal(origin.commit, box.first)
  assert.equal(origin.skills.one.path, "deep/one")
  assert.equal(box.run("check").code, 0)
})

test("sync marks external skills in the install groups and in the README", (t) => {
  const box = sandbox(t)
  box.run("sync")
  const { plugins } = JSON.parse(box.read(".claude-plugin/marketplace.json"))
  assert.deepEqual(
    plugins.map((p) => [p.name, p.skills]),
    [
      ["marmer", ["./skills/mine"]],
      ["external-ann", ["./external/ann/one"]],
    ],
  )
  const readme = box.read("README.md")
  assert.match(readme, /\[Ann\]\(https:\/\/github\.com\/ann\/skills\).*MIT.*`one`/)
  assert.match(readme, /<!-- external:end -->\n\nEnd\n$/)
})

test("a manifest decides which skills come along, future ones included", (t) => {
  const box = sandbox(t, { skills: undefined, manifest: "plugin.json" })
  box.theirs("plugin.json", JSON.stringify({ skills: ["./deep/one"] }))
  box.publish()
  box.run("sync")
  assert.ok(!box.has("external/ann/two"))

  box.theirs("plugin.json", JSON.stringify({ skills: ["./deep/two"] }))
  box.publish()
  box.run("sync")
  assert.ok(box.has("external/ann/two/SKILL.md"))
  assert.ok(!box.has("external/ann/one"), "a skill dropped upstream goes away")
})

test("an upstream commit that leaves the skills alone changes nothing", (t) => {
  const box = sandbox(t)
  box.run("sync")
  const before = box.read("external/ann/SOURCE.json")
  box.theirs("deep/two/SKILL.md", skill("two") + "changed")
  box.publish()
  box.run("sync")
  assert.equal(box.read("external/ann/SOURCE.json"), before)

  box.theirs("deep/one/SKILL.md", skill("one") + "changed")
  const commit = box.publish()
  box.run("sync")
  assert.equal(JSON.parse(box.read("external/ann/SOURCE.json")).commit, commit)
})

test("sync with a name leaves the other sources alone", (t) => {
  const box = sandbox(t)
  const [ann] = JSON.parse(box.read("external.json"))
  box.own("external.json", JSON.stringify([ann, { ...ann, name: "bob", repo: "bob/none" }]))
  assert.equal(box.run("sync", "ann").code, 0)
  assert.ok(box.has("external/ann/one/SKILL.md"))
  assert.match(box.run("sync", "eve").stderr, /eve/)
  assert.equal(box.run("names").stdout, "ann\nbob\n")
})

test("check reports copies edited by hand", (t) => {
  const box = sandbox(t)
  for (const edit of [
    () => box.own("external/ann/one/SKILL.md", "edited"),
    () => box.own("external/ann/one/extra.md", "new"),
    () => rmSync(join(box.root, "external/ann/one/ref"), { recursive: true }),
    () => box.own("external/ann/three/SKILL.md", skill("three")),
    () => box.own("external/ann/LICENSE", "mine now"),
  ]) {
    rmSync(join(box.root, "external"), { recursive: true, force: true })
    box.run("sync")
    assert.equal(box.run("check").code, 0)
    edit()
    const { code, stderr } = box.run("check")
    assert.equal(code, 1)
    assert.match(stderr, /external\/ann/)
  }
})

test("check reports a missing own skill in the groups, generate adds it", (t) => {
  const box = sandbox(t)
  box.run("sync")
  box.own("skills/newer/SKILL.md", skill("newer"))
  assert.match(box.run("check").stderr, /marketplace\.json/)
  assert.equal(box.run("generate").code, 0)
  assert.equal(box.run("check").code, 0)
})

test("sync refuses a name that exists twice", (t) => {
  const box = sandbox(t)
  box.own("skills/one/SKILL.md", skill("one"))
  const { code, stderr } = box.run("sync")
  assert.equal(code, 1)
  assert.match(stderr, /one.*twice/)
})

test("sync refuses symlinks, paths outside the repo and missing skills", (t) => {
  const link = sandbox(t)
  symlinkSync("/etc/hostname", join(link.upstream, "deep/one/link"))
  link.publish()
  assert.match(link.run("sync").stderr, /symlink/)
  assert.ok(!link.has("external/ann"))

  assert.match(sandbox(t, { skills: ["../../../root/skills/mine"] }).run("sync").stderr, /outside/)
  assert.match(sandbox(t, { skills: ["deep/none"] }).run("sync").stderr, /deep\/none/)
})
