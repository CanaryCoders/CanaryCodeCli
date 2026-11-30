export * as Provider from "./provider.js"

import { Context, Effect, Layer, Option, Schema, Stream, Struct } from "effect"
import { Provider } from "@canarycode/schema/provider"
import { Model } from "@canarycode/schema/model"
import { makeLocationNode } from "@canarycode/util/effect/app-node"
import { HttpTimeout, type ProviderPackage } from "@canarycode/ai/effect"
import { Npm } from "@canarycode/util/npm"
import type { DeepMutable } from "./schema.js"
import { importModule, resolveModule } from "@canarycode/util/runtime-import"
import { Bus } from "./bus.js"
import { Integration } from "./integration.js"
import { State } from "./state.js"
import { IntegrationConnection } from "./integration/connection.js"
import { Credential } from "@canarycode/schema/credential"
import { Location } from "./location.js"
import { freeze } from "immer"
import { AISDKNative } from "./aisdk-native.js"

export { AISDK_PREFIX, aisdk, isAISDK, mergeHeaders, mergeOverlay, packageName } from "./aisdk-native.js"

export const ID = Provider.ID
export type ID = typeof ID.Type

export class LoadError extends Schema.TaggedError<LoadError>()("Provider.LoadError", {
  package: Schema.String,
  cause: Schema.Defect(),
}) {}

