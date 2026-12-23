// The OpenCode servers icons can be set on, and how to call their API.
import { execFile } from "node:child_process"
import { existsSync, globSync, readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)
export const CONFIG = join(homedir(), ".config/opencode-project-icon/environments.json")
const LOCAL = { local: true }

const home = (path) => path.replace(/^~(?=\/)/, homedir())

function check(env, i, all) {
  const { name, url, cli, frame } = env
  if (!name) throw new Error(`${CONFIG}: environment ${i + 1} has no "name"`)
  if (all.findIndex((e) => e.name === name) !== i) throw new Error(`${CONFIG}: has "${name}" twice`)
  if (url && cli) throw new Error(`${CONFIG}: ${name} takes "url" or "cli", not both`)
  const valid = Array.isArray(frame) && [1, 2].includes(frame.length) && frame.every((c) => /^#[\da-f]{6}$/i.test(c))
  if (frame !== undefined && !valid) throw new Error(`${CONFIG}: the "frame" of ${name} must be one or two colours like #22c55e`)
  return { ...env, local: !url && !cli }
}

/** The configured environments, or the local server alone, unnamed and without a frame. */
export function loadEnvironments() {
  if (!existsSync(CONFIG)) return [LOCAL]
  const { environments } = JSON.parse(readFileSync(CONFIG, "utf8"))
  if (!environments?.length) throw new Error(`${CONFIG}: "environments" is empty`)
  return environments.map(check)
}

/** Without a name: the local server. */
export function pickEnvironment(environments, name) {
  const found = name === undefined ? environments.find((e) => e.local) : environments.find((e) => e.name === name)
  if (found) return found
  const known = environments.map((e) => e.name).filter(Boolean).join(", ") || `none, see ${CONFIG}`
  throw new Error(name === undefined ? `Say which environment with --env: ${known}` : `Unknown environment "${name}". Known: ${known}`)
}

/** The CLI's path may hold a version, so it can be a pattern: the newest match counts. */
function cliOf({ name, cli }) {
  if (!cli) return "opencode"
  const newest = globSync(home(cli)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
  if (!newest) throw new Error(`${name}: no CLI at ${cli}`)
  return newest
}

function passwordOf({ name, passwordFile }) {
  if (!passwordFile) return {}
  const file = home(passwordFile)
  if (!existsSync(file)) throw new Error(`${name}: the password file ${passwordFile} is missing`)
  return { OPENCODE_PASSWORD: readFileSync(file, "utf8").trim() }
}

/** `opencode api` takes the body only as an argument: Linux caps one at 128 KiB, Windows the whole line at 32 KiB. */
export const maxBody = (env) => (env.cli?.endsWith(".exe") ? 30_000 : 120_000)

export async function api(env, ...args) {
  const cli = cliOf(env)
  const server = env.url ? ["--server", env.url] : []
  const options = { maxBuffer: 256 << 20, env: { ...process.env, ...passwordOf(env) }, timeout: 60_000 }
  // A Windows program cannot start in a Linux directory.
  if (cli.endsWith(".exe")) options.cwd = dirname(cli)
  // An error of the API arrives as JSON on stdout, together with a failing exit code.
  const { stdout } = await run(cli, ["api", ...server, ...args], options).catch((e) => {
    if (e.stdout?.trim().startsWith("{")) return e
    // Not e.message: it repeats the whole command line, body included.
    throw new Error(e.stderr?.trim() || `${cli} failed (${e.code ?? e.signal})`)
  })
  let body
  try {
    body = JSON.parse(stdout)
  } catch {
    throw new Error(`${env.name ?? cli}: no JSON in the answer to ${args.slice(0, 2).join(" ")} (${stdout.length} bytes)`)
  }
  if (body?._tag) throw Object.assign(new Error(body.message ?? body._tag), { tag: body._tag })
  return body
}
