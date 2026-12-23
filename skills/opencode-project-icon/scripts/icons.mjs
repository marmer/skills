#!/usr/bin/env node
// Lists, previews and sets OpenCode project icons through `opencode api`.
import { execFile } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, extname, join, resolve } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)
const BACKUPS = join(homedir(), ".local/share/opencode-project-icon/backups")
// Linux caps a single argument at 128 KiB, and `opencode api` takes the body only as an argument.
const MAX_BODY = 120_000

// OpenCode's avatar colours (packages/ui/src/theme/v2/avatar.ts): light and dark background.
const COLORS = {
  orange: ["#ee7330", "#723d22"],
  yellow: ["#e7af36", "#68552b"],
  cyan: ["#0096b8", "#005a6e"],
  green: ["#2eaf5a", "#196130"],
  red: ["#d92e3c", "#7a1f23"],
  pink: ["#e4429e", "#8c2d61"],
  blue: ["#3250df", "#263fa9"],
  purple: ["#623be2", "#361f83"],
  gray: ["#5c5c5c", "#5c5c5c"],
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** White, unless it would vanish on the background: contrast ratio (WCAG) below 2.5. */
function ink(background) {
  const [r, g, b] = rgb(background).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 2.5 ? "#2b2108" : "#ffffff"
}
const nearest = (hex) => {
  const distance = (other) => Math.hypot(...rgb(hex).map((v, i) => v - rgb(other)[i]))
  return Object.keys(COLORS).sort((a, b) => distance(COLORS[a][0]) - distance(COLORS[b][0]))[0]
}

const fail = (message) => {
  console.error(message)
  process.exit(1)
}

async function api(...args) {
  const { stdout } = await run("opencode", ["api", ...args], { maxBuffer: 256 << 20 })
  const body = JSON.parse(stdout)
  if (body?._tag) throw new Error(body.message ?? body._tag)
  return body
}

const allProjects = async () => {
  const body = await api("get", "/api/project")
  return body.data ?? body
}

async function projectID(directory) {
  const query = `/api/location?location[directory]=${encodeURIComponent(resolve(directory))}`
  const { project } = await api("get", query)
  if (!project?.id || project.id === "global") fail(`No OpenCode project for ${directory}`)
  return project.id
}

async function findProject(directory) {
  const id = await projectID(directory)
  return (await allProjects()).find((p) => p.id === id) ?? fail(`Project ${id} is not in the project list`)
}

const nameOf = (p) => p.name || basename(p.canonical)
const imageOf = (p) => p.icon?.override || (p.icon?.color ? undefined : p.icon?.url)

/** Existing projects; of several entries for one directory only the one OpenCode uses now. */
async function currentProjects() {
  const projects = (await allProjects()).filter(
    (p) => p.id !== "global" && !p.time.archived && !/^\/tmp(\/|$)/.test(p.canonical) && existsSync(p.canonical),
  )
  const count = Map.groupBy(projects, (p) => p.canonical)
  const keep = await Promise.all(
    projects.map(async (p) => count.get(p.canonical).length === 1 || (await projectID(p.canonical)) === p.id),
  )
  return projects.filter((_, i) => keep[i]).sort((a, b) => b.time.active - a.time.active)
}

/** The colour that catches the eye in an image: by area, saturated colours first. Undefined if unreadable. */
async function visibleColor(url) {
  const [, type, base64, data] = /^data:image\/([\w.+-]+)[^,]*?(;base64)?,(.*)$/s.exec(url) ?? []
  if (!type) return
  const format = { "svg+xml": "svg", "x-icon": "ico", "vnd.microsoft.icon": "ico" }[type] ?? type
  const args = ["-background", "none", `${format}:-`, "-resize", "32x32", "-depth", "8", "-format", "%c", "histogram:info:-"]
  const magick = run("magick", args)
  magick.child.stdin.on("error", () => {})
  magick.child.stdin.end(base64 ? Buffer.from(data, "base64") : decodeURIComponent(data))
  const { stdout } = await magick.catch(() => ({ stdout: "" }))
  const score = ({ count, hex }) => count * (0.1 + (Math.max(...rgb(hex)) - Math.min(...rgb(hex))) / 255)
  return [...stdout.matchAll(/^\s*(\d+):.*?#([\dA-F]{6})([\dA-F]{2})?\b/gim)]
    .filter(([, , , alpha]) => !alpha || parseInt(alpha, 16) > 127)
    .map(([, count, hex]) => ({ count: Number(count), hex: `#${hex.toLowerCase()}` }))
    .sort((a, b) => score(b) - score(a))[0]?.hex
}

async function list() {
  for (const p of await currentProjects()) {
    const image = imageOf(p)
    const shown = image && (await visibleColor(image))
    const repo = existsSync(join(p.canonical, ".git")) ? "git" : "-"
    console.log([nameOf(p), p.icon?.color ?? "-", image ? (shown ? `image ${shown} (${nearest(shown)})` : "image") : "-", repo, p.canonical].join("\t"))
  }
}

const checkColor = (color) => COLORS[color] ?? fail(`Unknown colour "${color}". Use: ${Object.keys(COLORS).join(", ")}`)

function svg({ color, background, ink: own, glyph }) {
  const bg = background ?? COLORS[color][0]
  const drawn = glyph.replace(/\bFG\b/g, own ?? ink(bg)).replace(/\bBG\b/g, bg)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 32 32"><rect width="32" height="32" fill="${bg}"/>${drawn}</svg>`
}

function checkEntry({ key, color, background, ink, glyph, image }) {
  if (!/^[\w-]+$/.test(key)) fail(`Key "${key}" must be a plain word`)
  checkColor(color)
  for (const hex of [background, ink]) if (hex !== undefined && !/^#[\da-f]{6}$/i.test(hex)) fail(`"${hex}" is not a colour like #ffe600`)
  if (!glyph === !image) fail(`${key}: give either a "glyph" or an "image"`)
}

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const dataURL = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`

const tile = (src, size) =>
  `<img src="${escape(src)}" style="width:${size}px;height:${size}px;border-radius:${size / 4}px" alt="">`

function currentTile(p, dark) {
  const image = imageOf(p)
  if (image) return tile(image, 16)
  const bg = (COLORS[p.icon?.color] ?? COLORS.gray)[dark ? 1 : 0]
  return `<span class="letter" style="background:${bg}">${escape(nameOf(p)[0].toUpperCase())}</span>`
}

async function build(specFile, out) {
  const spec = JSON.parse(readFileSync(specFile, "utf8"))
  const projects = await currentProjects()
  mkdirSync(out, { recursive: true })
  const entries = []
  for (const entry of spec) {
    checkEntry(entry)
    const { ext, mime, bytes } = entry.image
      ? await loadImage(resolve(dirname(specFile), entry.image))
      : { ext: "svg", mime: "image/svg+xml", bytes: svg(entry) }
    writeFileSync(join(out, `${entry.key}.${ext}`), bytes)
    entries.push({ ...entry, id: await projectID(entry.directory), src: dataURL(mime, bytes) })
  }

  const sidebar = (chosen, dark) => {
    const isChosen = (p) => chosen.some((e) => e.id === p.id)
    // One proposal needs only a few neighbours to compare with, coloured ones first.
    const neighbours = projects.filter((p) => !isChosen(p)).sort((a, b) => !!b.icon - !!a.icon)
    const shown = chosen.length === 1 ? [...projects.filter(isChosen), ...neighbours.slice(0, 7)] : projects
    const rows = shown.map((p) => {
      const entry = chosen.find((e) => e.id === p.id)
      return `<div class="row${entry ? " new" : ""}">${entry ? tile(entry.src, 16) : currentTile(p, dark)}<span>${escape(nameOf(p))}</span></div>`
    })
    return `<div class="side ${dark ? "dark" : "light"}">${rows.join("")}</div>`
  }
  const card = (e) =>
    `<div class="card"><h2>${escape(e.key)} · ${escape(e.label)}</h2><p>${escape(basename(e.directory))} · ${escape([e.color, e.background].filter(Boolean).join(" · "))}</p><div class="sizes">${[64, 32, 16].map((s) => tile(e.src, s)).join("")}<canvas width="16" height="16"></canvas></div></div>`

  // Proposals for one project compete, so each gets its own sidebar; otherwise they share one.
  const single = new Set(entries.map((e) => e.id)).size === 1
  const both = (chosen) => `<div class="sides">${sidebar(chosen, false)}${sidebar(chosen, true)}</div>`
  const body = single
    ? `<main class="compare">${entries.map((e) => `<section>${card(e)}${both([e])}</section>`).join("")}</main>`
    : `${both(entries)}<main>${entries.map(card).join("")}</main>`

  const html = `<!doctype html><meta charset="utf-8"><title>Icon preview</title><style>
body{margin:24px;font:14px system-ui,sans-serif;background:#f4f4f5;color:#18181b}
main{display:flex;flex-wrap:wrap;gap:16px}
.compare{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));max-width:900px}
.compare .sides{flex-direction:column}.compare .side{width:auto}
.card{background:#fff;border-radius:12px;padding:16px;margin-bottom:12px}
h2{font-size:16px;margin:0}p{margin:4px 0 12px;color:#52525b}
.sizes{display:flex;align-items:end;gap:16px}
canvas{width:96px;height:96px;image-rendering:pixelated}
.sides{display:flex;gap:12px;margin-bottom:24px}
.side{width:190px;border-radius:12px;padding:8px}
.light{background:#fff;color:#18181b}.dark{background:#18181b;color:#e4e4e7}
.row{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:6px;font-size:13px}
.row span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.new{background:#8882;font-weight:600}
.letter{width:16px;height:16px;flex:none;border-radius:4px;color:#fff;font:530 11px/16px system-ui;text-align:center}
</style>${body}<script>
// The real 16 px raster, magnified.
for (const canvas of document.querySelectorAll("canvas")) {
  const image = new Image()
  image.onload = () => {
    const context = canvas.getContext("2d")
    context.imageSmoothingQuality = "high"
    context.drawImage(image, 0, 0, 16, 16)
  }
  image.src = canvas.parentElement.querySelector("img").src
}
</script>`
  const file = join(out, "preview.html")
  writeFileSync(file, html)
  console.log(resolve(file))
}

/** An image file as OpenCode can store it: SVG unchanged, everything else as PNG. */
async function loadImage(file) {
  if (extname(file).toLowerCase() === ".svg") return { ext: "svg", mime: "image/svg+xml", bytes: readFileSync(file) }
  // An .ico holds several sizes: take the largest. OpenCode shows raster icons at 64 px at most.
  const { stdout } = await run("magick", ["identify", "-format", "%w %s\n", file])
  const [, frame] = stdout.trim().split("\n").map((l) => l.split(" ").map(Number)).sort((a, b) => b[0] - a[0])[0]
  const png = await run("magick", [`${file}[${frame}]`, "-resize", "128x128", "-strip", "png:-"], { encoding: "buffer" })
  return { ext: "png", mime: "image/png", bytes: png.stdout }
}

function backup(p) {
  const match = /^data:image\/([\w.+-]+)(;base64)?,(.*)$/s.exec(p.icon?.override ?? "")
  if (!match) return
  const [, type, base64, data] = match
  const ext = { "svg+xml": "svg", "x-icon": "ico", "vnd.microsoft.icon": "ico", jpeg: "jpg" }[type] ?? type
  mkdirSync(BACKUPS, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const file = join(BACKUPS, `${basename(p.canonical)}-${p.icon.color ?? "nocolor"}-${stamp}.${ext}`)
  writeFileSync(file, base64 ? Buffer.from(data, "base64") : decodeURIComponent(data))
  console.log(`Backup: ${file}`)
}

async function patchIcon(p, icon) {
  const body = JSON.stringify({ icon })
  if (body.length > MAX_BODY) fail(`Image too large (${body.length} bytes, at most ${MAX_BODY}). Simplify it or use a PNG.`)
  await api("patch", `/api/project/${p.id}`, "--data", body)
  const saved = (await allProjects()).find((x) => x.id === p.id)?.icon ?? {}
  for (const [key, value] of Object.entries(icon))
    if ((saved[key] ?? "") !== value) fail(`${nameOf(p)}: ${key} was not saved`)
}

async function set(directory, color, file, replace) {
  checkColor(color)
  const p = await findProject(directory)
  if (p.icon?.override && !replace) fail(`${nameOf(p)} already has an image. Ask the user, then add --replace.`)
  const { mime, bytes } = await loadImage(file)
  const override = dataURL(mime, bytes)
  backup(p)
  await patchIcon(p, { color, override })
  console.log(`Set: ${nameOf(p)} (${color})`)
}

async function clear(directory) {
  const p = await findProject(directory)
  backup(p)
  await patchIcon(p, { override: "" })
  console.log(`Image removed: ${nameOf(p)}`)
}

const args = process.argv.slice(2)
const replace = args.includes("--replace")
const [command, ...rest] = args.filter((a) => a !== "--replace")
const usage = "Usage: icons.mjs list | build <spec.json> <outdir> | set <directory> <color> <file> [--replace] | clear <directory>"
const commands = { list: [list, 0], build: [build, 2], set: [(d, c, f) => set(d, c, f, replace), 3], clear: [clear, 1] }
const [action, arity] = commands[command] ?? fail(usage)
if (rest.length !== arity) fail(usage)
await action(...rest).catch((e) => fail(e.stderr || e.message))
