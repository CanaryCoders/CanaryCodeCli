import { define } from "@canarycode/plugin/effect/plugin"
import { Duration, Effect, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import type { PluginInternal } from "../internal.js"
import { createLocalProviderPlugin, type LocalModel } from "./local.js"

const pluginID = "canarycode.provider.canaryllm"
const providerID = "canaryllm"
const defaultOrigin = "https://canaryllm.canarycoders.es"

export type CanaryLLMModel = LocalModel

/**
 * Converts CanaryLLM's public, provider-grouped catalogue into local discovery models.
 * Both the `{ success, data }` envelope and a bare grouped catalogue are accepted.
 */
export function parseCatalogue(payload: unknown): readonly CanaryLLMModel[] {
  if (!isRecord(payload)) return []
  if ("success" in payload && payload.success !== true) return []
  const catalogue = isRecord(payload.data) ? payload.data : payload
  const models = new Map<string, CanaryLLMModel>()

  for (const [group, entry] of Object.entries(catalogue)) {
    if (!isRecord(entry) || !Array.isArray(entry.models)) continue
    for (const candidate of entry.models) {
      if (!isRecord(candidate)) continue
      const capabilities = capabilitySet(candidate.capabilities)
      if (!capabilities.has("chat") && !capabilities.has("reasoning")) continue

      // CanaryLLM calls the upstream model ID `provider`. Accept `id` too for catalogue compatibility.
      const upstream = text(candidate.provider) ?? text(candidate.id)
      if (!upstream) continue
      const id = upstream.includes("/") ? upstream : `${group}/${upstream}`
      const name = text(candidate.name)
      const context = positiveInteger(candidate.contextWindow)
      const output = positiveInteger(candidate.maxOutputTokens)
      models.set(id, {
        id,
        ...(name ? { name } : {}),
        tools: true,
        vision: capabilities.has("vision"),
        ...(context ? { context } : {}),
        ...(output ? { output } : {}),
      })
    }
  }

  return Array.from(models.values()).toSorted((a, b) => a.id.localeCompare(b.id))
}

export function make(origin?: string, interval: Duration.Input = "30 seconds") {
  return define({
    id: pluginID,
    effect: Effect.fn(function* (ctx) {
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      yield* ctx.integration.transform((editor) => {
        editor.update(providerID, (integration) => {
          integration.name = "CanaryLLM"
        })
        editor.method.update({ integrationID: providerID, method: { type: "key" } })
        editor.method.update({
          integrationID: providerID,
          // CanaryCode's own key comes first: it is limited at the gateway, and the shared one is not.
          method: { type: "env", names: ["CANARYCODE_CANARYLLM_API_KEY", "CANARYLLM_API_KEY"] },
        })
      })
      const endpoint = normalizeOrigin(origin ?? process.env.CANARYLLM_BASE_URL ?? defaultOrigin)
      const local = createLocalProviderPlugin<CanaryLLMModel>({
        id: pluginID,
        providerID,
        name: "CanaryLLM",
        origin: defaultOrigin,
        discover: (client) =>
          Effect.gen(function* () {
            // Public catalogue discovery never sends the API key used by `/v1/chat/completions`.
            const url = new URL(`${client.root}/api/public/models`)
            const response = yield* http.execute(HttpClientRequest.get(url).pipe(HttpClientRequest.acceptJson))
            const payload = yield* HttpClientResponse.schemaBodyJson(Schema.Unknown)(response)
            return parseCatalogue(payload)
          }).pipe(Effect.scoped, Effect.timeout("15 seconds")),
        model: (item) => item,
      })
      yield* local(endpoint, interval).effect(ctx).pipe(Effect.provideService(HttpClient.HttpClient, http))
    }),
  } satisfies PluginInternal.InternalPlugin)
}

/** The local helper appends `/v1`; normalize environment and explicit origins before handing them over. */
function normalizeOrigin(origin: string) {
  const trimmed = origin.trim().replace(/\/+$/, "")
  return trimmed.replace(/\/v1$/i, "").replace(/\/+$/, "") || defaultOrigin
}

function capabilitySet(value: unknown) {
  if (Array.isArray(value))
    return new Set(value.flatMap((item) => (typeof item === "string" ? [item.toLowerCase()] : [])))
  if (!isRecord(value)) return new Set<string>()
  return new Set(Object.entries(value).flatMap(([key, enabled]) => (enabled === true ? [key.toLowerCase()] : [])))
}

function positiveInteger(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : undefined
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export const CanaryLLMPlugin = make()
export default CanaryLLMPlugin
