import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { sandbox, svgURL } from "./fakes.mjs"

const GLYPH = "<path d='M4 4h8v8z' fill='FG'/>"
const LINUX = { name: "Linux", frame: ["#f97316", "#a21caf"] }
const REMOTE = { name: "Remote", url: "https://remote.example", passwordFile: "~/password", frame: ["#22c55e"] }
const GIT = { files: [".git\\", "src\\"] }

function setup(t, { local = { alpha: undefined }, remote = { beta: GIT }, environments = [LINUX, REMOTE] } = {}) {
  const box = sandbox(t, local, remote)
  box.environments(...environments)
  box.write("password", "secret\n")
  return box
}

async function build(box, entries) {
  const result = await box.icons(["build", box.write("spec.json", JSON.stringify(entries)), box.path("out")])
  return { ...result, read: (file) => readFileSync(box.path("out", file), "utf8") }
}

const decode = (url) => Buffer.from(url.split(",")[1], "base64").toString()

test("list covers every environment and names it", async (t) => {
  const box = setup(t, { remote: { beta: GIT, plain: { files: ["src\\"] } } })
  const { stdout } = await box.icons(["list"])
  assert.deepEqual(stdout.trim().split("\n").map((l) => l.split("\t")), [
    ["alpha", "-", "-", "-", box.path("alpha"), "Linux"],
    ["beta", "-", "-", "git", "C:\\work\\beta", "Remote"],
    ["plain", "-", "-", "-", "C:\\work\\plain", "Remote"],
  ])
})

test("list leaves out remote directories that are gone", async (t) => {
  const { stdout } = await setup(t, { remote: { beta: GIT, gone: {} } }).icons(["list", "--env", "Remote"])
  assert.match(stdout, /beta/)
  assert.doesNotMatch(stdout, /gone|alpha/)
})

test("list reports an environment it cannot reach and still lists the others", async (t) => {
  const box = setup(t)
  box.write("password", "wrong")
  const { stdout, stderr, code } = await box.icons(["list"])
  assert.equal(code, 0)
  assert.match(stdout, /alpha/)
  assert.match(stderr, /Remote.*not reached/)
  assert.doesNotMatch(stdout + stderr, /wrong/)
})

test("an empty answer is explained", async (t) => {
  const { code, stderr } = await setup(t).icons(["list", "--env", "Linux"], { FAKE_SILENT: "1" })
  assert.equal(code, 1)
  assert.match(stderr, /Linux.*no JSON/)
})

test("a missing password file is named", async (t) => {
  const box = setup(t, { environments: [LINUX, { ...REMOTE, passwordFile: "~/nowhere" }] })
  const { stderr } = await box.icons(["list"])
  assert.match(stderr, /Remote.*nowhere/)
})

test("an environment can use its own CLI, found by pattern", async (t) => {
  const box = setup(t)
  box.environments(LINUX, { name: "Windows", cli: box.path("b*/opencode-cli.exe"), frame: ["#f97316"] })
  const { stdout } = await box.icons(["list", "--env", "Windows"])
  assert.match(stdout, /^beta\t.*\tWindows$/m)
})

test("set and clear change the project in the named environment only", async (t) => {
  const box = setup(t, { local: { same: undefined }, remote: { same: GIT } })
  const logo = box.write("logo.svg", decode(svgURL("#123456")))
  const { code, stdout } = await box.icons(["set", "C:\\work\\same", "red", logo, "--env", "Remote"])
  assert.equal(code, 0)
  assert.match(stdout, /Set: same \(red, Remote\)/)
  assert.equal(box.remoteIcon("same").color, "red")
  assert.equal(box.icon("same"), undefined)

  const cleared = await box.icons(["clear", "C:\\work\\same", "--env", "Remote"])
  assert.equal(box.remoteIcon("same").override, "")
  assert.match(cleared.stdout, /Backup: .*\/Remote-same-red-/)
})

test("an unknown environment fails and names the known ones", async (t) => {
  const { code, stderr } = await setup(t).icons(["list", "--env", "Mars"])
  assert.equal(code, 1)
  assert.match(stderr, /"Mars".*Linux, Remote/)
})

