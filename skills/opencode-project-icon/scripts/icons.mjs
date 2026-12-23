#!/usr/bin/env node
// Lists, previews and sets OpenCode project icons through `opencode api`.
import { execFile } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, extname, join, resolve } from "node:path"
import { parseArgs, promisify } from "node:util"
import { api, loadEnvironments, maxBody, pickEnvironment } from "./environments.mjs"
import { framePNG, frameSVG, unframeSVG } from "./frame.mjs"

const run = promisify(execFile)
const BACKUPS = join(homedir(), ".local/share/opencode-project-icon/backups")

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

/** The last part of a path, which may come from a Windows server. */
const base = (path) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path
const inLocation = (path, directory) => `${path}?location[directory]=${encodeURIComponent(directory)}`

const allProjects = async (env) => {
  const body = await api(env, "get", "/api/project")
  return body.data ?? body
}

async function projectID(env, directory) {
  const { project } = await api(env, "get", inLocation("/api/location", env.local ? resolve(directory) : directory))
  if (!project?.id || project.id === "global") fail(`No OpenCode project for ${directory}`)
  return project.id
}

async function findProject(env, directory) {
  const id = await projectID(env, directory)
  return (await allProjects(env)).find((p) => p.id === id) ?? fail(`Project ${id} is not in the project list`)
}

const nameOf = (p) => p.name || base(p.canonical)
const imageOf = (p) => p.icon?.override || (p.icon?.color ? undefined : p.icon?.url)

const isTemp = (path) => /^\/tmp(\/|$)|\\AppData\\Local\\Temp(\\|$)/i.test(path)

/** Whether a directory is a git repo; undefined if it does not exist. */
async function gitState(env, directory) {
  if (env.local) return existsSync(directory) ? existsSync(join(directory, ".git")) : undefined
  try {
    const { data } = await api(env, "get", inLocation("/api/fs/list", directory))
    return data.some((entry) => /^\.git[\\/]?$/.test(entry.path))
  } catch (e) {
    if (e.tag === "LocationNotFoundError") return
    if (e.tag) return false
    throw e
  }
}

/** Existing projects; of several entries for one directory only the one OpenCode uses now. */
async function currentProjects(env) {
  const projects = (await allProjects(env)).filter((p) => p.id !== "global" && !p.time.archived && !isTemp(p.canonical))
  const count = Map.groupBy(projects, (p) => p.canonical)
  const checked = await Promise.all(
    projects.map(async (p) => {
      const git = await gitState(env, p.canonical)
      if (git === undefined) return
      if (count.get(p.canonical).length > 1 && (await projectID(env, p.canonical)) !== p.id) return
      return { ...p, git, env }
    }),
  )
  return checked.filter(Boolean).sort((a, b) => b.time.active - a.time.active)
}

/** The projects of several environments. One that cannot be reached is reported, the others still count. */
async function projectsIn(environments) {
  const found = await Promise.all(
    environments.map((env) =>
      currentProjects(env).catch((e) => {
        if (environments.length === 1) throw e
        console.error(`${env.name} was not reached: ${e.message}`)
        return []
      }),
    ),
  )
  return found.flat()
}

/** A data URL as file extension and bytes. */
function decode(url) {
  const [, type, base64, data] = /^data:image\/([\w.+-]+)[^,]*?(;base64)?,(.*)$/s.exec(url ?? "") ?? []
  if (!type) return
  const ext = { "svg+xml": "svg", "x-icon": "ico", "vnd.microsoft.icon": "ico", jpeg: "jpg" }[type] ?? type
  return { ext, bytes: base64 ? Buffer.from(data, "base64") : Buffer.from(decodeURIComponent(data)) }
}

