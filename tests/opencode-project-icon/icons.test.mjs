import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { sandbox, svgURL } from "./fakes.mjs"

const GLYPH = "<path d='M4 4h8v8z' fill='FG'/><path d='M8 8h2v2z' fill='BG'/>"
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#123456"/></svg>'

async function build(box, entries) {
  const spec = box.write("spec.json", JSON.stringify(entries))
  const result = await box.icons(["build", spec, box.path("out")])
  const read = (file) => readFileSync(box.path("out", file), "utf8")
  return { ...result, read }
}

test("list shows colour, image and git state of every project", async (t) => {
  const box = sandbox(t, { alpha: { color: "red" }, beta: undefined })
  mkdirSync(box.path("alpha/.git"))
  const { stdout } = await box.icons(["list"])
  const [alpha, beta] = stdout.trim().split("\n").map((l) => l.split("\t"))
  assert.deepEqual(alpha, ["alpha", "red", "-", "git", box.path("alpha")])
  assert.deepEqual(beta, ["beta", "-", "-", "-", box.path("beta")])
})

test("list names the colour an image shows, not the stored one", async (t) => {
  const box = sandbox(t, { alpha: { color: "purple", override: svgURL("#00a0f0") } })
  const histogram = "  40: (255,255,255,255) #FFFFFFFF white\n  90: (0,0,0,0) #00000000 none\n  60: (0,160,240,255) #00A0F0FF srgba(0,160,240,1)"
  const { stdout } = await box.icons(["list"], { FAKE_HISTOGRAM: histogram })
  assert.deepEqual(stdout.trim().split("\t").slice(1, 3), ["purple", "image #00a0f0 (cyan)"])
})

test("a white symbol does not outweigh the tile behind it", async (t) => {
  const box = sandbox(t, { alpha: { color: "gray", override: svgURL("#5c5c5c") } })
  const histogram = "  90: (255,255,255,255) #FFFFFFFF white\n  60: (92,92,92,255) #5C5C5CFF srgba(92,92,92,1)"
  const { stdout } = await box.icons(["list"], { FAKE_HISTOGRAM: histogram })
  assert.equal(stdout.split("\t")[2], "image #5c5c5c (gray)")
})

test("list tries again when an image could not be read the first time", async (t) => {
  const box = sandbox(t, { alpha: { color: "red", override: svgURL("#d92e3c") } })
  const histogram = "  60: (217,46,60,255) #D92E3CFF srgba(217,46,60,1)"
  const { stdout } = await box.icons(["list"], { FAKE_HISTOGRAM: histogram, FAKE_FLAKY: "1" })
  assert.equal(stdout.split("\t")[2], "image #d92e3c (red)")
})

test("list still works when the image cannot be read", async (t) => {
  const box = sandbox(t, { alpha: { color: "purple", override: svgURL("#00a0f0") } })
  const { stdout, code } = await box.icons(["list"])
  assert.equal(code, 0)
  assert.equal(stdout.split("\t")[2], "image")
})

test("build draws the glyph on the palette colour", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const { read, code } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "Flask", color: "green", glyph: GLYPH }])
  assert.equal(code, 0)
  const svg = read("A.svg")
  assert.match(svg, /<rect width="32" height="32" fill="#2eaf5a"\/>/)
  assert.match(svg, /M4 4h8v8z' fill='#ffffff'/)
  assert.match(svg, /M8 8h2v2z' fill='#2eaf5a'/)
  assert.match(read("preview.html"), /A · Flask/)
})

test("build takes any background and picks a symbol colour that stands out", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const entry = { directory: box.path("alpha"), label: "Calendar", color: "yellow", glyph: GLYPH }
  const { read } = await build(box, [
    { ...entry, key: "light", background: "#ffe600" },
    { ...entry, key: "dark", background: "#8f7a00" },
    { ...entry, key: "own", background: "#ffe600", ink: "#ff0000" },
  ])
  assert.match(read("light.svg"), /height="32" fill="#ffe600"\/><path d='M4 4h8v8z' fill='#2b2108'/)
  assert.match(read("dark.svg"), /height="32" fill="#8f7a00"\/><path d='M4 4h8v8z' fill='#ffffff'/)
  assert.match(read("own.svg"), /M4 4h8v8z' fill='#ff0000'/)
  assert.match(read("preview.html"), /yellow · #ffe600/)
})

test("build rejects a background that is not a hex colour", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const { code, stderr } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "x", color: "yellow", background: "lemon", glyph: GLYPH }])
  assert.equal(code, 1)
  assert.match(stderr, /lemon/)
})

