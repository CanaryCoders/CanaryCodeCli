export * as Environment from "./environment.js"

/** Accept an existing opencode setup, with CanaryCode settings taking precedence. */
export function aliasLegacy(name: string, env: NodeJS.ProcessEnv = process.env) {
  if (!name.startsWith("CANARYCODE_") || env[name] !== undefined) return env[name]
  const legacy = `OPENCODE_${name.slice("CANARYCODE_".length)}`
  if (env[legacy] === undefined) return undefined
  env[name] = env[legacy]
  return env[legacy]
}

export function applyLegacy(env: NodeJS.ProcessEnv = process.env) {
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith("OPENCODE_") || value === undefined) continue
    const current = `CANARYCODE_${name.slice("OPENCODE_".length)}`
    if (env[current] === undefined) env[current] = value
  }
}
