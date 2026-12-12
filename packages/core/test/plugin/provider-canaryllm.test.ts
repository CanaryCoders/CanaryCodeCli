import { Config } from "@canarycode/core/config"
import { Integration } from "@canarycode/core/integration"
import { Model } from "@canarycode/core/model"
import { Plugin } from "@canarycode/core/plugin"
import { PluginHost } from "@canarycode/core/plugin/host"
import { ProviderPlugins } from "@canarycode/core/plugin/provider"
import CanaryLLMPlugin, {
  CanaryLLMPlugin as NamedCanaryLLMPlugin,
  make,
  parseCatalogue,
} from "@canarycode/core/plugin/provider/canaryllm"
import { Provider } from "@canarycode/core/provider"
import { describe, expect, test } from "bun:test"
import { Duration, Effect, Layer } from "effect"
import { testEffect } from "../lib/effect"
import { eventually } from "../lib/eventually"
import { PluginTestLayer } from "./fixture"

// Never let ambient credentials or endpoints affect these tests. All HTTP targets below are ephemeral loopback servers.
delete process.env.CANARYLLM_API_KEY
delete process.env.CANARYCODE_CANARYLLM_API_KEY
delete process.env.CANARYLLM_BASE_URL

const it = testEffect(Layer.merge(PluginTestLayer, Config.testLayer()))
const providerID = Provider.ID.make("canaryllm")

const addPlugin = Effect.fn(function* (origin: string, interval: Duration.Input = "1 hour") {
  const plugin = yield* Plugin.Service
  const host = yield* PluginHost.make(plugin, "test")
  yield* make(origin, interval).effect(host)
})

function model(id: string, capabilities: unknown = ["chat"]) {
  return {
    provider: id,
    name: `Canary ${id}`,
    capabilities,
    contextWindow: 128_000,
    maxOutputTokens: 8_192,
  }
}

