import path from "path"
import fs from "fs"
import os from "os"
import { Context, Effect, Layer } from "effect"
// XDG on runtimes with a home directory; one tmp-rooted directory on workerd.
// The variants resolve through the `workerd` bundle condition, like the
// native-module stubs, so no runtime sniffing happens here.
import { roots } from "#global-roots"
import { Flock } from "./flock.js"
import { makeGlobalNode } from "./effect/app-node.js"
import { Environment } from "./environment.js"

const app = "canarycode"
const { data, cache, config, state, tmp } = roots(app)
const legacy = roots("opencode")
// Keep existing installations usable during the rebrand. Explicit CanaryCode
// directories win; legacy paths are fallbacks rather than moves.
const dataRoot =
  fs.existsSync(data) || !process.env.OPENCODE_TEST_HOME
    ? data
    : !process.env.XDG_DATA_HOME && fs.existsSync(path.join(os.homedir(), ".opencode", "data"))
      ? path.join(os.homedir(), ".opencode", "data")
      : legacy.data
const configRoot = fs.existsSync(config) || !process.env.OPENCODE_TEST_HOME ? config : legacy.config
const cacheRoot = fs.existsSync(cache) || !process.env.OPENCODE_TEST_HOME ? cache : legacy.cache
const stateRoot = fs.existsSync(state) || !process.env.OPENCODE_TEST_HOME ? state : legacy.state

const paths = {
  get home() {
    return Environment.aliasLegacy("CANARYCODE_TEST_HOME") ?? os.homedir()
  },
  data: dataRoot,
  bin: path.join(cacheRoot, "bin"),
  log: path.join(dataRoot, "log"),
  repos: path.join(dataRoot, "repos"),
  cache: cacheRoot,
  config: configRoot,
  state: stateRoot,
  tmp,
}

export const Path = paths

Flock.setGlobal({ state })

export class Service extends Context.Service<Service, Interface>()("@canarycode/Global") {}

export interface Interface {
  readonly home: string
  readonly data: string
  readonly cache: string
  readonly config: string
  readonly state: string
  readonly tmp: string
  readonly bin: string
  readonly log: string
  readonly repos: string
}

export function make(input: Partial<Interface> = {}): Interface {
  // The acquired service canonicalizes default tmp; use it instead of Path.tmp for path comparisons.
  return {
    home: Path.home,
    data: Path.data,
    bin: Path.bin,
    log: Path.log,
    repos: Path.repos,
    cache: Path.cache,
    config: Environment.aliasLegacy("CANARYCODE_CONFIG_DIR") ?? Path.config,
    state: Path.state,
    tmp: input.tmp ?? Path.tmp,
    ...input,
  }
}

const acquire = (input: Partial<Interface>) =>
  Effect.gen(function* () {
    const service = Service.of(make(input))
    yield* Effect.promise(() =>
      Promise.all(
        [service.data, service.config, service.state, service.log, service.bin, service.repos, service.tmp].map(
          (directory) => fs.promises.mkdir(directory, { recursive: true }),
        ),
      ),
    )
    const canonicalTmp = yield* Effect.promise(() => fs.promises.realpath(service.tmp))
    return Service.of({ ...service, tmp: input.tmp ?? canonicalTmp })
  })

const layer = Layer.effect(
  Service,
  Effect.suspend(() => acquire({})),
)

export const node = makeGlobalNode({ service: Service, layer: layer, deps: [] })

export const layerWith = (input: Partial<Interface>) => Layer.effect(Service, acquire(input))

export * as Global from "./global.js"