test("build takes a finished SVG unchanged", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const image = box.write("logo.svg", LOGO)
  const { read, code } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "Logo", color: "red", image }])
  assert.equal(code, 0)
  assert.equal(read("A.svg"), LOGO)
  assert.ok(read("preview.html").includes(Buffer.from(LOGO).toString("base64")))
})

test("build finds an image next to the spec file and turns an icon file into a PNG of its largest frame", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  box.write("favicon.ico", "ico")
  const { read, code } = await build(box, [{ key: "A", directory: box.path("alpha"), label: "Logo", color: "red", image: "favicon.ico" }])
  assert.equal(code, 0)
  assert.equal(read("A.png"), "PNG of favicon.ico[1]")
})

test("build wants either a glyph or an image", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const entry = { key: "A", directory: box.path("alpha"), label: "x", color: "red" }
  for (const extra of [{}, { glyph: GLYPH, image: "logo.svg" }]) {
    const { code, stderr } = await build(box, [{ ...entry, ...extra }])
    assert.equal(code, 1)
    assert.match(stderr, /glyph.*image/)
  }
})

test("the preview magnifies the 16 px raster of every proposal", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const entry = { directory: box.path("alpha"), label: "x", color: "red", glyph: GLYPH }
  const { read } = await build(box, [{ ...entry, key: "A" }, { ...entry, key: "B" }])
  const html = read("preview.html")
  assert.equal(html.match(/<canvas width="16" height="16"/g).length, 2)
  assert.match(html, /drawImage/)
})

test("set saves image and colour", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const { code, stdout } = await box.icons(["set", box.path("alpha"), "red", box.write("logo.svg", LOGO)])
  assert.equal(code, 0)
  assert.match(stdout, /Set: alpha \(red\)/)
  assert.equal(box.icon("alpha").color, "red")
  assert.equal(Buffer.from(box.icon("alpha").override.split(",")[1], "base64").toString(), LOGO)
})

test("set keeps an existing image without --replace and backs it up with it", async (t) => {
  const old = svgURL("#111111")
  const box = sandbox(t, { alpha: { color: "red", override: old } })
  const logo = box.write("logo.svg", LOGO)
  const refused = await box.icons(["set", box.path("alpha"), "blue", logo])
  assert.equal(refused.code, 1)
  assert.equal(box.icon("alpha").override, old)

  const { stdout } = await box.icons(["set", box.path("alpha"), "blue", logo, "--replace"])
  const backup = /Backup: (.+)/.exec(stdout)[1]
  assert.equal(readFileSync(backup, "utf8"), Buffer.from(old.split(",")[1], "base64").toString())
  assert.equal(box.icon("alpha").color, "blue")
})

test("set fails when OpenCode did not save", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const { code, stderr } = await box.icons(["set", box.path("alpha"), "red", box.write("logo.svg", LOGO)], { FAKE_IGNORE_PATCH: "1" })
  assert.equal(code, 1)
  assert.match(stderr, /was not saved/)
})

test("clear removes the image, keeps the colour and leaves a backup", async (t) => {
  const box = sandbox(t, { alpha: { color: "red", override: svgURL("#111111") } })
  await box.icons(["clear", box.path("alpha")])
  assert.deepEqual(box.icon("alpha"), { color: "red", override: "" })
  const backups = box.path(".local/share/opencode-project-icon/backups")
  assert.ok(existsSync(backups))
  assert.match(readdirSync(backups)[0], /^alpha-red-/)
})

test("unknown colours, projects and commands fail", async (t) => {
  const box = sandbox(t, { alpha: undefined })
  const logo = box.write("logo.svg", LOGO)
  assert.match((await box.icons(["set", box.path("alpha"), "beige", logo])).stderr, /Unknown colour "beige"/)
  assert.match((await box.icons(["set", join(box.dir, "nowhere"), "red", logo])).stderr, /No OpenCode project/)
  assert.match((await box.icons(["draw"])).stderr, /^Usage/)
})