describe("CanaryLLMPlugin", () => {
  test("is registered as a built-in provider plugin with a default export", () => {
    expect(CanaryLLMPlugin).toBe(NamedCanaryLLMPlugin)
    expect(CanaryLLMPlugin.id).toBe("canarycode.provider.canaryllm")
    expect(ProviderPlugins).toContain(CanaryLLMPlugin)
    expect(ProviderPlugins.map((plugin) => plugin.id)).toContain("canarycode.provider.canaryllm")
  })

  test("parses the enveloped catalogue and preserves qualified model IDs", () => {
    expect(
      parseCatalogue({
        success: true,
        data: {
          anthropic: {
            models: [
              model("claude-sonnet", ["reasoning", "vision"]),
              { ...model("anthropic/claude-qualified", { chat: true }), contextWindow: 200_000 },
              model("text-embedding", ["embedding"]),
            ],
          },
          openai: {
            models: [
              { ...model("gpt-chat", ["CHAT"]), maxOutputTokens: undefined },
              { ...model("gpt-reasoning", ["reasoning"]), contextWindow: null, maxOutputTokens: 16_384 },
              { ...model("legacy-field"), id: "legacy-field", provider: undefined },
              { ...model("disabled", { vision: true }) },
            ],
          },
        },
      }),
    ).toEqual([
      {
        id: "anthropic/claude-qualified",
        name: "Canary anthropic/claude-qualified",
        tools: true,
        vision: false,
        context: 200_000,
        output: 8_192,
      },
      {
        id: "anthropic/claude-sonnet",
        name: "Canary claude-sonnet",
        tools: true,
        vision: true,
        context: 128_000,
        output: 8_192,
      },
      {
        id: "openai/gpt-chat",
        name: "Canary gpt-chat",
        tools: true,
        vision: false,
        context: 128_000,
      },
      {
        id: "openai/gpt-reasoning",
        name: "Canary gpt-reasoning",
        tools: true,
        vision: false,
        output: 16_384,
      },
      {
        id: "openai/legacy-field",
        name: "Canary legacy-field",
        tools: true,
        vision: false,
        context: 128_000,
        output: 8_192,
      },
    ])
  })

  test("accepts a bare grouped catalogue, deduplicates IDs, and sorts output", () => {
    const parsed = parseCatalogue({
      zeta: { models: [model("z-model"), model("alpha/duplicate", ["chat"])] },
      alpha: { models: [model("a-model"), { ...model("duplicate"), name: "Last duplicate wins" }] },
    })
    expect(parsed.map((item) => item.id)).toEqual(["alpha/a-model", "alpha/duplicate", "zeta/z-model"])
    expect(parsed.find((item) => item.id === "alpha/duplicate")?.name).toBe("Last duplicate wins")
  })

  test("ignores malformed entries, non-chat models, and unsuccessful envelopes", () => {
    expect(parseCatalogue({ success: false, data: { openai: { models: [model("hidden")] } } })).toEqual([])
    expect(
      parseCatalogue({
        success: true,
        data: {
          malformed: null,
          other: { models: [null, 42, {}, { provider: "embedding", capabilities: ["embedding"] }] },
        },
      }),
    ).toEqual([])
    for (const input of [null, undefined, [], "catalogue", { success: true, data: null }]) {
      expect(parseCatalogue(input)).toEqual([])
    }
  })

  it.live("discovers models from the public catalogue endpoint", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const requests: Array<{ authorization: string | null; path: string }> = []
        return {
          requests,
          server: Bun.serve({
            port: 0,
            fetch: (request) => {
              requests.push({
                authorization: request.headers.get("authorization"),
                path: new URL(request.url).pathname,
              })
              return Response.json({
                success: true,
                data: {
                  openai: {
                    models: [model("gpt-test", ["chat", "vision"]), model("embed-test", ["embedding"])],
                  },
                },
              })
            },
          }),
        }
      }),
      ({ requests, server }) =>
        Effect.gen(function* () {
          const providers = yield* Provider.Service
          const modelState = yield* Model.Service
          yield* addPlugin(server.url.origin)

          const discovered = yield* eventually(
            modelState.get(providerID, Model.ID.make("openai/gpt-test")),
            (model) => model !== undefined,
          )
          expect(discovered).toMatchObject({
            name: "Canary gpt-test",
            capabilities: { tools: true, input: ["text", "image"], output: ["text"] },
            limit: { context: 128_000, output: 8_192 },
          })
          expect(yield* modelState.get(providerID, Model.ID.make("openai/embed-test"))).toBeUndefined()
          expect(yield* providers.get(providerID)).toMatchObject({
            id: providerID,
            name: "CanaryLLM",
            activation: "enabled",
            package: "@canarycode/ai/providers/openai-compatible",
            settings: { baseURL: `${server.url.origin}/v1`, provider: "canaryllm", apiKey: "" },
          })
          expect(requests).toContainEqual({ authorization: null, path: "/api/public/models" })
          expect(requests.every((request) => request.path === "/api/public/models")).toBe(true)
        }),
      ({ server }) => Effect.promise(() => server.stop(true)),
    ),
  )

  it.live("signs in with CanaryCode's own key over the shared one", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        process.env.CANARYLLM_API_KEY = "unit-test-shared"
        process.env.CANARYCODE_CANARYLLM_API_KEY = "unit-test-canarycode"
        return Bun.serve({ port: 0, fetch: () => Response.json({ success: true, data: {} }) })
      }),
      (server) =>
        Effect.gen(function* () {
          yield* addPlugin(server.url.origin)
          const integrations = yield* Integration.Service
          const connection = yield* integrations.connection.active(Integration.ID.make("canaryllm"))
          expect(connection).toEqual({ type: "env", name: "CANARYCODE_CANARYLLM_API_KEY" })
          if (!connection) return
          expect(yield* integrations.connection.resolve(connection)).toMatchObject({ key: "unit-test-canarycode" })
        }),
      (server) =>
        Effect.promise(() => server.stop(true)).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              delete process.env.CANARYLLM_API_KEY
              delete process.env.CANARYCODE_CANARYLLM_API_KEY
            }),
          ),
        ),
    ),
  )

  it.live("keeps public discovery unauthenticated when a synthetic API key is present", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        process.env.CANARYLLM_API_KEY = "unit-test-not-a-credential"
        const requests: Array<string | null> = []
        return {
          requests,
          server: Bun.serve({
            port: 0,
            fetch: (request) => {
              requests.push(request.headers.get("authorization"))
              return Response.json({ success: true, data: { openai: { models: [model("public")] } } })
            },
          }),
        }
      }),
      ({ requests, server }) =>
        Effect.gen(function* () {
          const modelState = yield* Model.Service
          yield* addPlugin(server.url.origin)
          yield* eventually(modelState.get(providerID, Model.ID.make("openai/public")), (model) => model !== undefined)
          expect(requests.length).toBeGreaterThan(0)
          expect(requests.every((authorization) => authorization === null)).toBe(true)
        }),
      ({ server }) =>
        Effect.promise(() => server.stop(true)).pipe(
          Effect.ensuring(Effect.sync(() => delete process.env.CANARYLLM_API_KEY)),
        ),
    ),
  )

  it.live("normalizes /v1 origins and recovers the live inventory after an outage", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const requests: string[] = []
        let failing = true
        return {
          requests,
          recover: () => (failing = false),
          server: Bun.serve({
            port: 0,
            fetch: (request) => {
              requests.push(new URL(request.url).pathname)
              if (failing) return Response.json({ success: false }, { status: 503 })
              return Response.json({ success: true, data: { openai: { models: [model("recovered")] } } })
            },
          }),
        }
      }),
      ({ requests, recover, server }) =>
        Effect.gen(function* () {
          const modelState = yield* Model.Service
          yield* addPlugin(`${server.url.origin}/v1///`, "5 millis")
          yield* eventually(
            Effect.sync(() => requests.length),
            (count) => count >= 2,
          )
          expect(yield* modelState.get(providerID, Model.ID.make("openai/recovered"))).toBeUndefined()

          recover()
          expect(
            yield* eventually(
              modelState.get(providerID, Model.ID.make("openai/recovered")),
              (model) => model !== undefined,
            ),
          ).toMatchObject({ name: "Canary recovered" })
          expect(requests.every((path) => path === "/api/public/models")).toBe(true)
        }),
      ({ server }) => Effect.promise(() => server.stop(true)),
    ),
  )

  it.live("retains the last successful inventory through a transient outage", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        let failing = false
        return {
          fail: () => (failing = true),
          recover: () => (failing = false),
          server: Bun.serve({
            port: 0,
            fetch: () => {
              if (failing) return Response.json({ success: false }, { status: 503 })
              return Response.json({ success: true, data: { openai: { models: [model("stable")] } } })
            },
          }),
        }
      }),
      ({ fail, recover, server }) =>
        Effect.gen(function* () {
          const modelState = yield* Model.Service
          yield* addPlugin(server.url.origin, "5 millis")
          yield* eventually(modelState.get(providerID, Model.ID.make("openai/stable")), (model) => model !== undefined)

          fail()
          yield* Effect.sleep("30 millis")
          expect(yield* modelState.get(providerID, Model.ID.make("openai/stable"))).toBeDefined()

          recover()
          yield* eventually(modelState.get(providerID, Model.ID.make("openai/stable")), (model) => model !== undefined)
        }),
      ({ server }) => Effect.promise(() => server.stop(true)),
    ),
  )
})