/** The colour that catches the eye in an image: by area, saturated colours first. Undefined if unreadable. */
async function visibleColor(url, framed) {
  const { ext, bytes } = decode(url) ?? {}
  if (!ext) return
  // Without the edge, the colour of a frame does not count.
  const edge = framed ? ["-shave", "4x4"] : []
  const args = ["-background", "none", `${ext}:-`, "-resize", "32x32", ...edge, "-depth", "8", "-format", "%c", "histogram:info:-"]
  const magick = run("magick", args)
  magick.child.stdin.on("error", () => {})
  magick.child.stdin.end(bytes)
  const { stdout } = await magick.catch(() => ({ stdout: "" }))
  // White is mostly the symbol, so it counts only when there is nothing else.
  const score = ({ count, hex }) =>
    Math.min(...rgb(hex)) > 240 ? count / 1000 : count * (0.1 + (Math.max(...rgb(hex)) - Math.min(...rgb(hex))) / 255)
  return [...stdout.matchAll(/^\s*(\d+):.*?#([\dA-F]{6})([\dA-F]{2})?\b/gim)]
    .filter(([, , , alpha]) => !alpha || parseInt(alpha, 16) > 127)
    .map(([, count, hex]) => ({ count: Number(count), hex: `#${hex.toLowerCase()}` }))
    .sort((a, b) => score(b) - score(a))[0]?.hex
}

async function list(environments) {
  const projects = await projectsIn(environments)
  const colorOf = (p) => imageOf(p) && visibleColor(imageOf(p), p.env.frame)
  // At once: ImageMagick may start a slow program such as Inkscape for every SVG. Several of those can get in each
  // other's way, so what failed gets a second try alone.
  const colors = await Promise.all(projects.map(colorOf))
  for (const [i, p] of projects.entries()) {
    const shown = colors[i] ?? (await colorOf(p))
    const state = imageOf(p) ? (shown ? `image ${shown} (${nearest(shown)})` : "image") : "-"
    console.log([nameOf(p), p.icon?.color ?? "-", state, p.git ? "git" : "-", p.canonical, p.env.name].filter(Boolean).join("\t"))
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

/** The proposal's own image, without the frame. */
async function draw(entry, env, specFile, out) {
  if (!entry.image) return { ext: "svg", mime: "image/svg+xml", bytes: svg(entry) }
  if (entry.image !== "current") return loadImage(resolve(dirname(specFile), entry.image))
  const p = await findProject(env, entry.directory)
  const current = decode(imageOf(p)) ?? fail(`${nameOf(p)} has no image`)
  const file = join(out, `${entry.key}-current.${current.ext}`)
  writeFileSync(file, current.ext === "svg" ? unframeSVG(current.bytes.toString()) : current.bytes)
  return loadImage(file)
}

async function addFrame({ ext, mime, bytes }, { frame }, background, file) {
  if (!frame) return { ext, mime, bytes }
  if (ext === "svg") return { ext, mime, bytes: frameSVG(bytes.toString(), frame, background) }
  writeFileSync(file, bytes)
  const png = await run("magick", framePNG(file, frame, background), { encoding: "buffer" })
  return { ext, mime, bytes: png.stdout }
}

async function build(environments, specFile, out) {
  const spec = JSON.parse(readFileSync(specFile, "utf8"))
  const projects = await projectsIn(environments)
  mkdirSync(out, { recursive: true })
  const entries = []
  for (const entry of spec) {
    checkEntry(entry)
    const env = pickEnvironment(environments, entry.env)
    // On a glyph the background is already drawn; the frame continues it.
    const behind = entry.background ?? (entry.glyph && COLORS[entry.color][0])
    const drawn = await draw(entry, env, specFile, out)
    const { ext, mime, bytes } = await addFrame(drawn, env, behind, join(out, `${entry.key}-unframed.png`))
    writeFileSync(join(out, `${entry.key}.${ext}`), bytes)
    entries.push({ ...entry, env, id: await projectID(env, entry.directory), src: dataURL(mime, bytes) })
  }

  const sidebar = (chosen, dark) => {
    // Clones of one repo share their ID across environments.
    const entryOf = (p) => chosen.find((e) => e.id === p.id && e.env === p.env)
    // One proposal needs only a few neighbours to compare with, coloured ones first.
    const neighbours = projects.filter((p) => !entryOf(p)).sort((a, b) => !!b.icon - !!a.icon)
    const shown = chosen.length === 1 ? [...projects.filter(entryOf), ...neighbours.slice(0, 7)] : projects
    const row = (p) => {
      const entry = entryOf(p)
      return `<div class="row${entry ? " new" : ""}">${entry ? tile(entry.src, 16) : currentTile(p, dark)}<span>${escape(nameOf(p))}</span></div>`
    }
    const groups = [...Map.groupBy(shown, (p) => p.env.name)].map(
      ([name, members]) => (name ? `<b>${escape(name)}</b>` : "") + members.map(row).join(""),
    )
    return `<div class="side ${dark ? "dark" : "light"}">${groups.join("")}</div>`
  }
  const card = (e) =>
    `<div class="card"><h2>${escape(e.key)} · ${escape(e.label)}</h2><p>${escape([base(e.directory), e.env.name, e.color, e.background].filter(Boolean).join(" · "))}</p><div class="sizes">${[64, 32, 16].map((s) => tile(e.src, s)).join("")}<canvas width="16" height="16"></canvas></div></div>`

  // Proposals for one project compete, so each gets its own sidebar; otherwise they share one.
  const single = new Set(entries.map((e) => `${e.env.name} ${e.id}`)).size === 1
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
.side b{display:block;padding:8px 8px 2px;font-size:11px;opacity:.7}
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

function backup(env, p) {
  const image = decode(p.icon?.override)
  if (!image) return
  mkdirSync(BACKUPS, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const name = [env.name?.replace(/[^\w-]+/g, "_"), base(p.canonical), p.icon.color ?? "nocolor", stamp].filter(Boolean).join("-")
  const file = join(BACKUPS, `${name}.${image.ext}`)
  writeFileSync(file, image.bytes)
  console.log(`Backup: ${file}`)
}

async function patchIcon(env, p, icon) {
  const body = JSON.stringify({ icon })
  if (body.length > maxBody(env)) fail(`Image too large (${body.length} bytes, at most ${maxBody(env)}). Simplify it or use a PNG.`)
  await api(env, "patch", `/api/project/${p.id}`, "--data", body)
  const saved = (await allProjects(env)).find((x) => x.id === p.id)?.icon ?? {}
  for (const [key, value] of Object.entries(icon))
    if ((saved[key] ?? "") !== value) fail(`${nameOf(p)}: ${key} was not saved`)
}

async function set(env, directory, color, file, replace) {
  checkColor(color)
  const p = await findProject(env, directory)
  if (p.icon?.override && !replace) fail(`${nameOf(p)} already has an image. Ask the user, then add --replace.`)
  const { mime, bytes } = await loadImage(file)
  const override = dataURL(mime, bytes)
  backup(env, p)
  await patchIcon(env, p, { color, override })
  console.log(`Set: ${nameOf(p)} (${[color, env.name].filter(Boolean).join(", ")})`)
}

async function clear(env, directory) {
  const p = await findProject(env, directory)
  backup(env, p)
  await patchIcon(env, p, { override: "" })
  console.log(`Image removed: ${nameOf(p)}`)
}

const usage =
  "Usage: icons.mjs list | build <spec.json> <outdir> | set <directory> <color> <file> [--replace] | clear <directory>\nlist, set and clear take --env <name>."

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { replace: { type: "boolean" }, env: { type: "string" } },
  })
  const [command, ...rest] = positionals
  const arity = { list: 0, build: 2, set: 3, clear: 1 }[command]
  if (rest.length !== arity) fail(usage)
  const environments = loadEnvironments()
  if (command === "list") return list(values.env === undefined ? environments : [pickEnvironment(environments, values.env)])
  if (command === "build") return build(environments, ...rest)
  const env = pickEnvironment(environments, values.env)
  return command === "set" ? set(env, ...rest, values.replace) : clear(env, ...rest)
}

await main().catch((e) => fail(e.stderr || e.message))