const packages = new Map<string, Promise<unknown>>()
const builtins = new Map<string, () => Promise<unknown>>([
  ["@canarycode/ai/providers/alibaba", () => import("@canarycode/ai/providers/alibaba")],
  ["@canarycode/ai/providers/alibaba/chat", () => import("@canarycode/ai/providers/alibaba/chat")],
  ["@canarycode/ai/providers/alibaba/messages", () => import("@canarycode/ai/providers/alibaba/messages")],
  ["@canarycode/ai/providers/alibaba/responses", () => import("@canarycode/ai/providers/alibaba/responses")],
  ["@canarycode/ai/providers/alibaba/images", () => import("@canarycode/ai/providers/alibaba/images")],
  ["@canarycode/ai/providers/alibaba/embeddings", () => import("@canarycode/ai/providers/alibaba/embeddings")],
  ["@canarycode/ai/providers/amazon-bedrock", () => import("@canarycode/ai/providers/amazon-bedrock")],
  ["@canarycode/ai/providers/amazon-bedrock/mantle", () => import("@canarycode/ai/providers/amazon-bedrock/mantle")],
  [
    "@canarycode/ai/providers/amazon-bedrock/mantle/chat",
    () => import("@canarycode/ai/providers/amazon-bedrock/mantle/chat"),
  ],
  [
    "@canarycode/ai/providers/amazon-bedrock/mantle/messages",
    () => import("@canarycode/ai/providers/amazon-bedrock/mantle/messages"),
  ],
  [
    "@canarycode/ai/providers/amazon-bedrock/mantle/responses",
    () => import("@canarycode/ai/providers/amazon-bedrock/mantle/responses"),
  ],
  ["@canarycode/ai/providers/anthropic", () => import("@canarycode/ai/providers/anthropic")],
  ["@canarycode/ai/providers/anthropic-compatible", () => import("@canarycode/ai/providers/anthropic-compatible")],
  ["@canarycode/ai/providers/azure", () => import("@canarycode/ai/providers/azure")],
  ["@canarycode/ai/providers/azure/chat", () => import("@canarycode/ai/providers/azure/chat")],
  ["@canarycode/ai/providers/azure/responses", () => import("@canarycode/ai/providers/azure/responses")],
  ["@canarycode/ai/providers/azure/images", () => import("@canarycode/ai/providers/azure/images")],
  ["@canarycode/ai/providers/azure/embeddings", () => import("@canarycode/ai/providers/azure/embeddings")],
  ["@canarycode/ai/providers/azure/messages", () => import("@canarycode/ai/providers/azure/messages")],
  ["@canarycode/ai/providers/baseten", () => import("@canarycode/ai/providers/baseten")],
  ["@canarycode/ai/providers/baseten/decisions", () => import("@canarycode/ai/providers/baseten/decisions")],
  ["@canarycode/ai/providers/byteplus/videos", () => import("@canarycode/ai/providers/byteplus/videos")],
  ["@canarycode/ai/providers/cerebras", () => import("@canarycode/ai/providers/cerebras")],
  ["@canarycode/ai/providers/cloudflare-ai-gateway", () => import("@canarycode/ai/providers/cloudflare-ai-gateway")],
  [
    "@canarycode/ai/providers/cloudflare-ai-gateway/decisions",
    () => import("@canarycode/ai/providers/cloudflare-ai-gateway/decisions"),
  ],
  ["@canarycode/ai/providers/cloudflare-workers-ai", () => import("@canarycode/ai/providers/cloudflare-workers-ai")],
  [
    "@canarycode/ai/providers/cloudflare-workers-ai/decisions",
    () => import("@canarycode/ai/providers/cloudflare-workers-ai/decisions"),
  ],
  [
    "@canarycode/ai/providers/cloudflare-workers-ai/images",
    () => import("@canarycode/ai/providers/cloudflare-workers-ai/images"),
  ],
  ["@canarycode/ai/providers/cohere", () => import("@canarycode/ai/providers/cohere")],
  ["@canarycode/ai/providers/cohere/chat", () => import("@canarycode/ai/providers/cohere/chat")],
  ["@canarycode/ai/providers/cohere/embeddings", () => import("@canarycode/ai/providers/cohere/embeddings")],
  ["@canarycode/ai/providers/deepinfra", () => import("@canarycode/ai/providers/deepinfra")],
  ["@canarycode/ai/providers/deepinfra/embeddings", () => import("@canarycode/ai/providers/deepinfra/embeddings")],
  ["@canarycode/ai/providers/deepseek", () => import("@canarycode/ai/providers/deepseek")],
  ["@canarycode/ai/providers/digitalocean", () => import("@canarycode/ai/providers/digitalocean")],
  ["@canarycode/ai/providers/digitalocean/decisions", () => import("@canarycode/ai/providers/digitalocean/decisions")],
  ["@canarycode/ai/providers/digitalocean/embeddings", () => import("@canarycode/ai/providers/digitalocean/embeddings")],
  ["@canarycode/ai/providers/digitalocean/images", () => import("@canarycode/ai/providers/digitalocean/images")],
  ["@canarycode/ai/providers/digitalocean/responses", () => import("@canarycode/ai/providers/digitalocean/responses")],
  ["@canarycode/ai/providers/fireworks", () => import("@canarycode/ai/providers/fireworks")],
  ["@canarycode/ai/providers/fireworks/embeddings", () => import("@canarycode/ai/providers/fireworks/embeddings")],
  ["@canarycode/ai/providers/google", () => import("@canarycode/ai/providers/google")],
  ["@canarycode/ai/providers/google/decisions", () => import("@canarycode/ai/providers/google/decisions")],
  ["@canarycode/ai/providers/google/interactions", () => import("@canarycode/ai/providers/google/interactions")],
  ["@canarycode/ai/providers/google/embeddings", () => import("@canarycode/ai/providers/google/embeddings")],
  ["@canarycode/ai/providers/google/images", () => import("@canarycode/ai/providers/google/images")],
  ["@canarycode/ai/providers/google/videos", () => import("@canarycode/ai/providers/google/videos")],
  ["@canarycode/ai/providers/google-vertex", () => import("@canarycode/ai/providers/google-vertex")],
  ["@canarycode/ai/providers/google-vertex/chat", () => import("@canarycode/ai/providers/google-vertex/chat")],
  ["@canarycode/ai/providers/google-vertex/gemini", () => import("@canarycode/ai/providers/google-vertex/gemini")],
  [
    "@canarycode/ai/providers/google-vertex/interactions",
    () => import("@canarycode/ai/providers/google-vertex/interactions"),
  ],
  ["@canarycode/ai/providers/google-vertex/messages", () => import("@canarycode/ai/providers/google-vertex/messages")],
  ["@canarycode/ai/providers/google-vertex/mistral", () => import("@canarycode/ai/providers/google-vertex/mistral")],
  ["@canarycode/ai/providers/google-vertex/responses", () => import("@canarycode/ai/providers/google-vertex/responses")],
  ["@canarycode/ai/providers/google-vertex/embeddings", () => import("@canarycode/ai/providers/google-vertex/embeddings")],
  ["@canarycode/ai/providers/google-vertex/images", () => import("@canarycode/ai/providers/google-vertex/images")],
  ["@canarycode/ai/providers/google-vertex-messages", () => import("@canarycode/ai/providers/google-vertex-messages")],
  ["@canarycode/ai/providers/groq", () => import("@canarycode/ai/providers/groq")],
  ["@canarycode/ai/providers/meta", () => import("@canarycode/ai/providers/meta")],
  ["@canarycode/ai/providers/meta/chat", () => import("@canarycode/ai/providers/meta/chat")],
  ["@canarycode/ai/providers/meta/images", () => import("@canarycode/ai/providers/meta/images")],
  ["@canarycode/ai/providers/meta/messages", () => import("@canarycode/ai/providers/meta/messages")],
  ["@canarycode/ai/providers/meta/responses", () => import("@canarycode/ai/providers/meta/responses")],
  ["@canarycode/ai/providers/minimax", () => import("@canarycode/ai/providers/minimax")],
  ["@canarycode/ai/providers/minimax/chat", () => import("@canarycode/ai/providers/minimax/chat")],
  ["@canarycode/ai/providers/minimax/images", () => import("@canarycode/ai/providers/minimax/images")],
  ["@canarycode/ai/providers/minimax/messages", () => import("@canarycode/ai/providers/minimax/messages")],
  ["@canarycode/ai/providers/minimax/responses", () => import("@canarycode/ai/providers/minimax/responses")],
  ["@canarycode/ai/providers/minimax/videos", () => import("@canarycode/ai/providers/minimax/videos")],
  ["@canarycode/ai/providers/mistral", () => import("@canarycode/ai/providers/mistral")],
  ["@canarycode/ai/providers/moonshot", () => import("@canarycode/ai/providers/moonshot")],
  ["@canarycode/ai/providers/moonshot/chat", () => import("@canarycode/ai/providers/moonshot/chat")],
  ["@canarycode/ai/providers/moonshot/messages", () => import("@canarycode/ai/providers/moonshot/messages")],
  ["@canarycode/ai/providers/moonshot/responses", () => import("@canarycode/ai/providers/moonshot/responses")],
  ["@canarycode/ai/providers/openai", () => import("@canarycode/ai/providers/openai")],
  ["@canarycode/ai/providers/openai/chat", () => import("@canarycode/ai/providers/openai/chat")],
  ["@canarycode/ai/providers/openai/responses", () => import("@canarycode/ai/providers/openai/responses")],
  ["@canarycode/ai/providers/openai/images", () => import("@canarycode/ai/providers/openai/images")],
  ["@canarycode/ai/providers/openai/embeddings", () => import("@canarycode/ai/providers/openai/embeddings")],
  ["@canarycode/ai/providers/openai-compatible", () => import("@canarycode/ai/providers/openai-compatible")],
  [
    "@canarycode/ai/providers/openai-compatible/responses",
    () => import("@canarycode/ai/providers/openai-compatible/responses"),
  ],
  ["@canarycode/ai/providers/openai-compatible/images", () => import("@canarycode/ai/providers/openai-compatible/images")],
  [
    "@canarycode/ai/providers/openai-compatible/decisions",
    () => import("@canarycode/ai/providers/openai-compatible/decisions"),
  ],
  [
    "@canarycode/ai/providers/openai-compatible/embeddings",
    () => import("@canarycode/ai/providers/openai-compatible/embeddings"),
  ],
  [
    "@canarycode/ai/providers/openai-compatible-responses",
    () => import("@canarycode/ai/providers/openai-compatible-responses"),
  ],
  ["@canarycode/ai/providers/canarycode/decisions", () => import("@canarycode/ai/providers/canarycode/decisions")],
  ["@canarycode/ai/providers/openrouter", () => import("@canarycode/ai/providers/openrouter")],
  ["@canarycode/ai/providers/openrouter/decisions", () => import("@canarycode/ai/providers/openrouter/decisions")],
  ["@canarycode/ai/providers/openrouter/embeddings", () => import("@canarycode/ai/providers/openrouter/embeddings")],
  ["@canarycode/ai/providers/openrouter/images", () => import("@canarycode/ai/providers/openrouter/images")],
  ["@canarycode/ai/providers/openrouter/videos", () => import("@canarycode/ai/providers/openrouter/videos")],
  ["@canarycode/ai/providers/openrouter/responses", () => import("@canarycode/ai/providers/openrouter/responses")],
  ["@canarycode/ai/providers/togetherai", () => import("@canarycode/ai/providers/togetherai")],
  ["@canarycode/ai/providers/typesafe-ai/decisions", () => import("@canarycode/ai/providers/typesafe-ai/decisions")],
  ["@canarycode/ai/providers/venice", () => import("@canarycode/ai/providers/venice")],
  ["@canarycode/ai/providers/venice/responses", () => import("@canarycode/ai/providers/venice/responses")],
  ["@canarycode/ai/providers/volcengine/videos", () => import("@canarycode/ai/providers/volcengine/videos")],
  ["@canarycode/ai/providers/vercel-ai-gateway", () => import("@canarycode/ai/providers/vercel-ai-gateway")],
  ["@canarycode/ai/providers/vercel-ai-gateway/chat", () => import("@canarycode/ai/providers/vercel-ai-gateway/chat")],
  [
    "@canarycode/ai/providers/vercel-ai-gateway/messages",
    () => import("@canarycode/ai/providers/vercel-ai-gateway/messages"),
  ],
  [
    "@canarycode/ai/providers/vercel-ai-gateway/responses",
    () => import("@canarycode/ai/providers/vercel-ai-gateway/responses"),
  ],
  [
    "@canarycode/ai/providers/vercel-ai-gateway/decisions",
    () => import("@canarycode/ai/providers/vercel-ai-gateway/decisions"),
  ],
  ["@canarycode/ai/providers/vercel-ai-gateway/images", () => import("@canarycode/ai/providers/vercel-ai-gateway/images")],
  [
    "@canarycode/ai/providers/vercel-ai-gateway/embeddings",
    () => import("@canarycode/ai/providers/vercel-ai-gateway/embeddings"),
  ],
  ["@canarycode/ai/providers/xai", () => import("@canarycode/ai/providers/xai")],
  ["@canarycode/ai/providers/xai/images", () => import("@canarycode/ai/providers/xai/images")],
  ["@canarycode/ai/providers/xai/videos", () => import("@canarycode/ai/providers/xai/videos")],
  ["@canarycode/ai/providers/zai", () => import("@canarycode/ai/providers/zai")],
  ["@canarycode/ai/providers/zai/chat", () => import("@canarycode/ai/providers/zai/chat")],
  ["@canarycode/ai/providers/zai/images", () => import("@canarycode/ai/providers/zai/images")],
  ["@canarycode/ai/providers/zai-coding-plan", () => import("@canarycode/ai/providers/zai-coding-plan")],
  ["@canarycode/ai/providers/zai-coding-plan/chat", () => import("@canarycode/ai/providers/zai-coding-plan/chat")],
  ["@canarycode/ai/providers/zai-coding-plan/messages", () => import("@canarycode/ai/providers/zai-coding-plan/messages")],
  [
    "@canarycode/ai/providers/zai-coding-plan/responses",
    () => import("@canarycode/ai/providers/zai-coding-plan/responses"),
  ],
])

