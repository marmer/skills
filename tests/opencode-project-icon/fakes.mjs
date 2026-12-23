// A sandbox with a fake `opencode` (projects live in a JSON file, a second one stands for a remote server) and a
// fake `magick` on the PATH.
import { execFile } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "../..")
const SCRIPT = join(ROOT, "skills/opencode-project-icon/scripts/icons.mjs")

const OPENCODE = `#!${process.execPath}
const fs = require("node:fs")
if (process.env.FAKE_SILENT) process.exit(0)
const args = process.argv.slice(3)
const remote = args[0] === "--server"
if (remote && args.splice(0, 2)[1] !== "https://remote.example") throw new Error("Could not reach server")
if (remote && process.env.OPENCODE_PASSWORD !== "secret") throw new Error("rejected the password")
if (!remote && process.env.OPENCODE_PASSWORD) throw new Error("password sent to the wrong server")
const file = remote || __filename.endsWith(".exe") ? process.env.FAKE_REMOTE : process.env.FAKE_PROJECTS
const [method, path, , data] = args
const projects = JSON.parse(fs.readFileSync(file, "utf8"))
const reply = (body) => console.log(JSON.stringify(body))
if (path.startsWith("/api/location")) {
  const directory = decodeURIComponent(path.split("=")[1])
  const project = projects.filter((p) => directory === p.canonical || directory.startsWith(p.canonical + "/")).at(-1)
  reply({ project: { id: project?.id ?? "global" } })
} else if (path.startsWith("/api/fs/list")) {
  const project = projects.find((p) => p.canonical === decodeURIComponent(path.split("=")[1]))
  if (!project.files) {
    reply({ _tag: "LocationNotFoundError", message: "Location not found" })
    process.exit(1)
  }
  reply({ data: project.files.map((path) => ({ path })) })
} else if (method === "get") reply({ data: projects })
else {
  const project = projects.find((p) => p.id === path.split("/").at(-1))
  if (!process.env.FAKE_IGNORE_PATCH) project.icon = { ...project.icon, ...JSON.parse(data).icon }
  fs.writeFileSync(file, JSON.stringify(projects))
  reply({ data: project })
}
`

// "identify" lists the frames of an icon file, a histogram answers with FAKE_HISTOGRAM, anything else is a PNG.
const MAGICK = `#!${process.execPath}
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args.some((a) => a.startsWith("roundrectangle"))) process.stdout.write("framed " + args.filter((a) => /^(xc:)?#/.test(a)).join(" "))
else if (args[0] === "identify") console.log("16 0\\n48 1\\n32 2")
else if (args.includes("histogram:info:-")) {
  const failed = __dirname + "/failed-once"
  if (process.env.FAKE_FLAKY && !fs.existsSync(failed)) {
    fs.writeFileSync(failed, "")
    process.exit(1)
  }
  if (!process.env.FAKE_HISTOGRAM) process.exit(1)
  console.log(process.env.FAKE_HISTOGRAM)
} else process.stdout.write("PNG of " + args[0].split("/").at(-1))
`

/**
 * projects: { name: icon | undefined }. The directories sit in the repo, since the script skips those in /tmp.
 * remote: the same for a Windows server, with { icon, files } per name; without files the directory is gone.
 */
export function sandbox(t, projects, remote = {}) {
  mkdirSync(join(ROOT, ".tmp"), { recursive: true })
  const dir = mkdtempSync(join(ROOT, ".tmp/test-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const bin = join(dir, "bin")
  mkdirSync(bin)
  for (const [name, source] of Object.entries({ opencode: OPENCODE, magick: MAGICK, "opencode-cli.exe": OPENCODE })) {
    // Node would read an extensionless file as ESM because of the package.json above it.
    writeFileSync(join(bin, "package.json"), '{"type":"commonjs"}')
    writeFileSync(join(bin, name), source)
    chmodSync(join(bin, name), 0o755)
  }
  const store = join(dir, "projects.json")
  const list = Object.entries(projects).map(([name, icon], i) => {
    const canonical = join(dir, name)
    mkdirSync(canonical)
    return { id: `id-${name}`, canonical, icon, time: { active: 1000 - i } }
  })
  writeFileSync(store, JSON.stringify(list))
  const remoteStore = join(dir, "remote.json")
  const remoteList = Object.entries(remote).map(([name, { icon, files }], i) => {
    return { id: `id-${name}`, canonical: `C:\\work\\${name}`, icon, files, time: { active: 1000 - i } }
  })
  writeFileSync(remoteStore, JSON.stringify(remoteList))
  const iconIn = (file, name) => JSON.parse(readFileSync(file, "utf8")).find((p) => p.id === `id-${name}`).icon
  return {
    dir,
    path: (...parts) => join(dir, ...parts),
    icon: (name) => iconIn(store, name),
    remoteIcon: (name) => iconIn(remoteStore, name),
    environments(...environments) {
      mkdirSync(join(dir, ".config/opencode-project-icon"), { recursive: true })
      writeFileSync(join(dir, ".config/opencode-project-icon/environments.json"), JSON.stringify({ environments }))
    },
    write(name, content) {
      writeFileSync(join(dir, name), content)
      return join(dir, name)
    },
    icons: (args, env = {}) =>
      new Promise((done) =>
        execFile(
          process.execPath,
          [SCRIPT, ...args],
          { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: dir, FAKE_PROJECTS: store, FAKE_REMOTE: remoteStore, ...env } },
          (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr }),
        ),
      ),
  }
}

export const svgURL = (fill) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${fill}"/></svg>`).toString("base64")}`
