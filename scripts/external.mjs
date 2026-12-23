#!/usr/bin/env node
// Keeps unmodified copies of skills maintained elsewhere (external.json) under external/<source>/,
// and generates the install groups and the README table that mark them as external.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, relative, resolve, sep } from "node:path"

const BASE_URL = process.env.EXTERNAL_BASE_URL ?? "https://github.com"
const GROUPS = ".claude-plugin/marketplace.json"
const TABLE = /(<!-- external:start -->\n).*?(<!-- external:end -->)/s

const read = (file) => readFileSync(file, "utf8")
const json = (value) => JSON.stringify(value, null, 2) + "\n"
const sources = JSON.parse(read("external.json"))
const home = (source) => join("external", source.name)
const url = (source) => `https://github.com/${source.repo}`
const folders = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((f) => f.isDirectory())
        .map((f) => f.name)
        .sort()
    : []

/** Hash over paths and contents. Symlinks could point anywhere once installed, so they are refused. */
function hash(path) {
  const sum = createHash("sha256")
  const walk = (file, name) => {
    sum.update(`${name}\0`).update(readFileSync(file)).update("\0")
  }
  const entries = readdirSync(path, { recursive: true, withFileTypes: true }).map((f) => ({ f, file: join(f.parentPath, f.name) }))
  for (const { f, file } of entries.sort((a, b) => (a.file < b.file ? -1 : 1))) {
    if (f.isSymbolicLink()) throw new Error(`${file}: symlink`)
    if (f.isFile()) walk(file, relative(path, file).split(sep).join("/"))
  }
  return sum.digest("hex")
}
const hashFile = (file) => createHash("sha256").update(readFileSync(file)).digest("hex")

function sync(source) {
  const work = mkdtempSync(join(tmpdir(), "external-"))
  try {
    const clone = join(work, "clone")
    execFileSync("git", ["clone", "--quiet", "--depth", "1", `${BASE_URL}/${source.repo}`, clone], { stdio: ["ignore", "ignore", "inherit"] })
    const inside = (path) => {
      const full = resolve(clone, path)
      if (!full.startsWith(clone + sep)) throw new Error(`${source.name}: ${path} is outside the repo`)
      return full
    }

    const stage = join(work, "stage")
    mkdirSync(stage)
    const state = { repo: url(source), commit: "", license: source.license, licenseFiles: {}, skills: {} }
    for (const file of source.licenseFiles) {
      cpSync(inside(file), join(stage, file))
      state.licenseFiles[file] = hashFile(join(stage, file))
    }
    const paths = source.skills ?? JSON.parse(read(inside(source.manifest))).skills
    for (const path of paths) {
      const from = inside(path)
      const name = basename(from)
      if (!/^[a-z\d][a-z\d-]*$/.test(name)) throw new Error(`${source.name}: "${name}" is not a skill name`)
      if (!existsSync(join(from, "SKILL.md"))) throw new Error(`${source.name}: no skill at ${path}`)
      if (state.skills[name]) throw new Error(`${name} exists twice in ${source.name}`)
      state.skills[name] = { path: relative(clone, from).split(sep).join("/"), sha256: hash(from) }
      cpSync(from, join(stage, name), { recursive: true })
    }

    // The commit alone is no change: otherwise every upstream commit would ask for an update.
    const file = join(home(source), "SOURCE.json")
    const before = existsSync(file) && JSON.parse(read(file))
    if (before && json({ ...before, commit: "" }) === json(state)) return console.log(`${source.name}: up to date`)

    state.commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: clone, encoding: "utf8" }).trim()
    writeFileSync(join(stage, "SOURCE.json"), json(state))
    rmSync(home(source), { recursive: true, force: true })
    cpSync(stage, home(source), { recursive: true })
    console.log(`${source.name}: ${Object.keys(state.skills).length} skills at ${state.commit.slice(0, 7)}`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/** The generated files as they should be: { path: content }. */
function generated() {
  const seen = new Set()
  for (const name of [folders("skills"), ...sources.map((s) => folders(home(s)))].flat()) {
    if (seen.has(name)) throw new Error(`${name} exists twice: leave one of them out in external.json`)
    seen.add(name)
  }
  const group = (name, description, dir) => ({ name, description, source: "./", skills: folders(dir).map((s) => `./${dir}/${s}`) })
  const groups = {
    name: "marmer",
    owner: { name: "Mariano Mertinat" },
    plugins: [
      group("marmer", "Skills maintained in this repo", "skills"),
      ...sources.map((s) => group(`external-${s.name}`, `Unmodified copies, maintained by ${s.author} at ${url(s)}`, `external/${s.name}`)),
    ].filter((g) => g.skills.length),
  }
  const rows = sources.map((s) => {
    const skills = folders(home(s)).map((name) => `\`${name}\``)
    return `| [${s.author}](${url(s)}) | [${s.license}](external/${s.name}/${s.licenseFiles[0]}) | ${skills.join(", ")} |\n`
  })
  const table = `| Maintained by | License | Skills |\n|---|---|---|\n${rows.join("")}`
  return { [GROUPS]: json(groups), "README.md": read("README.md").replace(TABLE, (_, start, end) => start + table + end) }
}

function generate() {
  for (const [file, content] of Object.entries(generated())) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

function check() {
  const problems = []
  const verify = (path, expected, actual) => {
    const found = existsSync(path) && actual(path)
    if (found !== expected) problems.push(`${path}: differs from the original. Change it upstream, or restore it with: npm run external sync`)
  }
  for (const source of sources) {
    const file = join(home(source), "SOURCE.json")
    if (!existsSync(file)) {
      problems.push(`${file}: missing, run: npm run external sync ${source.name}`)
      continue
    }
    const { licenseFiles, skills } = JSON.parse(read(file))
    for (const [name, sha256] of Object.entries(licenseFiles)) verify(join(home(source), name), sha256, hashFile)
    for (const [name, { sha256 }] of Object.entries(skills)) verify(join(home(source), name), sha256, hash)
    for (const name of folders(home(source))) if (!skills[name]) problems.push(`${join(home(source), name)}: not from ${url(source)}`)
  }
  for (const name of folders("external")) if (!sources.some((s) => s.name === name)) problems.push(`external/${name}: not in external.json`)
  for (const [file, content] of Object.entries(generated()))
    if (!existsSync(file) || read(file) !== content) problems.push(`${file}: outdated, run: npm run external generate`)
  if (problems.length) throw new Error(problems.join("\n"))
  console.log("External skills match their originals")
}

const [command, ...names] = process.argv.slice(2)
const commands = {
  names: () => console.log(sources.map((s) => s.name).join("\n")),
  sync: () => {
    const unknown = names.filter((name) => !sources.some((s) => s.name === name))
    if (unknown.length) throw new Error(`Not in external.json: ${unknown.join(", ")}`)
    for (const source of sources) if (!names.length || names.includes(source.name)) sync(source)
    generate()
  },
  generate,
  check,
}
try {
  if (!commands[command]) throw new Error("Usage: external.mjs names | sync [name...] | generate | check")
  commands[command]()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