/** Native `@canarycode/ai/providers/*` entrypoints bundled with Core and loadable by name from config. */
export const builtinPackages: ReadonlySet<string> = new Set(builtins.keys())

export const loadPackage = Effect.fn("Provider.loadPackage")(function* (input: string, npm?: Npm.Interface) {
  const specifier = AISDKNative.packageName(input)
  const builtin = builtins.get(specifier)
  if (builtin) return yield* importPackage(specifier, specifier, builtin)
  const resolved = yield* Effect.sync(() => {
    if (specifier.startsWith("file://") || specifier.startsWith("@canarycode/ai/")) return specifier
    try {
      return import.meta.resolve(specifier)
    } catch {
      return undefined
    }
  })
  if (resolved) return yield* importPackage(specifier, resolved)
  if (!npm) {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} is not installed`),
    })
  }
  const parts = specifier.split("/")
  const root = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? specifier)
  const installed = yield* npm.add(root).pipe(Effect.mapError((cause) => new LoadError({ package: specifier, cause })))
  const entrypoint = yield* Effect.try({
    try: () => resolveModule(specifier, installed.directory),
    catch: (cause) => new LoadError({ package: specifier, cause }),
  })
  return yield* importPackage(specifier, entrypoint)
})

const settingsKeys = Struct.keys(Provider.Settings.schema.fields)
const providerOnlyKeys = settingsKeys.filter((key) => !(key in Model.Settings.schema.fields))

/** The provider options: every settings key CanaryCode doesn't read itself. */
export function nativeSettings(settings: Settings) {
  return Struct.omit(settings, settingsKeys)
}

/** Settings a model inherits from its provider. */
export function modelSettings(settings: Settings | undefined) {
  return settings && Struct.omit(settings, providerOnlyKeys)
}

const decodeTimeout = Schema.decodeUnknownOption(HttpTimeout)

/** Applied to `headerTimeout` when provider settings leave it unset or invalid. */
export const DEFAULT_TIMEOUT_MS = 300_000

/**
 * Replaces `DEFAULT_TIMEOUT_MS` for model families that can send no response headers for minutes: Gemini while it
 * thinks before a large tool call, and DeepSeek while a request waits in its queue.
 */
export const LONG_HEADER_TIMEOUT_MS = 600_000
const longHeaderFamilies = ["gemini", "deepseek"]

/**
 * Applied to `chunkTimeout` when provider settings leave it unset or invalid. Some providers, such as DeepSeek, have
 * specifically asked clients to allow at least 15 minutes, because their models can stream nothing for minutes while
 * they reason.
 */
export const DEFAULT_CHUNK_TIMEOUT_MS = 900_000

/** One timeout setting without a default; invalid values are dropped. */
export function timeout(value: unknown) {
  return Option.getOrUndefined(decodeTimeout(value))
}

/**
 * Request timeouts from provider settings, resolved for every route. `timeout` has no default. The model's catalog
 * `family` (`gemini-pro`, `deepseek-flash`, ...) picks the `headerTimeout` default.
 */
export function timeouts(settings: Readonly<Record<string, unknown>>, family?: string) {
  return {
    timeout: timeout(settings.timeout),
    headerTimeout:
      timeout(settings.headerTimeout) ??
      (longHeaderFamilies.some((prefix) => family?.startsWith(prefix)) ? LONG_HEADER_TIMEOUT_MS : DEFAULT_TIMEOUT_MS),
    chunkTimeout: timeout(settings.chunkTimeout) ?? DEFAULT_CHUNK_TIMEOUT_MS,
  }
}

const decodeEncoding = Schema.decodeUnknownOption(Provider.Encoding)

/** Request body encoding from provider or model settings; invalid values are dropped. */
export function encoding(settings: Readonly<Record<string, unknown>>) {
  return Option.getOrUndefined(decodeEncoding(settings.encoding))
}

const decodeTls = Schema.decodeUnknownOption(Provider.Tls)

/** Client certificate from provider settings. An empty `cert` or `key`, such as a missing `{file:}`, leaves it unset. */
export function tls(settings: Readonly<Record<string, unknown>>) {
  const value = Option.getOrUndefined(decodeTls(settings.tls))
  return value?.cert && value.key ? value : undefined
}

export const Request = Provider.Request
export type Request = Provider.Request

export const Compaction = Provider.Compaction
export type Compaction = Provider.Compaction

export const Cache = Provider.Cache
export type Cache = Provider.Cache

export const Transport = Provider.Transport
export type Transport = Provider.Transport

export const Settings = Provider.Settings
export type Settings = Provider.Settings

export const Info = Provider.Info
export type Info = Provider.Info

export type MutableInfo = DeepMutable<Info>

export { Event } from "@canarycode/schema/provider"

/** Provider metadata owns its drafts; model definitions remain immutable inputs. */
export type Definition = {
  readonly provider: Info
  readonly models: ReadonlyMap<Model.ID, Model.Info>
  readonly sourceConnection?: IntegrationConnection.Info
}

export interface Editor {
  readonly list: () => readonly Definition[]
  readonly get: (providerID: ID) => Definition | undefined
  readonly add: (definition: {
    readonly info: Info
    readonly models: readonly Model.Info[]
    readonly sourceConnection?: IntegrationConnection.Info
  }) => void
  readonly update: (providerID: ID, update: (provider: MutableInfo) => void) => void
  readonly remove: (providerID: ID) => void
  readonly models: {
    readonly set: (providerID: ID, models: readonly Model.Info[]) => void
    readonly update: (providerID: ID, modelID: Model.ID, update: (model: DeepMutable<Model.Info>) => void) => void
    readonly remove: (providerID: ID, modelID: Model.ID) => void
  }
}

export interface Snapshot {
  readonly records: ReadonlyMap<ID, Definition>
  readonly available: readonly Definition[]
  readonly providers: readonly Info[]
}

export interface Interface extends State.Transformable<Editor> {
  readonly get: (providerID: ID) => Effect.Effect<Info | undefined>
  readonly all: () => Effect.Effect<readonly Info[]>
  readonly available: () => Effect.Effect<readonly Info[]>
  /** Internal definition/access snapshot; raw model inventories never cross the HTTP API. */
  readonly snapshot: () => Effect.Effect<Snapshot>
}

export class Service extends Context.Service<Service, Interface>()("@canarycode/Provider") {}

// Every location references the same index for a shared immutable definition array.
const definitions = new WeakMap<readonly Model.Info[], Map<ID, ReadonlyMap<Model.ID, Model.Info>>>()
function index(providerID: ID, models: readonly Model.Info[]) {
  const indexes = definitions.get(models) ?? new Map<ID, ReadonlyMap<Model.ID, Model.Info>>()
  const cached = indexes.get(providerID)
  if (cached) return cached
  // Model shares these definitions without copying, so a foreign definition takes this provider's identity here.
  const result = freeze(
    new Map(models.map((model) => [model.id, model.providerID === providerID ? model : { ...model, providerID }])),
    true,
  )
  indexes.set(providerID, result)
  definitions.set(models, indexes)
  return result
}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Bus.Service
    const integrations = yield* Integration.Service
    const location = yield* Location.Service
    const state = State.create<
      Map<
        ID,
        {
          provider: MutableInfo
          models: ReadonlyMap<Model.ID, Model.Info>
          sourceConnection?: IntegrationConnection.Info
        }
      >,
      Editor
    >({
      name: "provider",
      initial: () => new Map(),
      editor: (records) => {
        const maps = new WeakSet<ReadonlyMap<Model.ID, Model.Info>>()
        const models = new WeakSet<Model.Info>()
        const entry = (id: ID) => {
          const current = records.get(id)
          if (current) return current
          const added = { provider: Info.empty(id) as MutableInfo, models: new Map<Model.ID, Model.Info>() }
          records.set(id, added)
          maps.add(added.models)
          return added
        }
        const writable = (id: ID) => {
          const record = entry(id)
          if (maps.has(record.models)) return record.models as Map<Model.ID, Model.Info>
          const owned = new Map(record.models)
          record.models = owned
          maps.add(owned)
          return owned
        }
        return {
          list: () => Array.from(records.values()),
          get: (id) => records.get(id),
          add: (definition) => {
            records.set(definition.info.id, {
              provider: structuredClone(definition.info) as MutableInfo,
              models: index(definition.info.id, definition.models),
              sourceConnection: definition.sourceConnection,
            })
          },
          update: (id, update) => {
            const record = entry(id)
            update(record.provider)
            record.provider.id = id
            AISDKNative.rewrite(record.provider, {
              builtins: builtinPackages,
              specifier: record.provider.package,
              providerID: id,
              canonical: record.provider.canonical,
            })
          },
          remove: (id) => {
            records.delete(id)
          },
          models: {
            set: (id, values) => {
              entry(id).models = index(id, values)
            },
            update: (providerID, modelID, update) => {
              const record = entry(providerID)
              const target = writable(providerID)
              const current = target.get(modelID)
              const model = // An earlier add/set can publish and freeze an owned model within this fold.
                (
                  current && models.has(current) && !Object.isFrozen(current)
                    ? current
                    : current
                      ? structuredClone(current)
                      : Model.Info.default(providerID, modelID)
                ) as DeepMutable<Model.Info>
              update(model)
              model.id = modelID
              model.providerID = providerID
              AISDKNative.rewrite(model, {
                builtins: builtinPackages,
                specifier: model.package ?? record.provider.package,
                providerID,
                canonical: model.canonical ?? record.provider.canonical,
                modelID: model.modelID ?? modelID,
              })
              models.add(model)
              target.set(modelID, model)
            },
            remove: (providerID, modelID) => {
              if (!records.has(providerID)) return
              writable(providerID).delete(modelID)
            },
          },
        }
      },
      notify: () => notify,
    })
    // Registrations may outlive a borrowed service layer; their later disposal must
    // not query dependencies that have already closed.
    yield* Effect.addFinalizer(() => State.shutdown(state.reload()))
    let cached: { records: Snapshot["records"]; value: Snapshot } | undefined
    const snapshot = Effect.fn("Provider.snapshot")(function* () {
      while (true) {
        const revision = integrations.revision()
        const records = state.get()
        // Connection presence decides availability; resolving OAuth tokens belongs to execution.
        const connections = yield* integrations.list()
        // Either fold can disable a plugin that also contributed to the other domain.
        if (revision !== integrations.revision() || records !== state.get()) continue
        const byID = new Map(connections.map((integration) => [integration.id, integration]))
        const available = Array.from(records.values()).filter((record) => {
          if (record.provider.activation === "disabled") return false
          const integration = byID.get(record.provider.integrationID ?? Integration.ID.make(record.provider.id))
          // Never combine the previous account's discovered endpoints/models with a new connection.
          if (
            record.sourceConnection &&
            IntegrationConnection.key(record.sourceConnection) !==
              IntegrationConnection.key(integration?.connections[0])
          )
            return false
          if (record.provider.activation === "enabled") return true
          if (integration?.connections.length) return true
          return record.provider.integrationID === undefined && !integration
        })
        // A credential change that leaves the same definitions available is not a catalog change.
        if (
          cached?.records === records &&
          cached.value.available.length === available.length &&
          cached.value.available.every((record, index) => record === available[index])
        )
          return cached.value
        const value = freeze({ records, available, providers: available.map((record) => record.provider) }, true)
        cached = { records, value }
        return value
      }
    })
    let published: Snapshot | undefined
    const notify: Effect.Effect<void> = Effect.gen(function* () {
      const value = yield* snapshot()
      if (value === published) return
      published = value
      yield* bus.publish(
        Provider.Event.Updated,
        {},
        {
          location: { directory: location.directory, workspaceID: location.workspaceID },
        },
      )
    })
    yield* bus.subscribe([Integration.Event.Updated, Credential.Event.Switched]).pipe(
      Stream.runForEach(() => notify),
      Effect.forkScoped({ startImmediately: true }),
    )
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      get: Effect.fn("Provider.get")((id) => Effect.sync(() => freeze(state.get().get(id)?.provider, true))),
      all: Effect.fn("Provider.all")(() =>
        Effect.sync(() => Array.from(state.get().values(), (record) => freeze(record.provider, true))),
      ),
      available: Effect.fn("Provider.available")(() => snapshot().pipe(Effect.map((value) => value.providers))),
      snapshot,
    })
  }),
)

export const node = makeLocationNode({ service: Service, layer, deps: [Bus.node, Integration.node, Location.node] })

const importPackage = Effect.fn("Provider.importPackage")(function* (
  specifier: string,
  entrypoint: string,
  load = () => importModule(entrypoint),
) {
  const module = yield* Effect.tryPromise({
    try: () => {
      const existing = packages.get(entrypoint)
      if (existing) return existing
      const loaded = load()
      packages.set(entrypoint, loaded)
      return loaded
    },
    catch: (cause) => new LoadError({ package: specifier, cause }),
  })
  if (typeof module !== "object" || module === null || typeof (module as { model?: unknown }).model !== "function") {
    return yield* new LoadError({
      package: specifier,
      cause: new Error(`Provider package ${specifier} does not export model(modelID, settings)`),
    })
  }
  return module as ProviderPackage.Definition
})