test("a body too long for a Windows command line is refused", async (t) => {
  const box = setup(t)
  box.environments(LINUX, { name: "Windows", cli: box.path("bin/opencode-cli.exe") })
  const big = box.write("big.svg", `<svg>${"x".repeat(40_000)}</svg>`)
  const { code, stderr } = await box.icons(["set", "C:\\work\\beta", "red", big, "--env", "Windows"])
  assert.equal(code, 1)
  assert.match(stderr, /too large/)
})

test("build frames each proposal in the colours of its environment", async (t) => {
  const box = setup(t)
  const entry = { label: "x", color: "green", glyph: GLYPH }
  const { code, read } = await build(box, [
    { ...entry, key: "1", directory: box.path("alpha") },
    { ...entry, key: "2", directory: "C:\\work\\beta", env: "Remote" },
  ])
  assert.equal(code, 0)
  assert.match(read("1.svg"), /stop-color="#f97316"[\s\S]*stop-color="#a21caf"/)
  assert.match(read("2.svg"), /style="fill:#22c55e"/)
  assert.doesNotMatch(read("2.svg"), /f97316/)
  const html = read("preview.html")
  assert.match(html, /<b>Linux<\/b>[\s\S]*alpha[\s\S]*<b>Remote<\/b>[\s\S]*beta/)
})

test("two projects with the same ID in different environments stay apart in the preview", async (t) => {
  const box = setup(t, { local: { same: undefined }, remote: { same: GIT } })
  const { read } = await build(box, [{ key: "1", directory: "C:\\work\\same", env: "Remote", label: "x", color: "red", glyph: GLYPH }])
  assert.equal(read("preview.html").match(/class="row new"/g).length, 2) // light and dark
})

test("the framed icon keeps its own coordinates, also without a viewBox", async (t) => {
  const box = setup(t)
  const image = box.write("logo.svg", `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="50px" height="40" stroke-width="2"><path/></svg>`)
  const { read } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "x", color: "red", image }])
  const svg = read("A.svg")
  assert.doesNotMatch(svg, /<\?xml/)
  assert.match(svg, /<svg x="2.5" y="2.5" width="27" height="27" viewBox="0 0 50 40"[^>]*stroke-width="2"/)
})

test("current re-frames an icon instead of framing the frame", async (t) => {
  const box = setup(t, { local: { alpha: { color: "red", override: svgURL("#123456") } } })
  const entry = { key: "A", directory: box.path("alpha"), label: "x", color: "red", image: "current" }
  const first = (await build(box, [entry])).read("A.svg")
  assert.match(first, /#123456/)
  await box.icons(["set", box.path("alpha"), "red", box.path("out/A.svg"), "--replace"])

  box.environments({ ...LINUX, frame: ["#0000ff"] })
  const second = (await build(box, [entry])).read("A.svg")
  assert.match(second, /#0000ff/)
  assert.doesNotMatch(second, /f97316/)
  assert.equal(second.match(/<svg/g).length, 2)
})

test("current fails for a project without an image", async (t) => {
  const box = setup(t)
  const { code, stderr } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "x", color: "red", image: "current" }])
  assert.equal(code, 1)
  assert.match(stderr, /alpha has no image/)
})

test("a raster image is framed as a PNG", async (t) => {
  const box = setup(t)
  box.write("photo.png", "png")
  const { read } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "x", color: "red", image: "photo.png" }])
  assert.match(read("A.png"), /^framed .*#f97316.*#a21caf/)
})

test("an environment without a frame leaves the icon as it is", async (t) => {
  const box = setup(t, { environments: [{ name: "Linux" }] })
  const { read } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "x", color: "green", glyph: GLYPH }])
  assert.equal(read("A.svg").match(/<svg/g).length, 1)
})

test("broken configurations are explained", async (t) => {
  const box = setup(t)
  for (const [environments, message] of [
    [[{ frame: ["#ffffff"] }], /name/],
    [[LINUX, LINUX], /"Linux" twice/],
    [[{ ...LINUX, frame: ["green"] }], /frame/],
    [[{ ...LINUX, frame: ["#111111", "#222222", "#333333"] }], /frame/],
    [[{ ...REMOTE, cli: "x" }], /"url" or "cli"/],
  ]) {
    box.environments(...environments)
    const { code, stderr } = await box.icons(["list"])
    assert.equal(code, 1)
    assert.match(stderr, message)
  }
})
