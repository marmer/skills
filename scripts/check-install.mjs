#!/usr/bin/env node
// Installs this repo with `npx skills add` into an empty project and compares the result with the skills it offers.
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"

const CLI = "skills@1.12.2"
const repo = resolve(import.meta.dirname, "..")
const { plugins } = JSON.parse(readFileSync(join(repo, ".claude-plugin/marketplace.json"), "utf8"))
const sources = plugins.flatMap((p) => p.skills).map((path) => join(repo, path))
const project = mkdtempSync(join(tmpdir(), "skills-install-"))
const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(dir.length + 1))
    .sort()

const problems = []
try {
  execFileSync("npx", ["-y", CLI, "add", repo, "--skill", "*", "--agent", "opencode", "--copy", "-y", "--no-telemetry"], {
    cwd: project,
    stdio: ["ignore", "ignore", "inherit"],
  })
  for (const source of sources) {
    const name = basename(source)
    const installed = join(project, ".agents/skills", name)
    if (!existsSync(installed)) problems.push(`${name}: not installed`)
    else
      for (const file of files(source)) {
        const copy = join(installed, file)
        if (!existsSync(copy) || !readFileSync(copy).equals(readFileSync(join(source, file)))) problems.push(`${name}/${file}: missing or different`)
      }
  }
} finally {
  rmSync(project, { recursive: true, force: true })
}
if (problems.length) {
  console.error(problems.join("\n"))
  process.exit(1)
}
console.log(`Installable: ${sources.map((s) => basename(s)).join(", ")}`)
