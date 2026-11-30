export * as CanaryLLMUsage from "./canaryllm-usage.js"

import { Money } from "@canarycode/schema/money"
import { NonNegativeInt } from "@canarycode/schema/schema"
import type { UsageLimits } from "@canarycode/schema/usage-limits"
import { makeLocationNode } from "@canarycode/util/effect/app-node"
import { httpClient } from "@canarycode/util/effect/app-node-platform"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Config } from "./config.js"
import { foldSettings } from "./plugin/provider/configured.js"
import { Integration } from "./integration.js"

export interface Interface {
  readonly get: () => Effect.Effect<UsageLimits.CanaryLLM | null | undefined>
}

export class Service extends Context.Service<Service, Interface>()("@canarycode/CanaryLLMUsage") {}

const Total = Schema.Struct({ totalRequests: NonNegativeInt, totalTokens: NonNegativeInt, cost: Schema.Finite })
const Daily = Schema.Struct({
  date: Schema.String,
  provider: Schema.String,
  model: Schema.String,
  totalRequests: NonNegativeInt,
  failedRequests: NonNegativeInt,
  totalTokens: NonNegativeInt,
  cost: Schema.Finite,
})
const Envelope = <A, I, R>(schema: Schema.Codec<A, I, R>) => Schema.Struct({ success: Schema.Literal(true), data: schema })

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const integrations = yield* Integration.Service
    const config = yield* Config.Service

    const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
    const get = Effect.fn("CanaryLLMUsage.get")(function* () {
      const settings = foldSettings(yield* config.entries(), "canaryllm", undefined)
      const origin = (typeof settings?.baseURL === "string" ? settings.baseURL : process.env.CANARYLLM_BASE_URL) ??
        "https://canaryllm.canarycoders.es"
      const configured = typeof settings?.apiKey === "string" ? settings.apiKey : undefined
      const connection = yield* integrations.connection.active(Integration.ID.make("canaryllm"))
      const credential = connection
        ? yield* integrations.connection.resolve(connection).pipe(Effect.orElseSucceed(() => undefined))
        : undefined
      const key = connection
        ? credential?.type === "key"
          ? credential.key
          : undefined
        : configured ?? process.env.CANARYLLM_API_KEY
      if (!key) return null
      const root = origin.trim().replace(/\/+$/, "").replace(/\/v1$/i, "")
      const day = new Date().toISOString().slice(0, 10)
      const [total, daily] = yield* Effect.all([
        read(http, `${root}/api/llm/usage`, key, Envelope(Total)),
        read(http, `${root}/api/llm/usage/daily`, key, Envelope(Schema.Array(Daily))),
      ], { concurrency: 2 })
      const today = daily.filter((item) => item.date === day)
      return {
        usageURL: root,
        total: { requests: total.totalRequests, tokens: total.totalTokens, cost: Money.USD.make(total.cost) },
        today: {
          requests: today.reduce((sum, item) => sum + item.totalRequests, 0),
          failed: today.reduce((sum, item) => sum + item.failedRequests, 0),
          tokens: today.reduce((sum, item) => sum + item.totalTokens, 0),
          cost: Money.USD.make(today.reduce((sum, item) => sum + item.cost, 0)),
        },
        models: today
          .map((item) => ({
            provider: item.provider,
            model: item.model,
            requests: item.totalRequests,
            failed: item.failedRequests,
            tokens: item.totalTokens,
            cost: Money.USD.make(item.cost),
          }))
          .toSorted((a, b) => b.cost - a.cost),
      }
    })
    return Service.of({ get: () => get().pipe(Effect.catch(() => Effect.succeed(undefined))) })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Integration.node, Config.node, httpClient],
})

function read<A, I, R>(http: HttpClient.HttpClient, url: string, key: string, schema: Schema.Codec<{ success: true; data: A }, I, R>) {
  return http.execute(
    HttpClientRequest.get(url).pipe(HttpClientRequest.acceptJson, HttpClientRequest.bearerToken(key)),
  ).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
    Effect.map((body) => body.data),
    Effect.scoped,
    Effect.timeout("15 seconds"),
  )
}
