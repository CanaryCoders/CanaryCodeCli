import { afterEach, expect } from "bun:test"
import { CanaryLLMUsage } from "@canarycode/core/canaryllm-usage"
import { Config } from "@canarycode/core/config"
import { Credential } from "@canarycode/core/credential"
import { Integration } from "@canarycode/core/integration"
import { Effect, Layer } from "effect"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { testEffect } from "./lib/effect"

const it = testEffect(Layer.empty)
const now = new Date()
const day = now.toISOString().slice(0, 10)
const monday = new Date(now)
monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
const week = monday.toISOString().slice(0, 10)
process.env.CANARYLLM_BASE_URL = "https://canaryllm.example/v1"
delete process.env.CANARYLLM_API_KEY
afterEach(() => delete process.env.CANARYLLM_API_KEY)

it.effect("aggregates each model by UTC day, week and month", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const result = yield* Effect.service(CanaryLLMUsage.Service).pipe(
      Effect.flatMap((service) => service.get()),
      Effect.provide(
        CanaryLLMUsage.layer.pipe(
          Layer.provide(Config.testLayer()),
          Layer.provide(integrationLayer),
          Layer.provide(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) =>
                Effect.sync(() => {
                  requests.push(request)
                  const data = request.url.endsWith("/daily")
                    ? [
                        row(day, "moonshot", "kimi", 3, 1, 1200, 2.5),
                        row(day, "openai", "gpt", 2, 0, 800, 1),
                        row(week === day ? "2020-01-01" : week, "moonshot", "kimi", 4, 0, 2000, 4),
                        row("2020-01-01", "moonshot", "old", 1, 0, 100, 10),
                      ]
                    : [
                        { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, ...row(day, "moonshot", "kimi", 10, 2, 4000, 8) },
                        { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, ...row(day, "openai", "gpt", 2, 0, 800, 1) },
                        { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, ...row(day, "moonshot", "old", 1, 0, 100, 10) },
                        { year: 2020, month: 1, ...row("2020-01-01", "moonshot", "old", 5, 0, 500, 50) },
                      ]
                  return HttpClientResponse.fromWeb(request, Response.json({ success: true, data }))
                }),
              ),
            ),
          ),
        ),
      ),
    )

    expect(result).toMatchObject({
      usageURL: "https://canaryllm.example",
      today: { requests: 5, failed: 1, tokens: 2000, cost: 3.5 },
      week: { requests: week === day ? 5 : 9, failed: 1, tokens: week === day ? 2000 : 4000, cost: week === day ? 3.5 : 7.5 },
      month: { requests: 13, failed: 2, tokens: 4900, cost: 19 },
      models: [
        {
          provider: "moonshot",
          model: "kimi",
          today: { requests: 3, failed: 1, tokens: 1200, cost: 2.5 },
          week: { requests: week === day ? 3 : 7, failed: 1, tokens: week === day ? 1200 : 3200, cost: week === day ? 2.5 : 6.5 },
          month: { requests: 10, failed: 2, tokens: 4000, cost: 8 },
        },
        {
          provider: "openai",
          model: "gpt",
          today: { requests: 2, failed: 0, tokens: 800, cost: 1 },
          week: { requests: 2, failed: 0, tokens: 800, cost: 1 },
          month: { requests: 2, failed: 0, tokens: 800, cost: 1 },
        },
        {
          provider: "moonshot",
          model: "old",
          today: { requests: 0, failed: 0, tokens: 0, cost: 0 },
          week: { requests: 0, failed: 0, tokens: 0, cost: 0 },
          month: { requests: 1, failed: 0, tokens: 100, cost: 10 },
        },
      ],
    })
    expect(requests.map((request) => request.url).toSorted()).toEqual([
      "https://canaryllm.example/api/llm/usage/daily",
      "https://canaryllm.example/api/llm/usage/monthly",
    ])
    expect(requests.every((request) => request.headers.authorization === "Bearer stored-key")).toBe(true)
    expect(JSON.stringify(result)).not.toContain("stored-key")
  }),
)

it.effect("returns null when no CanaryLLM credential is configured", () =>
  Effect.gen(function* () {
    const layer = CanaryLLMUsage.layer.pipe(
      Layer.provide(Config.testLayer()),
      Layer.provide(withoutIntegration),
      Layer.provide(
        Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make(() => Effect.die("a request without a credential is not allowed")),
        ),
      ),
    )
    expect(
      yield* Effect.service(CanaryLLMUsage.Service).pipe(
        Effect.flatMap((service) => service.get()),
        Effect.provide(layer),
      ),
    ).toBeNull()
  }),
)

it.effect("returns no usage without a credential and hides a failed gateway", () =>
  Effect.gen(function* () {
    const layer = CanaryLLMUsage.layer.pipe(
      Layer.provide(Config.testLayer()),
      Layer.provide(integrationLayer),
      Layer.provide(
        Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) =>
            Effect.succeed(HttpClientResponse.fromWeb(request, new Response("down", { status: 503 }))),
          ),
        ),
      ),
    )
    expect(yield* Effect.service(CanaryLLMUsage.Service).pipe(Effect.flatMap((service) => service.get()), Effect.provide(layer))).toBeUndefined()
  }),
)

const withoutIntegration = Layer.mock(Integration.Service, {
  revision: () => 0,
  get: () => Effect.die("unused"),
  connection: {
    active: () => Effect.undefined,
    resolve: () => Effect.die("unused"),
    key: () => Effect.die("unused"),
    external: () => Effect.die("unused"),
    activate: () => Effect.die("unused"),
    remove: () => Effect.die("unused"),
    status: () => Effect.die("unused"),
  },
  oauth: { connect: () => Effect.die("unused"), status: () => Effect.die("unused"), complete: () => Effect.die("unused"), cancel: () => Effect.die("unused") },
  command: { connect: () => Effect.die("unused"), status: () => Effect.die("unused"), cancel: () => Effect.die("unused") },
})

const integrationLayer = Layer.mock(Integration.Service, {
  revision: () => 0,
  get: () => Effect.die("unused"),
  connection: {
    active: (id: string) =>
      Effect.succeed(
        id === "canaryllm"
          ? { type: "credential" as const, id: Credential.ID.make("canaryllm"), label: "Gateway", method: "key" as const }
          : undefined,
      ),
    resolve: () =>
      Effect.succeed(
        Credential.Key.make({ type: "key", key: "stored-key" }),
      ),
    key: () => Effect.die("unused"),
    external: () => Effect.die("unused"),
    activate: () => Effect.die("unused"),
    remove: () => Effect.die("unused"),
    status: () => Effect.die("unused"),
  },
  oauth: { connect: () => Effect.die("unused"), status: () => Effect.die("unused"), complete: () => Effect.die("unused"), cancel: () => Effect.die("unused") },
  command: { connect: () => Effect.die("unused"), status: () => Effect.die("unused"), cancel: () => Effect.die("unused") },
})

function row(date: string, provider: string, model: string, requests: number, failed: number, tokens: number, cost: number) {
  return {
    date,
    provider,
    model,
    service: "openai-compat",
    tag: "open_ai_compatible",
    totalRequests: requests,
    successfulRequests: requests - failed,
    failedRequests: failed,
    totalInputTokens: tokens,
    totalOutputTokens: 0,
    totalTokens: tokens,
    cost,
    listPrice: cost,
    averageLatencyMs: 1,
  }
}
